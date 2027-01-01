import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { gunzip } from 'node:zlib';
import { BadRequestException, ConflictException, GoneException, Injectable, NotFoundException } from '@nestjs/common';
import type { BotMessage, ChatFile, ChatInput, ChatMessage, SessionUser } from '@athenea/contracts';
import type { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { LiveBus } from '../../platform/live-bus.js';
import { PrismaService } from '../../platform/prisma.service.js';
import { ImportsService } from '../imports/index.js';
import { BotService } from './bot.service.js';
import { SupplyService } from './supply.service.js';
import { fileName, read, type Said } from './whatsapp.js';

const unzip = promisify(gunzip);
/** Lo que se ve de la conversación. Lo de más atrás sigue guardado hasta que se vence. */
const SHOWN = 80;
/** La única hoja que dice qué producto de la página es cada fila: las demás no llevan nuestro código. */
const TEMPLATE = 'empresa';
/** Dropi cambia todos los días: con una hoja de ayer se propondrían precios que ya no son. */
const FRESH_MS = 12 * 3_600_000;
const MOST_ROWS = 30_000, MOST_BYTES = 20 * 1024 * 1024;

/** La conversación de cada persona con el asistente: lo que escribe, lo que le contesta el bot y las hojas que trae. */
@Injectable()
export class TalkService {
  constructor(private readonly db: PrismaService, private readonly bot: BotService, private readonly supply: SupplyService, private readonly imports: ImportsService, private readonly live: LiveBus) {}

  async list(userId: string): Promise<ChatMessage[]> {
    const rows = (await this.db.assistantMessage.findMany({ where: { userId }, omit: { file: true }, orderBy: { id: 'desc' }, take: SHOWN })).toReversed();
    const pending = await this.supply.pendingOf(rows.filter((r) => (r.body as unknown as Said).file?.compared).map((r) => r.id));
    return rows.map(({ id, createdAt, who, body, working }) => {
      const { file, ...said } = body as unknown as Said;
      return { id, at: createdAt.toISOString(), who: who as ChatMessage['who'], ...said, ...(working ? { working } : {}), ...(file ? { file: { name: file.name, title: file.title, size: file.size, rows: file.rows, state: stateOf(file, createdAt), compared: file.compared ? { ...file.compared, groups: pending.filter((p) => p.doc === id).map(({ doc: _, ...g }) => g) } : null } } : {}) };
    });
  }

  /** Se anota antes de mandarlo, para que la respuesta quede debajo. Si el bot no está, no queda nada escrito. */
  async say({ id: userId }: SessionUser, { text, option }: z.output<typeof ChatInput>) {
    const { id } = await this.add(userId, 'me', { text }, true);
    try { await this.bot.say(userId, id, text, option); } catch (error) { await this.db.assistantMessage.deleteMany({ where: { id } }); throw error; }
  }

  async add(userId: string, who: ChatMessage['who'], body: Said, working = false, more: { key?: string; file?: Buffer } = {}) {
    const row = await this.db.assistantMessage.create({ data: { userId, who, body: body as unknown as Prisma.InputJsonValue, working, key: more.key, file: more.file && new Uint8Array(more.file) }, select: { id: true } });
    this.live.emit({ t: 'said', userId });
    return row;
  }

  /** Lo que contesta el bot. Si lo repite porque no supo que llegó, no sale dos veces. Sin `a` es un aviso de la cuenta: le llega a cada persona del panel. */
  async hear({ id: key, a: userId, tipo, payload, sigue, doc }: z.output<typeof BotMessage>) {
    const people = (await this.db.user.findMany({ where: { id: userId ?? undefined, status: 'ACTIVE' }, select: { id: true } })).map(({ id }) => ({ id, key: userId ? key : keyFor(key, id) }));
    if (!people.length) throw new NotFoundException('Esa persona ya no está en el panel');
    const before = await this.db.assistantMessage.findMany({ where: { key: { in: people.map((p) => p.key) } }, select: { key: true } }), left = people.filter((p) => !before.some((b) => b.key === p.key));
    if (!left.length) return { ok: true };
    const { said, from } = read(tipo, payload);
    let file: Buffer | undefined;
    if (said.file) {
      const got = from ? await this.bot.file(from) : null;
      Object.assign(said.file, { name: fileName(said.file.name, doc?.titulo), size: got?.size ?? 0, lost: !got, title: doc?.titulo ?? '', rows: doc?.total ?? null, fmt: doc?.fmt ?? '', whole: doc?.entero ?? false });
      file = got?.content;
    }
    for (const p of left) try { await this.add(p.id, 'bot', said, sigue, { key: p.key, file }); } catch (error) { if ((error as { code?: string }).code !== 'P2002') throw error; }
    return { ok: true };
  }

  async restart(userId: string) { await this.db.assistantMessage.deleteMany({ where: { userId } }); this.live.emit({ t: 'said', userId }); }

  /** Lo hablado, para la inteligencia artificial: de las hojas solo cuáles fueron. */
  async history(userId: string, most: number) {
    const rows = (await this.db.assistantMessage.findMany({ where: { userId }, omit: { file: true }, orderBy: { id: 'desc' }, take: most })).toReversed();
    return rows.map(({ who, body }) => { const { text, file } = body as unknown as Said; return { mine: who === 'me', text: [who === 'bot' ? '[Bot de Dropi]' : '', text, file ? `[Le entregó la hoja ${file.name}${file.rows === null ? '' : `, con ${file.rows} productos`}]` : ''].filter(Boolean).join(' ') || '[Sin texto]' }; });
  }

  async file(userId: string, id: string) {
    const row = await this.db.assistantMessage.findFirst({ where: { id, userId } }), said = row?.body as unknown as Said | undefined;
    if (!row || !said?.file) throw new NotFoundException('No encontrado');
    if (!row.file) throw new GoneException('Esa hoja no alcanzó a llegar. Pídela otra vez.');
    return { at: row.createdAt, said, file: said.file, content: await unzip(row.file) };
  }

  /** Qué tiene distinto la página frente a la hoja. Lo que encuentra queda por aprobar, como lo que trae el bot cada día. */
  async compare(user: SessionUser, id: string): Promise<{ ok: true }> {
    const { at, said, file, content } = await this.file(user.id, id);
    if (file.fmt !== TEMPLATE) throw new BadRequestException('Esa hoja no es la plantilla de la empresa, y las demás no traen nuestro código. Pídela con la plantilla de la empresa y la comparo.');
    if (stateOf(file, at) === 'old') throw new ConflictException('Esa hoja ya tiene más de 12 horas y Dropi cambia todos los días. Pídela otra vez y la comparo.');
    if ((file.rows ?? 0) > MOST_ROWS) throw new BadRequestException('Son demasiados productos para una sola hoja. Pídela por proveedor.');
    const { rows, list } = await this.imports.readList(content, file.name);
    if (rows > MOST_ROWS) throw new BadRequestException('Son demasiados productos para una sola hoja. Pídela por proveedor.');
    const products = list.flatMap((part) => JSON.parse(part) as { sku: string; variants: { supplier?: string }[] }[]), suppliers = [...new Set(products.flatMap((p) => p.variants[0]?.supplier ?? []))];
    // Solo con todo lo de esos proveedores se pregunta por lo que ya no está: en una hoja con filtros nadie esperaría verlo
    const skus = [...new Set([...products.map((p) => p.sku), ...(file.whole ? await this.supply.skusOf(suppliers) : [])])];
    const { stock, gone, seenAt } = await this.bot.state(skus);
    const tally = await this.supply.compare(id, list, gone, stock, user.name);
    await this.db.assistantMessage.updateMany({ where: { id }, data: { body: { ...said, file: { ...file, compared: { at: new Date().toISOString(), seenAt: seenAt?.toISOString() ?? null, ...tally } } } as unknown as Prisma.InputJsonValue } });
    this.live.emit({ t: 'said', userId: user.id });
    return { ok: true };
  }

  /** La lleva a Carga masiva, con sus fotos y sus categorías por revisar. */
  async toImport(user: SessionUser, id: string) {
    const { file, content } = await this.file(user.id, id);
    if (file.fmt !== TEMPLATE) throw new BadRequestException('Carga masiva solo recibe la plantilla de la empresa.');
    if (content.length > MOST_BYTES) throw new BadRequestException('La hoja pesa más de lo que recibe Carga masiva. Pídela por proveedor.');
    const job = await this.imports.preview(content, file.name, user.id);
    this.live.emit({ t: 'changed', path: '/admin/imports', by: user.name, conn: null });
    return { id: job.id };
  }
}

const stateOf = (file: NonNullable<Said['file']>, at: Date): ChatFile['state'] => (file.lost ? 'lost' : file.fmt !== TEMPLATE ? 'plain' : Date.now() - at.getTime() > FRESH_MS ? 'old' : 'ready');
/** El mismo aviso para varias personas: una clave por cada una, y siempre la misma si el bot lo repite. */
const keyFor = (key: string, person: string) => createHash('sha256').update(key + person).digest('hex').slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
