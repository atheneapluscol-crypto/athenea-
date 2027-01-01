import type { HistoryAction, HistoryChange, HistoryItem, HistoryKind, HistoryQuery } from '@athenea/contracts';
import type { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import type { PrismaService } from '../../platform/prisma.service.js';

/** Una ficha en palabras: cada dato con su nombre, como lo lee una persona. Si lo que se compara no es lo que se muestra, va aparte en `is`. */
type Fact = { field: string; of?: string; say: string; is?: string };
type Sheet = { subject: string; facts: Fact[] };
type Db = PrismaService;

const PAGE = 30, MOST_CHANGES = 40, LONGEST = 160;
const cop = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });
const moment = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' });
const money = (n: number | null) => (n === null ? 'Consultar' : `$ ${cop.format(n)}`);
const yes = (v: boolean) => (v ? 'Sí' : 'No');
const many = (n: number, one: string, more: string) => (n ? `${n} ${n === 1 ? one : more}` : '');
const fact = (field: string, say: string | null | undefined, is?: unknown): Fact => ({ field, say: say ?? '', ...(is === undefined ? {} : { is: JSON.stringify(is) }) });
const STATUS = { DRAFT: 'Borrador', ACTIVE: 'Publicado', ARCHIVED: 'Archivado' };
const CONTACT = { NEW: 'Nuevo', CONTACTED: 'Contactado', JOINED: 'Ya vende', DISCARDED: 'Descartado' };

/** Cómo se lee cada cosa del panel. Lo que no está aquí no sale en el historial. */
const READ: Partial<Record<HistoryKind, (db: Db, id: string) => Promise<Sheet | null>>> = {
  async product(db, id) {
    const p = await db.product.findUnique({ where: { id }, include: { category: { select: { name: true } }, variants: { orderBy: { position: 'asc' } } } });
    return p && { subject: p.name, facts: [
      fact('Nombre', p.name), fact('Estado', STATUS[p.status]), fact('Categoría', p.category.name),
      ...p.variants.map((v) => ({ ...fact('Precio', `${money(v.price)}${v.available ? '' : ', agotado'}`), of: v.label })),
      ...p.variants.flatMap((v) => (v.sku || v.supplier || v.warehouse ? [{ ...fact('De quién es', [v.sku, v.supplier, v.warehouse].filter(Boolean).join(' · ')), of: v.label }] : [])),
      fact('Fotos', many(p.imageUrls.length, 'foto', 'fotos'), p.imageUrls), fact('Descripción', p.description), fact('Qué cambia entre las opciones', p.optionName), fact('Formulario', p.formUrl),
      fact('Código (SKU)', p.sku), fact('Orden', String(p.position)), fact('Revisado', yes(p.reviewedAt !== null)),
    ] };
  },
  async category(db, id) {
    const c = await db.category.findUnique({ where: { id }, include: { parent: { select: { name: true } } } });
    return c && { subject: c.name, facts: [fact('Nombre', c.name), fact('Dentro de', c.parent?.name), fact('Visible', yes(c.isActive)), fact('Descripción', c.description), fact('Foto', c.imageUrl && 'Con foto', c.imageUrl)] };
  },
  async course(db, id) {
    const c = await db.course.findUnique({ where: { id } });
    return c && { subject: c.title, facts: [fact('Título', c.title), fact('Publicada', yes(c.published)), fact('Es la inicial', yes(c.initial)), fact('Descripción', c.description), fact('Portada', c.coverUrl && 'Con portada', c.coverUrl), fact('Encuesta', many((c.survey as unknown[]).length, 'pregunta', 'preguntas'), c.survey)] };
  },
  async lesson(db, id) {
    const l = await db.lesson.findUnique({ where: { id }, include: { course: { select: { title: true } } } });
    return l && { subject: l.title, facts: [fact('Título', l.title), fact('Capacitación', l.course.title), fact('Resumen', l.summary), fact('Texto', l.body), fact('Video', l.videoId && 'Con video', l.videoId), fact('Transcripción', l.transcript), fact('PDF', l.documentUrl && 'Con PDF', l.documentUrl), fact('Guía interactiva', l.guide), fact('Enlaces', many((l.resources as unknown[]).length, 'enlace', 'enlaces'), l.resources)] };
  },
  async live(db, id) {
    const s = await db.liveSession.findUnique({ where: { id } });
    return s && { subject: s.title, facts: [fact('Título', s.title), fact('Cuándo', moment.format(s.startsAt)), fact('Duración', `${s.minutes} minutos`), fact('Quién la da', s.host), fact('Descripción', s.description), fact('Enlace', s.joinUrl)] };
  },
  async task(db, id) {
    const t = await db.task.findUnique({ where: { id } });
    return t && { subject: t.title, facts: [fact('Título', t.title), fact('Día', t.day), fact('Hora', t.time), fact('Hecho', yes(t.done))] };
  },
  // De quien dejó sus datos no se copia el nombre: si se borra, no puede quedar aquí. Se busca al mostrarlo
  async referral(db, id) { const r = await db.referral.findUnique({ where: { id }, select: { status: true } }); return r && { subject: '', facts: [fact('Estado', CONTACT[r.status])] }; },
  async applicant(db, id) { const a = await db.applicant.findUnique({ where: { id }, select: { status: true } }); return a && { subject: '', facts: [fact('Estado', CONTACT[a.status])] }; },
  async person(db, id) { const p = await db.user.findUnique({ where: { id }, select: { name: true } }); return p && { subject: p.name, facts: [] }; },
  async import(db, id) {
    const job = await db.importJob.findUnique({ where: { id }, select: { fileName: true, summary: true } }), { created = 0, updated = 0 } = (job?.summary ?? {}) as { created?: number; updated?: number };
    return job && { subject: job.fileName, facts: [fact('Productos nuevos', String(created)), fact('Productos actualizados', String(updated))] };
  },
};

const ID = '([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})';
/** De qué habla cada dirección de la API. */
const ROUTES = ([
  [`catalog/products(?:/${ID})?(?:/review)?`, 'product'], [`catalog/categories(?:/${ID}|/order)?`, 'category'],
  [`training/courses/${ID}/lessons/order`, 'course'], [`training/courses/[^/]+/lessons`, 'lesson'], [`training/lessons/${ID}`, 'lesson'],
  [`training/courses(?:/${ID}|/order)?`, 'course'], [`training/live(?:/${ID})?`, 'live'], [`tasks(?:/${ID})?`, 'task'],
  [`referrals/${ID}`, 'referral'], [`applicants/${ID}`, 'applicant'], [`people(?:/${ID})?(?:/code)?`, 'person'], [`imports/${ID}/confirm`, 'import'], ['assistant/(?:decisions|undo)', 'supply'],
] as [string, HistoryKind][]).map(([path, kind]) => [new RegExp(`^/admin/${path}$`, 'i'), kind] as const);

/** De un texto largo, el pedazo donde empieza a ser distinto. */
function excerpt(text: string, at: number) {
  const flat = text.replace(/\s/g, ' '), start = flat.length > LONGEST && at > 40 ? at - 30 : 0, cut = flat.slice(start, start + LONGEST).toWellFormed();
  return `${start ? '…' : ''}${cut}${start + LONGEST < flat.length ? '…' : ''}`;
}
export function compare(before: Fact[], after: Fact[]): HistoryChange[] {
  const key = (f: Fact) => `${f.field}\0${f.of ?? ''}`, was = new Map(before.map((f) => [key(f), f])), now = new Map(after.map((f) => [key(f), f]));
  return [...new Set([...now.keys(), ...was.keys()])].flatMap((k) => {
    const a = was.get(k), b = now.get(k), from = a?.say ?? '', to = b?.say ?? '', { field, of } = (b ?? a)!;
    if (a && b ? (a.is ?? a.say) === (b.is ?? b.say) : !from && !to) return [];
    let at = 0; while (at < from.length && from[at] === to[at]) at++;
    // Otra foto en lugar de la que había: las dos se dicen igual
    return [{ field, ...(of === undefined ? {} : { of }), from: from === to ? '' : excerpt(from, at), to: from === to ? 'Cambió' : excerpt(to, at) }];
  }).slice(0, MOST_CHANGES);
}

type Told = { action: HistoryAction; kind: HistoryKind; subjectId?: string; subject: string; changes: Prisma.InputJsonValue[] };
type Body = { status?: keyof typeof STATUS; categoryId?: string; priceChangePercent?: number; ids?: string[] } | undefined;

/** Mira cómo estaba antes del cambio y devuelve con qué contarlo después. Nada, si eso no se cuenta. */
export async function watch(db: Db, method: string, path: string): Promise<((result: unknown, body: unknown) => Promise<Told | undefined>) | undefined> {
  const route = ROUTES.map(([like, kind]) => ({ found: like.exec(path), kind })).find((r) => r.found);
  if (!route) return undefined;
  const { kind } = route, known = route.found![1], read = READ[kind]!, before = known ? await read(db, known) : null;
  const tell = (action: HistoryAction, subject: string, facts: HistoryChange[] = [], id = known): Told => ({ action, kind, subject, subjectId: id, changes: facts as unknown as Prisma.InputJsonValue[] });
  return async (result, sent) => {
    if (kind === 'supply') { const { count } = result as { count: number }; return count && (sent as { approve?: boolean }).approve !== false ? tell(path.endsWith('/undo') ? 'undone' : 'approved', String(count)) : undefined; }
    if (path.endsWith('/order')) return tell('ordered', before?.subject ?? '');
    if (method === 'PATCH' && !known) return { ...tell('edited', String((result as { updated?: number } | undefined)?.updated ?? (sent as Body)?.ids?.length ?? 0), await inBulk(db, sent as Body)), kind: 'products' };
    if (method === 'DELETE') return before ? tell('deleted', before.subject, compare(before.facts, [])) : undefined;
    // Lo creado se reconoce por lo que respondió la API; varias sesiones de una vez, por la primera
    const made = result as { id?: string; person?: { id: string } } | { id: string }[] | undefined, id = known ?? (Array.isArray(made) ? made[0]?.id : made?.id ?? made?.person?.id);
    const after = id ? await read(db, id) : null;
    if (!after) return undefined;
    if (kind === 'import') return tell('imported', after.subject, compare([], after.facts));
    if (path.endsWith('/code')) return tell('code', after.subject);
    if (!known) return tell('created', after.subject, compare([], after.facts), id);
    const changes = compare(before?.facts ?? [], after.facts);
    // Guardar sin haber cambiado nada no es un cambio
    if (!changes.length) return undefined;
    const only = changes.length === 1 && changes[0]!.field === 'Revisado' ? changes[0]!.to : undefined;
    return only ? tell(only === 'Sí' ? 'reviewed' : 'unreviewed', after.subject) : tell('edited', after.subject, changes);
  };
}

async function inBulk(db: Db, { status, categoryId, priceChangePercent: percent }: NonNullable<Body> = {}): Promise<HistoryChange[]> {
  const to = [
    status && fact('Estado', STATUS[status]), categoryId && fact('Categoría', (await db.category.findUnique({ where: { id: categoryId }, select: { name: true } }))?.name),
    percent && fact('Precios', `${percent > 0 ? 'Subieron' : 'Bajaron'} ${String(Math.abs(percent)).replace('.', ',')} %`),
  ];
  return compare([], to.filter((f) => typeof f === 'object'));
}

export async function readHistory(db: Db, { person, before }: z.output<typeof HistoryQuery>): Promise<{ items: HistoryItem[]; next: string | null }> {
  // El identificador lleva la hora adelante: ordenar por él es ordenar por cuándo fue
  const rows = await db.auditLog.findMany({ where: { kind: { not: null }, actorId: person, id: before && { lt: before } }, orderBy: { id: 'desc' }, take: PAGE + 1 }), page = rows.slice(0, PAGE);
  const idsOf = (kind: HistoryKind) => ({ where: { id: { in: page.flatMap((r) => (r.kind === kind && r.subjectId ? [r.subjectId] : [])) } }, select: { id: true, name: true } });
  const [referrals, applicants, people] = await Promise.all([db.referral.findMany(idsOf('referral')), db.applicant.findMany(idsOf('applicant')), db.user.findMany({ where: { id: { in: page.map((r) => r.actorId) } }, select: { id: true, name: true } })]);
  const names = new Map([...referrals, ...applicants, ...people].map((r) => [r.id, r.name]));
  return {
    items: page.map((r) => ({
      id: r.id, at: r.createdAt.toISOString(), person: { id: r.actorId, name: names.get(r.actorId) ?? r.actorName ?? 'Alguien que ya no está' },
      action: r.action as HistoryAction, kind: r.kind as HistoryKind, subjectId: r.subjectId, subject: r.subject || (names.get(r.subjectId ?? '') ?? ''), changes: r.changes as unknown as HistoryChange[],
    })),
    next: rows.length > PAGE ? page.at(-1)!.id : null,
  };
}
