import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import type { BotNotice, SupplyChange, SupplyDecision, SupplyDone, SupplyGroup, SupplyKind, SupplyOverview, SupplyQuery } from '@athenea/contracts';
import { SUPPLY_KINDS } from '@athenea/contracts';
import type { z } from 'zod';
import { Prisma } from '../../generated/prisma/client.js';
import { CONFIG, type ConfigValues } from '../../platform/config.js';
import { LiveBus } from '../../platform/live-bus.js';
import { PrismaService, type Tx } from '../../platform/prisma.service.js';
import { normalize } from '../../platform/text.js';
import { CatalogWriteService, type BulkColumns, type BulkProduct, type OptionEdit, type SavedOption } from '../catalog/index.js';
import { groupStore, ImportsService } from '../imports/index.js';
import { differences, REVIEWED, TALLY } from './compare.js';
import { linked } from './bot.service.js';
import { notice } from './words.js';

/** Las listas se comparan de a una. */
const takeTurn = (tx: Tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(4202)`;
const LONG = { timeout: 120_000, maxWait: 10_000 };
const COLUMNS: BulkColumns = { variants: false, warehouse: true, supplier: true, optionSku: false, description: false, optionName: false, formUrl: false, status: false };
const FIELDS = { id: true, kind: true, sku: true, name: true, supplier: true, productId: true, before: true, after: true, odd: true } as const;

/** Cómo estaba, para deshacerlo: la opción completa, y si el producto se archivó, se volvió a publicar o solo cambió de nombre. */
type Undo = { option?: SavedOption; status?: 'ACTIVE' | 'ARCHIVED'; name?: string; added?: true };
type Row = { id: string; kind: SupplyKind; sku: string; name: string; productId: string | null; before: SupplyChange['before']; after: SupplyChange['after']; row: BulkProduct | null; undo: Undo | null };

/** Compara el catálogo con lo que hay en Dropi y guarda lo que encuentra. El catálogo solo cambia en `decide`, cuando una persona lo aprueba. */
@Injectable()
export class SupplyService {
  constructor(private readonly db: PrismaService, private readonly catalog: CatalogWriteService, private readonly imports: ImportsService, private readonly live: LiveBus, @Inject(CONFIG) private readonly config: ConfigValues) {}

  /** La lista que deja el bot, con todo lo de los proveedores de la página. `gone`: los códigos que Dropi ya no publica. `seenAt`: de cuándo es el dato más viejo. */
  async receive(file: Buffer, fileName: string, gone: string[], seenAt: Date | null): Promise<BotNotice> {
    const { rows, stocked, list } = await this.imports.readList(file, fileName), receivedAt = new Date();
    const { id, fresh } = await this.db.$transaction(async (tx) => {
      const { fresh } = await this.merge(tx, differences(list, gone), receivedAt);
      const report = await tx.supplyReport.create({ data: { stocked, rows, seenAt, receivedAt }, select: { id: true } });
      return { id: report.id, fresh };
    }, LONG);
    await this.told('El bot');
    const now = await this.overview();
    return { report: id, pending: now.pending, fresh, message: notice(now), asks: now.groups.some((g) => g.count > g.odd) };
  }

  /** Una hoja que alguien pidió, comparada igual que la lista del bot: lo que encuentra queda por aprobar, marcado con la hoja de donde salió. */
  async compare(doc: string, list: string[], gone: string[], stock: Record<string, number>, by: string) {
    const tally = await this.db.$transaction(async (tx) => (await this.merge(tx, differences(list, gone, stock), new Date(), doc)).tally, LONG);
    await this.told(by);
    return tally;
  }

  /** Cambia lo que se sabía por lo que se encontró ahora. Lo que sigue igual conserva su fecha, y lo que se dejó así no se vuelve a preguntar. */
  private async merge(tx: Tx, steps: Prisma.Sql[], at: Date, doc?: string) {
    await takeTurn(tx);
    for (const step of steps) await tx.$executeRaw(step);
    const same = Prisma.sql`f.sku = c.sku AND f.kind = c.kind AND f.after = c.after`, mark = doc ? Prisma.sql`ARRAY[${doc}::uuid]` : Prisma.sql`'{}'::uuid[]`;
    const [news] = await tx.$queryRaw<{ n: number; kept: number }[]>`SELECT (count(*) FILTER (WHERE s.known IS NULL))::int AS n, (count(*) FILTER (WHERE s.known = 'REJECTED'))::int AS kept FROM (SELECT (SELECT c.state FROM supply_changes c WHERE c.state IN ('PENDING', 'REJECTED') AND ${same} ORDER BY c.state DESC LIMIT 1) AS known FROM found f) s`;
    await tx.$executeRaw`CREATE TEMP TABLE known ON COMMIT DROP AS SELECT sku, kind, after, since, docs FROM supply_changes WHERE state = 'PENDING'`;
    await tx.$executeRaw`DELETE FROM supply_changes c WHERE c.state = 'PENDING' AND (${REVIEWED} OR EXISTS (SELECT 1 FROM found f WHERE f.sku = c.sku AND f.kind = c.kind))`;
    await tx.$executeRaw`DELETE FROM supply_changes c WHERE c.state = 'REJECTED' AND ${REVIEWED} AND NOT EXISTS (SELECT 1 FROM found f WHERE ${same})`;
    await tx.$executeRaw`
      INSERT INTO supply_changes (id, kind, sku, name, supplier, product_id, before, after, odd, row, since, docs)
      SELECT gen_random_uuid(), f.kind, f.sku, f.name, f.supplier, f.product_id, f.before, f.after, f.odd, f.row, coalesce(k.since, ${at}), CASE WHEN k.docs @> ${mark} THEN k.docs ELSE coalesce(k.docs, '{}') || ${mark} END FROM found f LEFT JOIN known k ON k.sku = f.sku AND k.kind = f.kind AND k.after = f.after WHERE NOT EXISTS (SELECT 1 FROM supply_changes c WHERE c.state = 'REJECTED' AND ${same})`;
    const [tally] = doc ? await tx.$queryRaw<{ rows: number; same: number; out: number; found: number }[]>(TALLY) : [];
    return { fresh: news!.n, tally: { ...tally!, kept: news!.kept } };
  }
  private async told(by: string) {
    await this.db.$executeRaw`ANALYZE supply_changes`;
    this.live.emit({ t: 'changed', path: '/admin/assistant', by, conn: null });
  }

  /** Los códigos de los que el bot averigua: lo que está en la página y viene de un proveedor, y lo nuevo que espera permiso, por si se acaba antes. */
  async skus() {
    const rows = await this.db.$queryRaw<{ sku: string }[]>`SELECT coalesce(v.sku, p.sku) AS sku FROM variants v JOIN products p ON p.id = v.product_id WHERE v.supplier IS NOT NULL UNION SELECT sku FROM supply_changes WHERE state = 'PENDING' AND kind = 'new' ORDER BY 1`;
    return { skus: rows.map((r) => r.sku) };
  }
  /** Lo que la página tiene de esos proveedores. */
  async skusOf(suppliers: string[]) {
    const rows = await this.db.$queryRaw<{ sku: string }[]>`SELECT DISTINCT coalesce(v.sku, p.sku) AS sku FROM variants v JOIN products p ON p.id = v.product_id WHERE v.supplier = ANY(${suppliers})`;
    return rows.map((r) => r.sku);
  }
  /** Lo que falta por decidir de cada hoja. */
  async pendingOf(docs: string[]) {
    return docs.length ? this.db.$queryRaw<{ doc: string; kind: SupplyKind; count: number; odd: number }[]>`
      SELECT d AS doc, kind, count(*)::int AS count, (count(*) FILTER (WHERE odd))::int AS odd FROM supply_changes, unnest(docs) d WHERE state = 'PENDING' AND docs && ${docs}::uuid[] AND d = ANY(${docs}::uuid[]) GROUP BY 1, 2` : [];
  }

  async overview(): Promise<SupplyOverview> {
    const [report, groups, empty, [last]] = await Promise.all([
      this.db.supplyReport.findFirst({ orderBy: { id: 'desc' } }),
      this.db.$queryRaw<SupplyGroup[]>`
        SELECT kind, sum(n)::int AS count, sum(odd)::int AS odd, (jsonb_agg(jsonb_build_object('name', supplier, 'count', n) ORDER BY n DESC, supplier) FILTER (WHERE supplier <> '')) AS suppliers
        FROM (SELECT kind, supplier, count(*)::int AS n, (count(*) FILTER (WHERE odd))::int AS odd FROM supply_changes WHERE state = 'PENDING' GROUP BY 1, 2) s GROUP BY kind`,
      this.db.$queryRaw<{ name: string; count: number }[]>`
        WITH g AS MATERIALIZED (SELECT supplier, count(*)::int AS n FROM supply_changes WHERE state = 'PENDING' AND kind = 'gone' GROUP BY 1)
        SELECT g.supplier AS name, g.n AS count FROM g JOIN variants v ON v.supplier = g.supplier JOIN products p ON p.id = v.product_id WHERE p.status = 'ACTIVE' GROUP BY 1, 2 HAVING g.n >= count(*) ORDER BY 2 DESC, 1`,
      this.db.$queryRaw<{ id: string; by: string; at: Date; count: number }[]>`
        SELECT batch AS id, decided_by AS by, decided_at AS at, count(*)::int AS count FROM supply_changes WHERE state = 'APPLIED' AND undo IS NOT NULL
          AND batch = (SELECT batch FROM supply_changes WHERE state = 'APPLIED' ORDER BY decided_at DESC LIMIT 1) GROUP BY 1, 2, 3`,
    ]);
    return {
      report: report && { id: report.id, at: report.receivedAt.toISOString(), seenAt: report.seenAt?.toISOString() ?? null, rows: report.rows, stocked: report.stocked },
      pending: groups.reduce((n, g) => n + g.count, 0), groups: groups.map((g) => ({ ...g, suppliers: g.suppliers ?? [] })).toSorted((a, b) => SUPPLY_KINDS.indexOf(a.kind) - SUPPLY_KINDS.indexOf(b.kind)),
      empty, last: last ? { ...last, at: last.at.toISOString() } : null, talks: this.config.ANTHROPIC_API_KEY ? 'ai' : linked(this.config) ? 'bot' : null, bot: linked(this.config),
    };
  }

  async changes({ kind, supplier, q, odd, doc, page, pageSize }: z.output<typeof SupplyQuery>): Promise<{ items: SupplyChange[]; total: number }> {
    const where: Prisma.SupplyChangeWhereInput = { state: 'PENDING', kind, supplier, odd, ...(doc ? { docs: { has: doc } } : {}), ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { sku: { startsWith: q.toUpperCase() } }, { supplier: { contains: q, mode: 'insensitive' } }] } : {}) };
    const [items, total] = await Promise.all([
      this.db.supplyChange.findMany({ where, select: FIELDS, orderBy: [{ odd: 'desc' }, { supplier: 'asc' }, { name: 'asc' }, { id: 'asc' }], skip: (page - 1) * pageSize, take: pageSize }),
      this.db.supplyChange.count({ where }),
    ]);
    return { items: items as unknown as SupplyChange[], total };
  }

  /** Aprueba o deja así. Todo o nada: si algo falla, el catálogo queda como estaba. */
  async decide({ report, doc, approve, kind, supplier, ids, odd }: z.output<typeof SupplyDecision>, by: string, known?: Date): Promise<SupplyDone> {
    const asked: Prisma.SupplyChangeWhereInput = { state: 'PENDING', kind, supplier, ...(known ? { since: { lte: known } } : {}), ...(doc ? { docs: { has: doc } } : {}), ...(ids ? { id: { in: ids } } : {}) }, where = ids && odd ? asked : { ...asked, odd };
    const current = async (tx: Tx | PrismaService) => { if (!known && !doc && (await tx.supplyReport.findFirst({ orderBy: { id: 'desc' }, select: { id: true } }))?.id !== report) throw new ConflictException('Llegó una lista más nueva. Mira otra vez antes de decidir'); };
    const batch = randomUUID(), decided = { batch, decidedBy: by, decidedAt: new Date() };
    if (!approve) {
      const { count } = await this.db.$transaction(async (tx) => { await takeTurn(tx); await current(tx); return tx.supplyChange.updateMany({ where, data: { state: 'REJECTED', row: Prisma.DbNull, ...decided } }); });
      return { count, left: await this.db.supplyChange.count({ where: asked }), batch: null };
    }
    const touched = await this.db.supplyChange.findMany({ where, select: { productId: true, kind: true }, distinct: ['productId', 'kind'] });
    const products = [...new Set(touched.flatMap((t) => (t.productId ? [t.productId] : [])))], wide = products.length > 1_000 || touched.some((t) => t.kind === 'new' || t.kind === 'renamed');
    const count = await this.catalog.write(wide ? {} : products, async (tx) => {
      await takeTurn(tx); await current(tx);
      const rows = (await tx.supplyChange.findMany({ where, omit: { state: true } })) as unknown as Row[], undo = await this.apply(tx, rows, by);
      const done = rows.filter((r) => undo.has(r.id));
      await tx.$executeRaw`
        UPDATE supply_changes c SET state = 'APPLIED', row = NULL, undo = x.undo, batch = ${batch}::uuid, decided_by = ${by}, decided_at = ${decided.decidedAt}
        FROM jsonb_to_recordset(${JSON.stringify(done.map((r) => ({ id: r.id, undo: undo.get(r.id) })))}::jsonb) AS x(id uuid, undo jsonb) WHERE c.id = x.id`;
      // Lo que alguien ya cambió a mano se quita de la lista: si todavía es distinto, la próxima lo vuelve a traer
      await tx.supplyChange.deleteMany({ where });
      return done.length;
    }, LONG);
    return { count, left: await this.db.supplyChange.count({ where: asked }), batch: count ? batch : null };
  }

  /** Lo pone en el catálogo y devuelve cómo deshacer cada cosa. Lo que ya no está como cuando se comparó no se toca, y no sale en la respuesta. */
  private async apply(tx: Tx, rows: Row[], by: string) {
    const undo = new Map<string, Undo | null>(), now = await this.catalog.optionsOf(tx, rows.map((r) => r.sku)), edits: OptionEdit[] = [], enter: Row[] = [], names: { id: string; name: string }[] = [], show: string[] = [];
    for (const r of rows) {
      const at = now.get(r.sku);
      if (r.kind === 'new') { if (!at) { enter.push(r); undo.set(r.id, { added: true }); } continue; }
      if (!at || at.productId !== r.productId) continue;
      const { productId, product, status, alone, ...option } = at, set = (change: Partial<SavedOption>) => { edits.push({ productId, sku: r.sku, set: change }); undo.set(r.id, { option }); };
      if (r.kind === 'price' && option.price === r.before.price) set({ price: r.after.price! });
      else if (r.kind === 'moved' && option.supplier === r.before.supplier && option.warehouse === r.before.warehouse) set({ supplier: r.after.supplier!, warehouse: r.after.warehouse ?? option.warehouse });
      else if (r.kind === 'sold_out' && option.available) set({ available: false });
      else if (r.kind === 'back' && status === 'ARCHIVED') { show.push(productId); set({ available: true }); undo.set(r.id, { option, status: 'ARCHIVED' }); }
      else if (r.kind === 'back' && !option.available) set({ available: true });
      else if (r.kind === 'renamed' && product === r.before.name) {
        // Con otras opciones, las demás siguen siendo lo que eran: esta se va al producto que se llama como ella, y eso no tiene vuelta atrás
        if (alone) { names.push({ id: productId, name: r.after.name! }); undo.set(r.id, { name: product }); } else { edits.push({ productId, sku: r.sku, set: null }); enter.push(r); undo.set(r.id, null); }
      } else if (r.kind === 'gone' && status === 'ACTIVE') { edits.push({ productId, sku: r.sku, set: null }); undo.set(r.id, { option }); }
    }
    // Una misma opción puede traer varios cambios, y el que la quita manda
    const merged = new Map<string, OptionEdit>();
    for (const e of edits) { const was = merged.get(e.sku); merged.set(e.sku, was && was.set && e.set ? { ...e, set: { ...was.set, ...e.set } } : was?.set === null ? was : e); }
    const empty = await this.catalog.reshape(tx, [...merged.values()], by);
    for (const r of rows) if (r.kind === 'gone' && undo.has(r.id) && empty.has(r.productId!)) undo.set(r.id, { status: 'ACTIVE' });
    await this.catalog.setStatus(tx, show, 'ACTIVE', by);
    await this.catalog.rename(tx, names, by);
    if (enter.length) {
      const { products } = groupStore(enter.map((r) => r.row!), await this.catalog.stocked((await this.imports.line())?.id, tx));
      await this.catalog.applyBulk(tx, products, COLUMNS, true);
    }
    return undo;
  }

  /** Devuelve lo último que se aplicó, y no lo vuelve a proponer mientras siga igual en Dropi. */
  async undo(batch: string, by: string): Promise<{ count: number }> {
    const count = await this.catalog.write({}, async (tx) => {
      await takeTurn(tx);
      const rows = (await tx.supplyChange.findMany({ where: { batch, state: 'APPLIED', undo: { not: Prisma.DbNull } } })) as unknown as Row[];
      if (!rows.length) throw new ConflictException('Eso ya se había deshecho');
      const now = await this.catalog.optionsOf(tx, rows.map((r) => r.sku)), edits: OptionEdit[] = [], names: { id: string; name: string }[] = [], status = { ACTIVE: [] as string[], ARCHIVED: [] as string[] };
      for (const { sku, productId, kind, undo } of rows) {
        const was = undo!, at = now.get(sku);
        if (was.added) { if (at) edits.push({ productId: at.productId, sku, set: null }); continue; }
        if (was.name) names.push({ id: productId!, name: was.name });
        if (was.status) status[was.status].push(productId!);
        // Si se quitó y ya volvió por otro lado, no se repite
        if (was.option && (kind !== 'gone' || !at)) edits.push({ productId: productId!, sku, set: kind === 'gone' ? was.option : kind === 'price' ? { price: was.option.price } : kind === 'moved' ? { supplier: was.option.supplier, warehouse: was.option.warehouse } : { available: was.option.available } });
      }
      const merged = new Map<string, OptionEdit>();
      for (const e of edits) { const other = merged.get(e.sku); merged.set(e.sku, other?.set && e.set ? { ...e, set: { ...other.set, ...e.set } } : e); }
      await this.catalog.reshape(tx, [...merged.values()], by);
      await this.catalog.rename(tx, names, by);
      for (const to of ['ACTIVE', 'ARCHIVED'] as const) await this.catalog.setStatus(tx, status[to], to, by);
      await tx.supplyChange.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { state: 'REJECTED', undo: Prisma.DbNull, decidedBy: by, decidedAt: new Date() } });
      return rows.length;
    }, LONG);
    return { count };
  }

  /** Lo que contestaron por WhatsApp. Lo que se sale de lo normal solo se aprueba en el panel, viéndolo. */
  async answer(report: string, approve: boolean, by: string, from?: string) {
    // Entre la pregunta y la respuesta pueden llegar otras listas: se decide lo que se le contó y sigue igual
    const told = await this.db.supplyReport.findUnique({ where: { id: report }, select: { receivedAt: true } });
    const person = from && (await this.db.user.findUnique({ where: { id: from }, select: { name: true } }))?.name, name = person || `${by}, por WhatsApp`;
    if (!told) throw new ConflictException('Esa pregunta ya venció. Los cambios siguen en el panel');
    const { count, left } = await this.decide({ report, approve, supplier: undefined, odd: false }, name, told.receivedAt);
    this.live.emit({ t: 'changed', path: '/admin/assistant/decisions', by: person || by, conn: null });
    return { count, left };
  }

  /** Cuánto tiene cada proveedor en la página, y cuánto hay pendiente de él. */
  async suppliers(q?: string) {
    const rows = await this.db.$queryRaw<{ name: string; products: number; lowest: number | null; highest: number | null; pending: number }[]>`
      SELECT v.supplier AS name, count(DISTINCT p.id)::int AS products, min(v.price) AS lowest, max(v.price) AS highest, (SELECT count(*)::int FROM supply_changes c WHERE c.state = 'PENDING' AND c.supplier = v.supplier) AS pending
      FROM variants v JOIN products p ON p.id = v.product_id WHERE v.supplier IS NOT NULL AND p.status = 'ACTIVE' GROUP BY 1 ORDER BY 2 DESC, 1`;
    const words = normalize(q ?? '').split(' ').filter(Boolean), found = rows.filter((r) => words.every((w) => normalize(r.name).includes(w)));
    return { total: found.length, suppliers: found.slice(0, 40) };
  }

  static file(name: string) { if (!/\.(csv|xlsx)$/i.test(name)) throw new BadRequestException('Manda la lista en .csv o .xlsx'); return name; }
}
