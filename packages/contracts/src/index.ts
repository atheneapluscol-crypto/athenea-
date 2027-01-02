import { z } from 'zod';
import { isVideoId, JOIN_QUESTIONS, LICENSE_STATUSES, ORDER_STATUSES, SUPPLY_KINDS, SUPPORT_SENDERS, SUPPORT_STATUSES } from './navegador.js';
import { transcriptLines, transcriptText, type TranscriptLine } from './transcript.js';

export * from './navegador.js';
export * from './transcript.js';
export { imageWidths, ownImage, type OwnImage } from './images.js';

/** Pesos colombianos, siempre enteros. null = "Consultar". */
export const Price = z.number().int().min(0).max(100_000_000).nullable();
/** Sin lo que la base no puede guardar: el carácter nulo y las mitades sueltas de un emoji cortado. */
export const storable = (v: string) => v.replaceAll('\0', '').toWellFormed();
const clean = () => z.string().overwrite(storable).trim();
const text = (max: number) => clean().min(1).max(max);
/** Una hora del día, de 00:00 a 23:59. */
const Time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const optionalText = (max: number) => clean().max(max).nullish().transform((v) => v || null);
const Search = clean().max(80).optional().transform((v) => v || undefined);
export const HttpUrl = z.url({ protocol: /^https?$/ }).max(2000).overwrite(storable);
const optionalUrl = HttpUrl.nullish().transform((v) => v ?? null);
const intParam = (def: number, max: number) => z.coerce.number().int().min(1).max(max).default(def);
const Slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(160);

export const Paging = z.object({ page: intParam(1, 10_000), pageSize: intParam(24, 100) });
/** Cómo se llama cada pieza guardada del catálogo. Al cambiar algo, la API dice cuáles y la web rehace solo esas páginas; `catalog` a secas son todas. */
export const catalogTag = { tree: 'catalog:arbol', list: (category = '') => `catalog:en:${category}`, product: (slug: string) => `catalog:p:${slug}` };
export interface Page<T> { items: T[]; total: number; page: number; pageSize: number }

// ---------- Cuentas del panel ----------
// Los distribuidores no tienen cuenta: navegan y consultan por WhatsApp.
/** Colombia: acepta "300 123 4567" o "+57 300..." y normaliza a 573001234567. */
export const Phone = z.string().transform((v, ctx) => {
  const digits = v.replace(/\D/g, '');
  const full = digits.length === 10 ? `57${digits}` : digits;
  if (!/^[\d\s()+.-]+$/.test(v) || full.length < 11 || full.length > 15) {
    ctx.addIssue({ code: 'custom', message: 'Teléfono inválido' });
    return z.NEVER;
  }
  return full;
});
/** Cédula, de Colombia o de extranjería: acepta "1.234.567.890" y deja solo los números. */
export const Document = z.string().transform((v, ctx) => {
  const digits = v.replace(/\D/g, '');
  if (!/^[\d\s.]+$/.test(v) || digits.length < 5 || digits.length > 12) {
    ctx.addIssue({ code: 'custom', message: 'Cédula inválida' });
    return z.NEVER;
  }
  return digits;
});
/** El código con el que se entra al panel. Da igual si llega en minúscula, con guiones o con espacios. */
const AccessCode = z.string().max(64).transform((v) => v.replace(/[\s-]/g, '').toUpperCase());

export const LoginInput = z.object({ code: AccessCode });
export const NewCodeInput = z.object({ current: AccessCode });
export const ProfileInput = z.object({ name: text(80) });
/** El dueño y quien desarrolla crean y quitan a los demás. Trabajar, trabajan todos por igual. */
export type Role = 'OWNER' | 'DEVELOPER' | 'MEMBER';
export const PersonInput = z.object({ name: text(80) });
/** Una persona que entra al panel. De su código solo se saben los cuatro primeros signos. */
export interface Person { id: string; name: string; role: Role; color: number; photo: string | null; since: string; codeStart: string | null }
/** JPG en base64, ya recortado. */
export const PhotoInput = z.object({ image: z.base64().max(200_000).startsWith('/9j/', 'Usa una foto JPG') });

export const THEMES = ['light', 'dark', 'auto'] as const, ACCENTS = ['azul', 'turquesa', 'indigo', 'violeta', 'fucsia', 'grafito'] as const, SIZES = ['s', 'm', 'l'] as const;
export const SECTIONS = ['soporte', 'consultas', 'aspirantes', 'referidos', 'productos', 'categorias', 'carga', 'capacitaciones', 'sesiones'] as const;
export const BLOCKS = ['cifras', 'grafico', 'consultas', 'pendientes'] as const;
export type Section = (typeof SECTIONS)[number];
export type Block = (typeof BLOCKS)[number];
/** Un orden completo: sin repetidos y, al final, lo que falte. Así una sección nueva aparece aunque ya hubiera un orden guardado. */
const order = <T extends string>(all: readonly T[]) => z.array(z.enum(all)).max(50).transform((list): T[] => [...new Set([...(list as T[]), ...all])]);
const some = <T extends string>(all: readonly T[]) => z.array(z.enum(all)).max(50).transform((list): T[] => [...new Set(list as T[])]);
/** El panel al gusto de quien lo usa. */
export const Preferences = z.object({
  theme: z.enum(THEMES), accent: z.enum(ACCENTS), size: z.enum(SIZES),
  menu: order(SECTIONS), menuHidden: some(SECTIONS), blocks: order(BLOCKS), blocksHidden: some(BLOCKS),
  start: z.enum(['resumen', ...SECTIONS]), chart: z.enum(['DAY', 'WEEK', 'MONTH']), calendar: z.enum(['mes', 'semana', 'dia']),
});
export type Preferences = z.output<typeof Preferences>;
export const USUAL: Preferences = { theme: 'light', accent: 'azul', size: 'm', menu: [...SECTIONS], menuHidden: [], blocks: [...BLOCKS], blocksHidden: [], start: 'resumen', chart: 'DAY', calendar: 'mes' };
/** Lo guardado, con lo de siempre en lo que falte o ya no exista. */
export function readPreferences(saved: unknown): Preferences {
  const from = (saved ?? {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(Preferences.shape).map(([key, field]) => { const r = field.safeParse(from[key]); return [key, r.success ? r.data : USUAL[key as keyof Preferences]]; })) as Preferences;
}

export interface SessionUser { id: string; role: Role; color: number; name: string; /** Dirección de su foto; cambia cuando la foto cambia. */ photo: string | null; since: string; preferences: Preferences }

// ---------- Catálogo ----------
export const ProductStatus = z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']);
export const ProductSort = z.enum(['default', 'price_asc', 'price_desc', 'newest', 'name']);
export const ProductQuery = Paging.extend({
  category: Slug.optional(),
  q: Search,
  sort: ProductSort.default('default'),
});
export const AdminProductQuery = ProductQuery.extend({
  status: ProductStatus.optional(),
  issue: z.enum(['no_price', 'no_image', 'no_review']).optional(),
});
/** Cómo se llaman las opciones de lo que tienen varios proveedores o bodegas: la página no dice cuáles son. */
export const storeLabel = (at: number, total: number) => (total > 1 ? `Opción ${at + 1}` : 'Único');
/** El código con el que la empresa maneja el producto. Solo se ve en el panel. */
const Sku = text(80).regex(/^[A-Za-z0-9._-]+$/, 'Solo letras, números, punto, guion');
/** `sku`, `supplier` y `warehouse` son internos: quién la ofrece y de dónde sale. Sin `sku`, es el del producto. */
export const VariantInput = z.object({
  label: text(160), price: Price, available: z.boolean().default(true),
  sku: z.union([z.literal('').transform(() => null), Sku]).nullish().transform((v) => v ?? null), supplier: optionalText(80), warehouse: optionalText(160),
});
export const ProductInput = z.object({
  sku: Sku.optional(),
  name: text(200),
  description: optionalText(10_000),
  categoryId: z.uuid(),
  optionName: optionalText(60),
  /** Donde se registra la venta o la solicitud: planes de telefonía, bancos. En la página es un botón. */
  formUrl: optionalUrl,
  imageUrls: z.array(HttpUrl).max(12).default([]),
  status: ProductStatus.default('ACTIVE'),
  position: z.number().int().min(0).max(1_000_000).default(0),
  variants: z.array(VariantInput).min(1).max(100)
    .refine((v) => new Set(v.map((x) => x.label.toLowerCase())).size === v.length, 'Variantes repetidas'),
});
/** `seen`: de cuándo es lo que se estaba editando. Si alguien guardó después, no se guarda encima: se avisa. */
export const ProductSave = ProductInput.extend({ seen: z.iso.datetime().optional(), reviewed: z.boolean().optional() });
export const ReviewInput = z.object({ reviewed: z.boolean() });
export const BulkProductPatch = z.object({
  ids: z.array(z.uuid()).min(1).max(1000),
  status: ProductStatus.optional(),
  categoryId: z.uuid().optional(),
  /** Sube o baja precios en porcentaje; redondea a $100. */
  priceChangePercent: z.number().min(-90).max(500).optional(),
}).refine((v) => v.status || v.categoryId || v.priceChangePercent !== undefined, 'Nada que actualizar');
export const CategoryInput = z.object({
  name: text(120), slug: Slug.optional(), description: optionalText(2000), imageUrl: optionalUrl,
  parentId: z.uuid().nullish().transform((v) => v ?? null),
  position: z.number().int().min(0).max(10_000).default(0), isActive: z.boolean().default(true),
});

/** El orden de las categorías de un mismo sitio. Las que vienen de otro lado se mudan aquí. */
export const CategoryOrder = z.object({
  parentId: z.uuid().nullable(),
  ids: z.array(z.uuid()).min(1).max(500).refine((ids) => new Set(ids).size === ids.length, 'Hay categorías repetidas'),
});

// ---------- Carga masiva ----------
/** Con qué se puede separar lo que trae un archivo antes de aplicarlo. */
/** `options`: lo ofrecen varios. `far`: entre sus opciones, una vale más del doble que otra. `odd`: por el nombre, no parece un producto. */
export const IMPORT_SHOWS = ['new', 'changed', 'no_price', 'no_image', 'options', 'far', 'odd', 'skipped'] as const;
export type ImportShow = (typeof IMPORT_SHOWS)[number];
/**
 * `section` es la clave que viene en `sections`; `warehouse` y `supplier`, el nombre tal como está en el archivo.
 * Se avanza por el lugar en el archivo (`after`), no por páginas: mientras se revisa se quitan productos y se les pone foto, y una página se correría.
 */
export const ImportItemsQuery = z.object({ after: z.coerce.number().int().min(0).max(20_000_000).default(0), pageSize: intParam(60, 100), q: Search, section: clean().max(1300).optional(), warehouse: clean().max(160).optional(), supplier: clean().max(80).optional(), show: z.enum(IMPORT_SHOWS).optional() });
/** Lo que ofrece un proveedor o una bodega. `also`: otros SKU con los que venía repetida en el archivo. */
export interface ImportOption { label: string; price: number | null; sku: string | null; supplier: string | null; warehouse: string | null; also?: string[] }
/** Un producto del archivo, como va a quedar. `before`: lo que hoy dice el catálogo, si ya estaba. */
export interface ImportItem {
  /** Su lugar en la lista. */
  at: number; sku: string; name: string; description: string | null; category: string[]; options: ImportOption[]; minPrice: number | null; maxPrice: number | null; imageUrls: string[];
  before: { name: string; category: string; minPrice: number | null; maxPrice: number | null } | null;
  changed: boolean; noPrice: boolean; skipped: boolean;
  /** Se separó de otros que se llaman igual: el SKU del que los juntaba. */ from: string | null;
}
export interface ImportItems {
  items: ImportItem[]; total: number; /** Desde dónde sigue la lista. `null`: no hay más. */ next: number | null;
  /** De todo el archivo, sin contar lo que se dejó por fuera. */
  counts: Record<'all' | ImportShow, number>;
  sections: { key: string; path: string[]; count: number; isNew: boolean }[]; warehouses: { name: string; count: number }[]; suppliers: { name: string; count: number }[];
}
const photos = z.array(HttpUrl).max(12);
/** Lo que se decide al revisar una carga: la foto de un producto, dejarlo por fuera, o que cada una de sus opciones sea un producto aparte. */
export const ImportEdits = z.object({ items: z.array(z.object({ sku: Sku, imageUrls: photos.optional(), skipped: z.boolean().optional(), split: z.boolean().optional() })).min(1).max(500) });
/** Los nombres de unos archivos, para saber de qué producto es cada foto. */
export const PhotoNames = z.object({ names: z.array(clean().max(300)).min(1).max(1000) });
/** `at`: su lugar entre las fotos del producto, si el nombre lo dice ("SKU-2.jpg"). */
export type PhotoMatch = { sku: string; at: number } | null;
export const CatalogPhotos = z.object({ items: z.array(z.object({ sku: Sku, imageUrls: photos.min(1) })).min(1).max(500) });

export interface CategoryNode {
  id: string; slug: string; name: string; description: string | null; imageUrl: string | null;
  productCount: number; children: CategoryNode[];
}
export interface ProductCard {
  id: string; slug: string; name: string; imageUrl: string | null; category: { slug: string; name: string };
  optionName: string | null; minPrice: number | null; maxPrice: number | null; variantCount: number;
  /** Plazos, tamaños o planes, en el orden del dueño. Vacío si el producto tiene una sola forma de venderse. */
  options: string[]; available: boolean;
  /** Su foto en 150 bytes, ya escrita en la respuesta: se ve borrosa mientras llega la buena. */
  mini: string | null;
}
export interface ProductDetail extends Omit<ProductCard, 'mini'> {
  description: string | null; formUrl: string | null; imageUrls: string[];
  variants: { id: string; label: string; price: number | null; available: boolean }[];
}

// ---------- Capacitaciones ----------
/** El `id` amarra las respuestas a su pregunta aunque cambie la redacción. */
export type SurveyQuestion = { id: string; text: string } & ({ kind: 'scale' } | { kind: 'text' } | { kind: 'choice'; options: string[] });
/** La encuesta al terminar una capacitación opcional: la misma en todas, y queda guardada con cada una. */
export const DEFAULT_SURVEY: SurveyQuestion[] = [
  { id: 'sirvio', kind: 'scale', text: '¿Qué tanto te sirvió?' },
  { id: 'listo', kind: 'choice', text: '¿Ya te sientes listo para vender con esto?', options: ['Sí, ya mismo', 'Casi, me faltan cosas', 'Todavía no'] },
  { id: 'falto', kind: 'text', text: '¿Qué te gustaría que explicáramos mejor?' },
];
/** Sin `position` conserva su puesto. `initial`: la que ve quien quiere empezar a vender; al marcar una, la de antes deja de serlo. */
export const CourseInput = z.object({
  title: text(160), slug: Slug.optional(), description: optionalText(5000), coverUrl: optionalUrl,
  published: z.boolean().default(false), position: z.number().int().min(0).max(10_000).optional(), initial: z.boolean().optional(),
});
/** Quién mira es un número al azar que guarda su navegador: sirve para contar personas, no para saber quiénes son. */
export const VisitInput = z.object({ visitor: z.uuid(), done: z.boolean().default(false) });
export const SurveyAnswer = z.object({ visitor: z.uuid(), answers: z.record(z.string().max(40), z.union([z.number().int().min(1).max(5), clean().max(500)])) });
/** `people` abrió algo; `finished` terminó todo lo que tiene hoy; `recent`, las que llegaron en los últimos 30 días. */
export interface CourseStats { people: number; finished: number; recent: number; answers: number; score: number | null; lessons: Record<string, { people: number; finished: number }> }
export interface TrainingStats { people: number; courses: Record<string, CourseStats> }
/** Por pregunta: cuántas personas eligieron cada valor, o lo último que escribieron. */
export interface SurveyResults { total: number; questions: Record<string, { counts: Record<string, number>; texts: { text: string; at: string }[]; written: number }> }
export const VideoId = z.string().refine(isVideoId, 'Ese video no existe');
/** Una lección con video es un video; sin él, es una guía: un PDF, un texto o ambos. */
export type LessonKind = 'video' | 'guide';
export interface LessonCard { id: string; title: string; summary: string | null; kind: LessonKind; durationSeconds: number; thumbUrl: string | null; hasDocument: boolean; /** Su guía interactiva, si lleva una (`apps/web/src/guides`). */ guide: string | null }
export interface CourseCard { id: string; slug: string; title: string; description: string | null; coverUrl: string | null; initial: boolean; lessons: LessonCard[] }
/** Lo de la tarjeta y las preguntas del final. */
export interface CourseDetail extends CourseCard { survey: SurveyQuestion[] }
export interface LessonContent { id: string; body: string | null; videoUrl: string | null; transcript: TranscriptLine[]; documentUrl: string | null; resources: { title: string; url: string }[] }
export const LessonInput = z.object({
  title: text(160), summary: optionalText(1000), body: optionalText(50_000),
  videoId: VideoId.nullish().transform((v) => v ?? null), documentUrl: optionalUrl,
  durationSeconds: z.number().int().min(0).max(86_400).default(0),
  /** Su guía interactiva. Si no viene, queda la que había. */
  guide: z.string().regex(/^[a-z-]{1,40}$/, 'Esa guía no existe').nullish(),
  /** Lo que se dice en el video. Si no viene, queda la que había. */
  transcript: clean().max(100_000, 'La transcripción es demasiado larga').nullish().transform((raw, ctx) => {
    if (!raw) return raw === undefined ? undefined : null;
    const lines = transcriptLines(raw);
    if (!lines.length) ctx.addIssue('En la transcripción cada frase empieza por su tiempo, así: 0:22 Lo que se dice');
    return transcriptText(lines);
  }),
  resources: z.array(z.object({ title: text(120), url: HttpUrl })).max(20).default([]),
});
export const ReorderInput = z.object({ ids: z.array(z.uuid()).min(1).max(500) });

/** Una sesión en línea: fecha, cuánto dura y el enlace para entrar, si ya se tiene. */
export const LiveSessionInput = z.object({
  title: text(160), description: optionalText(2000), host: optionalText(120),
  startsAt: z.iso.datetime({ offset: true }).transform((v) => new Date(v)).refine((d) => d.getUTCFullYear() >= 2000 && d.getUTCFullYear() < 2100, 'Revisa el año'),
  minutes: z.number().int().min(5).max(600), joinUrl: optionalUrl,
});
/** `weeks`: la misma sesión, a la misma hora, tantas semanas seguidas. */
export const LiveSessionCreate = LiveSessionInput.extend({ weeks: z.number().int().min(1).max(26).default(1) });
export interface LiveSession { id: string; title: string; description: string | null; host: string | null; startsAt: string; minutes: number; joinUrl: string | null }

/** `following`: las que siguen en la misma serie toman los mismos datos, y se corren lo mismo si cambió la hora o el día. */
export const LiveSessionUpdate = LiveSessionInput.extend({ following: z.boolean().default(false) });
export const LiveSessionRemove = z.object({ following: z.stringbool().default(false) });
/** Lo que además ve el panel. `seriesId` une a las que se programaron juntas, una por semana. */
export interface AdminLiveSession extends LiveSession { seriesId: string | null }

/** Un pendiente, solo en el panel. Sin hora es de todo el día. Día y hora son los de Colombia, tal como se escriben. */
export const TaskInput = z.object({
  title: text(200), day: z.iso.date(), time: Time.nullish().transform((v) => v ?? null), done: z.boolean().default(false),
});
export interface Task { id: string; title: string; day: string; time: string | null; done: boolean }

// ---------- Referidos ----------
/** Un distribuidor presenta a alguien que quiere vender. Ninguno de los dos necesita cuenta. */
export const ReferralInput = z.object({
  referrerName: text(120), referrerPhone: Phone, name: text(120), phone: Phone,
  city: optionalText(80), note: optionalText(500),
  /** Ley 1581: los datos de otra persona solo se entregan con su permiso. */
  consent: z.literal(true, 'Confirma que esa persona está de acuerdo'),
}).refine((v) => v.phone !== v.referrerPhone, { path: ['phone'], message: 'Es el mismo número que el tuyo' });
export const ReferralStatus = z.enum(['NEW', 'CONTACTED', 'JOINED', 'DISCARDED']);
export const ReferralQuery = Paging.extend({ status: ReferralStatus.optional(), q: Search });
export const ReferralPatch = z.object({ status: ReferralStatus });
/** `already`: ese distribuidor ya había registrado a esa persona; el código es el mismo de antes. `message`: lo que se escribe al avisar por chat. */
export interface ReferralReceipt { code: string; already: boolean; message: string }

// ---------- Aspirantes ----------
const pickOne = (i: 0 | 1 | 2) => z.enum(JOIN_QUESTIONS[i].options, 'Elige una opción');
/** Después de la capacitación inicial: unas respuestas y sus datos, y ya hace parte de ATHENEA+. `visitor` es el número con el que su navegador la vio. */
export const ApplicantInput = z.object({
  answers: z.object({ ganancia: pickOne(0), pago: pickOne(1), credito: pickOne(2) }),
  name: text(120), phone: Phone, document: Document, visitor: z.uuid().optional(),
  /** Ley 1581: sin su autorización no se guarda nada. */
  consent: z.literal(true, 'Acepta el uso de tus datos para registrarte'),
});
/** Quien ya se registró y entra desde otro equipo: con su cédula se le abren las capacitaciones. */
export const MemberInput = z.object({ document: Document });
/** Lo que respondió, con la pregunta como estaba ese día. `right`: si acertó; las primeras preguntas no tenían respuesta correcta. */
export interface ApplicantAnswer { question: string; answer: string; right?: boolean }
export interface OrderReceipt { code: string; total: number; message: string }

// ---------- Pedidos ----------
export const OrderInput = z.object({
  idempotencyKey: z.uuid(),
  items: z.array(z.object({ variantId: z.uuid(), quantity: z.number().int().min(1).max(99) })).min(1).max(50)
    .refine((v) => new Set(v.map((i) => i.variantId)).size === v.length, 'Productos repetidos'),
});
/** Hoy, los últimos 7 días y los últimos 30, en días de Colombia. */
export const OrderPeriod = z.enum(['TODAY', 'WEEK', 'MONTH']);
export const OrderQuery = Paging.extend({ period: OrderPeriod.optional(), q: Search });
export const TopQuery = z.object({ period: OrderPeriod.optional() });
/** Cómo van las consultas: 30 días, 12 semanas o 12 meses. */
export const TrendBy = z.enum(['DAY', 'WEEK', 'MONTH']);
export const TrendQuery = z.object({ by: TrendBy.default('DAY') });
export interface Top { name: string; count: number }
export interface Trend {
  by: z.infer<typeof TrendBy>;
  /** `from`: el día en que empieza cada columna, "2026-12-27". La última está en curso. */
  points: { from: string; count: number }[];
  total: number;
  /** Lo mismo en el periodo anterior, cortado en el mismo punto. */
  previous: number;
  /** Por línea de negocio. Sin nombre: productos que ya no existen. */
  lines: (Omit<Top, 'name'> & { name: string | null })[];
  products: Top[];
}

// ---------- Contenido del sitio ----------
const Hours = z.object({ open: z.boolean(), from: Time, to: Time });
const ChannelName = text(40);
export const SiteSettings = {
  hero: z.object({ title: text(120), subtitle: optionalText(500), bannerUrl: optionalUrl, bannerMobileUrl: optionalUrl, logoUrl: optionalUrl }),
  contact: z.object({
    // Una red sin enlace (`null`) sale apagada, como "Muy pronto"
    instagram: optionalUrl, facebook: optionalUrl, tiktok: optionalUrl, youtube: optionalUrl, x: optionalUrl, linkedin: optionalUrl, reddit: optionalUrl, threads: optionalUrl, bluesky: optionalUrl,
    hours: z.object({ monday: Hours, tuesday: Hours, wednesday: Hours, thursday: Hours, friday: Hours, saturday: Hours, sunday: Hours }),
  }),
  /** Las líneas de contacto, en el orden en que se ofrecen. Varias a propósito: si una app nos bloquea una, la gente ya conoce las demás. Sin enlace todavía (`null`), sale como "Muy pronto". */
  channels: z.array(z.discriminatedUnion('app', [
    z.object({ app: z.literal('whatsapp'), name: ChannelName, phone: Phone }),
    z.object({ app: z.literal('telegram'), name: ChannelName, url: HttpUrl.regex(/^https:\/\/t\.me\/[\w+/]+$/, 'Debe ser un enlace https://t.me/…').nullable() }),
    z.object({ app: z.literal('discord'), name: ChannelName, url: HttpUrl.regex(/^https:\/\/(discord\.gg|discord\.com)\/[\w/-]+$/, 'Debe ser un enlace https://discord.gg/… o https://discord.com/…').nullable() }),
  ])).min(1).max(12),
  /** Lo que está por llegar y todavía no se vende. `null` cuando ya no haya nada que anunciar. */
  soon: z.object({ title: text(80), text: text(200), stores: z.array(z.object({ name: text(40), text: text(120) })).max(4) }).nullable(),
  faqs: z.array(z.object({ question: text(300), answer: text(3000) })).max(100),
  legal: z.object({ version: text(40), terms: text(60_000), privacy: text(60_000) }),
  /** Centro de gestiones: formularios y trámites, por enlace o por chat. `whatsapp` abre de una vez el chat de la línea principal. */
  tools: z.array(z.object({
    title: text(120), description: optionalText(2000),
    action: z.discriminatedUnion('type', [
      z.object({ type: z.literal('url'), url: HttpUrl }),
      z.object({ type: z.literal('whatsapp'), message: text(500) }),
    ]),
  })).max(50),
} as const;
export type SiteKey = keyof typeof SiteSettings;
export type SiteValue<K extends SiteKey> = z.output<(typeof SiteSettings)[K]>;
export type Channel = SiteValue<'channels'>[number];

// ---------- Archivos ----------
export const UploadInput = z.object({
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'application/pdf']),
  size: z.number().int().min(1).max(10 * 1024 * 1024),
});

// ---------- En vivo: quién más está en el panel ----------
/** Un punto dentro de una pieza de la pantalla, no de la pantalla: así coincide en monitores de distinto tamaño. Sin pieza (`at` vacío), `y` va en miles de píxeles. */
const Spot = z.object({ at: z.string().max(200), x: z.number().min(-1).max(2), y: z.number().min(-1).max(200) });
export type Spot = z.infer<typeof Spot>;
/** Lo que cuenta cada navegador. */
// ---- Qué cambió cada persona ----
export const HistoryQuery = z.object({ person: z.uuid().optional(), before: z.uuid().optional() });
export type HistoryAction = 'created' | 'edited' | 'deleted' | 'reviewed' | 'unreviewed' | 'ordered' | 'imported' | 'code' | 'approved' | 'undone';
export type HistoryKind = 'product' | 'products' | 'category' | 'course' | 'lesson' | 'live' | 'task' | 'referral' | 'applicant' | 'person' | 'import' | 'supply';
/** Un dato, antes y después, ya en palabras. `of`: la opción del producto. Vacío es que no había, o que ya no está. */
export interface HistoryChange { field: string; of?: string; from: string; to: string }
export interface HistoryItem { id: string; at: string; person: { id: string; name: string }; action: HistoryAction; kind: HistoryKind; subjectId: string | null; subject: string; changes: HistoryChange[] }

export const LiveInput = z.discriminatedUnion('t', [
  /** Dónde está, cómo se llama esa pantalla, en qué campo escribe y si dejó la pestaña atrás. */
  z.object({ t: z.literal('here'), path: z.string().max(200).startsWith('/panel'), title: z.string().max(120), field: z.string().max(200).nullable(), away: z.boolean() }),
  z.object({ t: z.literal('move'), spot: Spot.nullable(), touch: z.boolean().default(false) }),
]);
export type LiveInput = z.infer<typeof LiveInput>;
/** `conn` es una pestaña abierta; una persona puede tener varias. */
export interface LivePeer { conn: string; id: string; name: string; color: number; photo: string | null; path: string; title: string; field: string | null; away: boolean }
/** Lo que le llega. `changed`: alguien guardó algo en esa dirección de la API. */
export type LiveOutput =
  | { t: 'hello'; conn: string }
  | { t: 'people'; people: LivePeer[] }
  | { t: 'move'; conn: string; spot: Spot | null; touch: boolean }
  | { t: 'changed'; path: string; by: string; conn: string | null }
  /** Llegó algo a la conversación con el asistente. */
  | { t: 'said' }
  /** Cambió una conversación o pedido en soporte. */
  | { t: 'support'; threadId?: string };

// ---------- Asistente: el catálogo al día con Dropi ----------
export type SupplyKind = (typeof SUPPLY_KINDS)[number];
const Kind = z.enum(SUPPLY_KINDS);
/** Lo que importa de una opción en cada diferencia. Solo viene lo que cambia. */
export interface SupplySide { name?: string; price?: number | null; supplier?: string; warehouse?: string | null }
export interface SupplyChange { id: string; kind: SupplyKind; sku: string; name: string; supplier: string; productId: string | null; before: SupplySide; after: SupplySide; odd: boolean }
export interface SupplyGroup { kind: SupplyKind; count: number; odd: number; suppliers: { name: string; count: number }[] }
/** Lo último que se aplicó y todavía se puede deshacer. */
export interface SupplyBatch { id: string; by: string; at: string; count: number }
export interface SupplyOverview {
  /** `seenAt`: de cuándo es el dato más viejo que trae. */
  report: { id: string; at: string; seenAt: string | null; rows: number; stocked: boolean } | null;
  pending: number; groups: SupplyGroup[];
  /** Proveedores que se quedarían sin nada en el catálogo, y cuánto tienen hoy. */
  empty: { name: string; count: number }[];
  last: SupplyBatch | null;
  /** Con quién se habla al escribir: con la inteligencia artificial, con el bot de Dropi, o todavía con nadie. */
  talks: 'ai' | 'bot' | null;
  /** El bot está conectado: se le pueden pedir hojas. */
  bot: boolean;
}
export const SupplyQuery = z.object({ kind: Kind.optional(), supplier: Search, q: Search, odd: z.stringbool().optional(), /** Solo lo que salió en esa hoja. */ doc: z.uuid().optional(), page: intParam(1, 10_000), pageSize: intParam(20, 100) });
/** Lo que se decide: un grupo entero, o solo esas. `report`: la lista que se estaba mirando; si llegó otra, no se aplica a ciegas. Lo de una hoja (`doc`) ya dice cuáles son. */
export const SupplyDecision = z.object({
  report: z.uuid().optional(), doc: z.uuid().optional(), approve: z.boolean(), kind: Kind.optional(), supplier: Search, ids: z.array(z.uuid()).min(1).max(500).optional(),
  /** Las que se salen de lo normal, que se deciden aparte. Con `ids`, esas sean como sean. */
  odd: z.boolean().default(false),
}).refine((d) => d.report || d.doc, { path: ['report'], message: 'Falta qué lista se estaba mirando' });
export const SupplyUndo = z.object({ batch: z.uuid() });
export interface SupplyDone { count: number; left: number; batch: string | null }
const PanelId = z.string().regex(/^panel-[0-9a-f-]{36}$/).transform((v) => v.slice(6)).pipe(z.uuid());
/** Lo que le contestaron al bot. `de`: quién, si fue desde el panel. */
export const BotAnswer = z.object({ report: z.uuid(), approve: z.boolean(), by: text(80), de: PanelId.optional() });
/** Lo que el bot le contesta a una persona del panel, con la forma de un mensaje de WhatsApp. `a: null`: un aviso de la cuenta, para todas. `sigue`: falta algo por llegar. */
export const BotMessage = z.object({
  id: z.uuid(), a: PanelId.nullable(), tipo: z.string().max(20), payload: z.unknown(), sigue: z.boolean().default(false),
  doc: z.object({ fmt: z.string().max(20).transform(storable), total: z.number().int().min(0).nullish(), titulo: z.string().max(200).transform(storable).default(''), entero: z.boolean().default(false) }).nullish(),
});
/** `fresh`: cuántas no se habían contado antes. `message`: el texto para WhatsApp; `null` si no hay nada por decidir. `asks`: se contesta con sí o no; si no, hay que verlo en el panel. */
export interface BotNotice { report: string; pending: number; fresh: number; message: string | null; asks: boolean }
/** Lo que se le escribe, o el botón que se tocó. */
export const ChatInput = z.object({ text: text(2_000), option: z.string().min(1).max(256).optional() });
export interface ChatCard { kind: SupplyKind; supplier?: string }
/** Una hoja que armó el bot. `state`: se puede comparar, es de otro formato, ya está vieja, o no se alcanzó a traer. */
export interface ChatFile {
  name: string; title: string; size: number; rows: number | null; state: 'ready' | 'plain' | 'old' | 'lost';
  /** Lo que dio al compararla. `same`: las que están igual; `kept`: las que ya se decidió dejar como están; `out`: no se proponen, por agotadas o repetidas. `groups` es lo que falta por decidir ahora. */
  compared: { at: string; seenAt: string | null; rows: number; same: number; kept: number; out: number; found: number; groups: { kind: SupplyKind; count: number; odd: number }[] } | null;
}
export interface ChatMessage {
  id: string; at: string; who: 'me' | 'bot' | 'ai'; text: string;
  /** Botones y listas: se contestan tocándolos. */
  options?: { id: string; title: string; detail?: string }[];
  link?: { url: string; title: string }; cards?: ChatCard[]; file?: ChatFile;
  /** Es el resultado de comparar la página con Dropi. */
  news?: boolean;
  /** Falta algo por llegar después de este. */
  working?: boolean;
}
/** Cada renglón de lo que va contestando. `card`: le muestra esos cambios, con sus botones. */
export type ChatPiece = { t: 'text'; text: string } | { t: 'doing'; text: string } | ({ t: 'card' } & ChatCard) | { t: 'end' } | { t: 'error'; text: string };

// ---------- Soporte integrado ----------
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type LicenseStatus = (typeof LICENSE_STATUSES)[number];
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];
export type SupportSender = (typeof SUPPORT_SENDERS)[number];
export interface SupportAttachment {
  id: string;
  kind: 'image' | 'audio';
  name: string;
  mime: string;
  size: number;
  url: string;
}
export interface SupportMessageMeta {
  orderCode?: string;
  status?: OrderStatus;
  statusNote?: string | null;
  quickReplies?: string[];
  link?: { href: string; label: string };
  attachments?: SupportAttachment[];
}
export interface SupportMessage {
  id: string;
  sender: SupportSender;
  authorName: string | null;
  text: string;
  meta: SupportMessageMeta;
  at: string;
}
export interface SupportOrderItem {
  id: string;
  productName: string;
  variantLabel: string;
  unitPrice: number | null;
  quantity: number;
  productSlug?: string | null;
  imageUrl?: string | null;
  categoryName?: string | null;
  optionName?: string | null;
  description?: string | null;
}
export interface SupportOrder {
  id: string;
  code: string;
  total: number;
  status: OrderStatus;
  statusNote: string | null;
  createdAt: string;
  updatedAt: string;
  items: SupportOrderItem[];
}
/** `status` ya cuenta la fecha: una activa que se pasó sale vencida. Los días van como «2027-02-01». */
export interface SupportLicense {
  id: string;
  name: string;
  plan: string;
  status: LicenseStatus;
  startsOn: string;
  expiresOn: string | null;
  orderCode: string | null;
}
export interface SupportMe {
  registered: boolean;
  firstName: string | null;
  documentMask: string;
  status: SupportStatus;
  version: number;
  broadcastUrl?: string | null;
  messages: SupportMessage[];
  orders: SupportOrder[];
  /** Solo las que están activas. */
  licenses: SupportLicense[];
}
export interface SupportSync {
  changed: boolean;
  version: number;
  status?: SupportStatus;
  messages?: SupportMessage[];
  orders?: SupportOrder[];
  licenses?: SupportLicense[];
}
/** La cédula sola no abre nada: va con el número con el que esa persona se registró. `helpWithoutRegistration` abre una conversación nueva, sin pedidos ni historia. */
export const SupportSessionInput = z.object({
  document: Document,
  phone: Phone,
  helpWithoutRegistration: z.boolean().default(false),
});
export const SupportMessageInput = z.object({
  text: text(2_000),
});
export const SupportClaimOrderInput = z.object({
  idempotencyKey: z.uuid(),
});
export const SupportSyncQuery = z.object({
  after: z.uuid().optional(),
  v: z.coerce.number().int().min(0).optional(),
});
export const SupportBucket = z.enum(['pending', 'active', 'resolved', 'all']);
export const AdminSupportQuery = Paging.extend({
  bucket: SupportBucket.default('pending'),
  q: Search,
});
export const AdminSupportMessagesQuery = z.object({
  before: z.uuid().optional(),
});
export const AdminSupportReplyInput = z.object({
  text: text(2_000),
});
export const AdminSupportStatusInput = z.object({
  status: z.enum(SUPPORT_STATUSES),
});
export const AdminOrderStatusInput = z.object({
  status: z.enum(ORDER_STATUSES),
  note: optionalText(500),
});
/** Sin `expiresOn`, no vence. */
export const AdminLicenseInput = z.object({ name: text(200), plan: clean().max(120).default(''), expiresOn: z.iso.date().nullable() });
export const AdminLicenseChange = z.object({ status: z.enum(LICENSE_STATUSES), expiresOn: z.iso.date().nullable() });
export const AdminOrderLinkInput = z.object({
  code: clean().min(4).max(20).transform((v) => v.toUpperCase()),
});
export interface SupportThreadRow {
  id: string;
  document: string;
  registered: boolean;
  displayName: string;
  status: SupportStatus;
  unreadAdmin: number;
  lastMessage: string;
  lastSender: string;
  lastMessageAt: string;
  orderCount: number;
}
export interface SupportThreadDetail {
  thread: {
    id: string;
    document: string;
    phone: string | null;
    registered: boolean;
    displayName: string;
    status: SupportStatus;
    version: number;
    lastMessageAt: string;
    createdAt: string;
  };
  applicant: {
    name: string;
    phone: string;
    trained: boolean;
    status: string;
    createdAt: string;
  } | null;
  orders: (Omit<SupportOrder, 'items'> & { items: (SupportOrderItem & { source: string | null })[] })[];
  licenses: SupportLicense[];
  messages: SupportMessage[];
  hasMore: boolean;
}
