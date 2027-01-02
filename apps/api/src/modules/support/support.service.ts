import { randomBytes } from 'node:crypto';
import { ForbiddenException, BadRequestException, HttpException, ConflictException, Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type {
  AdminLicenseChange,
  AdminLicenseInput,
  AdminOrderLinkInput,
  AdminOrderStatusInput,
  AdminSupportMessagesQuery,
  AdminSupportQuery,
  AdminSupportReplyInput,
  AdminSupportStatusInput,
  OrderStatus,
  SupportAttachment,
  SupportLicense,
  SupportMe,
  SupportMessage,
  SupportMessageMeta,
  SupportOrder,
  SupportSender,
  SupportSessionInput,
  SupportStatus,
  SupportSync,
  SupportThreadDetail,
  SupportThreadRow,
} from '@athenea/contracts';
import type { Redis } from 'ioredis';
import type { z } from 'zod';
import { Prisma } from '../../generated/prisma/client.js';
import { REDIS } from '../../platform/cache.service.js';
import { CONFIG, type ConfigValues } from '../../platform/config.js';
import { LiveBus } from '../../platform/live-bus.js';
import { PrismaService, type Tx } from '../../platform/prisma.service.js';
import { formatCop, sha256 } from '../../platform/text.js';
import { AuthService, SESSION_COOKIE } from '../identity/index.js';
import { readSupportAttachmentFile, saveSupportAttachment, SUPPORT_FILE_RE } from './attachments.js';
import { cancelLicenses, colombiaDay, grantLicenses, licenseDates, licenseNotice, toLicense } from './licenses.js';
import { buildAutoReply, detectLicenseDelivery, ORDER_STATUS_LABELS } from './auto-reply.js';

export const SUPPORT_COOKIE = 'athenea_support';
export const SUPPORT_SESSION_DAYS = 30;
const INITIAL_MESSAGES = 60, ADMIN_MESSAGES = 80, MOST_ORDERS = 30, ADMIN_ORDERS = 50, MOST_LICENSES = 200, VERSION_TTL_S = 3600, SESSION_TTL_S = 300, TRIES = 6, TRIES_TTL_S = 900;
const versionKey = (threadId: string) => `support:v:${threadId}`;
const sessionKey = (tokenHash: string) => `support:s:${tokenHash}`;
const maskDoc = (doc: string) => (doc.length <= 4 ? doc : `${'•'.repeat(doc.length - 4)}${doc.slice(-4)}`);
const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] || 'hola';
const previewOf = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, 140);
const labelOf = (a?: SupportAttachment) => (a ? (a.kind === 'audio' ? 'Nota de voz' : 'Foto') : '');
const daysFromNow = (n: number) => new Date(Date.now() + n * 86_400_000);

type RawMessage = { id: string; sender: string; authorName: string | null; text: string; meta: unknown; createdAt: Date };
const toMessage = (m: RawMessage): SupportMessage => ({
  id: m.id,
  sender: m.sender as SupportSender,
  authorName: m.authorName,
  text: m.text,
  meta: (m.meta && typeof m.meta === 'object' ? m.meta : {}) as SupportMessageMeta,
  at: m.createdAt.toISOString(),
});

const shortDescription = (raw: string | null | undefined) => {
  const clean = raw?.replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  return clean.length > 140 ? `${clean.slice(0, 139).trimEnd()}…` : clean;
};

const ORDER_ITEMS_INCLUDE = {
  items: {
    orderBy: { id: 'asc' as const },
    include: {
      variant: {
        select: {
          product: {
            select: {
              slug: true,
              imageUrls: true,
              optionName: true,
              description: true,
              category: { select: { name: true, imageUrl: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.OrderInclude;

type RawOrderItem = {
  id: string;
  productName: string;
  variantLabel: string;
  unitPrice: number | null;
  quantity: number;
  source?: string | null;
  variant?: {
    product: {
      slug: string;
      imageUrls: string[];
      optionName: string | null;
      description: string | null;
      category: { name: string; imageUrl: string | null };
    };
  } | null;
};
type RawOrder = {
  id: string; code: string; total: bigint; status: string; statusNote: string | null; createdAt: Date; updatedAt: Date;
  items: RawOrderItem[];
};
const toOrder = (o: RawOrder): SupportOrder => ({
  id: o.id,
  code: o.code,
  total: Number(o.total),
  status: o.status as OrderStatus,
  statusNote: o.statusNote,
  createdAt: o.createdAt.toISOString(),
  updatedAt: o.updatedAt.toISOString(),
  items: o.items.map(({ id, productName, variantLabel, unitPrice, quantity, variant }) => ({
    id,
    productName,
    variantLabel,
    unitPrice,
    quantity,
    productSlug: variant?.product.slug ?? null,
    imageUrl: variant?.product.imageUrls[0] ?? variant?.product.category.imageUrl ?? null,
    categoryName: variant?.product.category.name ?? null,
    optionName: variant?.product.optionName ?? null,
    description: shortDescription(variant?.product.description),
  })),
});

const orderSummaryText = (o: { code: string; total: bigint; items: { productName: string; variantLabel: string; unitPrice: number | null; quantity: number }[] }) => {
  const first = o.items[0];
  if (!first) return `Pedido ${o.code}`;
  const variant = first.variantLabel === 'Único' ? '' : ` (${first.variantLabel})`;
  const extra = o.items.length > 1 ? ` +${o.items.length - 1} más` : '';
  const total = Number(o.total);
  return `${first.quantity} × ${first.productName}${variant}${extra}${total > 0 ? ` · ${formatCop(total)}` : ''}`;
};

/** Por responder: lo último lo escribió la persona, aunque ya la hubieran atendido antes. */
const PENDING = Prisma.sql`(status <> 'RESOLVED' AND last_sender = 'USER')`;

type SessionCtx = { tokenHash: string; threadId: string; document: string; registered: boolean };
type Bucket = z.output<typeof AdminSupportQuery>['bucket'];
type BucketCounts = Record<Bucket, number>;

@Injectable()
export class SupportService {
  constructor(
    private readonly db: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly live: LiveBus,
    @Inject(CONFIG) private readonly config: ConfigValues,
    private readonly auth: AuthService,
  ) {}

  /**
   * Entra quien escribe la cédula y el número con los que se registró. Si algo no coincide se contesta lo mismo que si no existiera.
   * `previous`: lo que ya tenía abierto este navegador. Si preguntó sin registro y luego entra con esa cédula, sus mensajes pasan a su conversación.
   */
  async openSession({ document, phone, helpWithoutRegistration }: z.output<typeof SupportSessionInput>, previous?: string): Promise<{ token?: string; session: SupportMe | { registered: false; message: string; joinUrl: string } }> {
    const name = helpWithoutRegistration ? null : await this.verify(document, phone);
    if (!name && !helpWithoutRegistration) {
      return { session: { registered: false, message: 'No encontramos un registro con esa cédula y ese número. Escribe el WhatsApp que usaste la primera vez que te registraste.', joinUrl: '/unirme' } };
    }

    const registered = name !== null, token = randomBytes(32).toString('base64url'), tokenHash = sha256(token);
    const before = registered ? await this.resolveSession(previous) : null;
    const guest = before && !before.registered && before.document === document ? before : null;

    const thread = await this.db.$transaction(async (tx) => {
      const data = { displayName: name ?? 'Sin registro', phone };
      const current = await tx.supportThread.upsert({
        where: { document_registered: { document, registered } },
        create: { ...data, document, registered },
        update: data,
      });
      await tx.supportSession.create({ data: { tokenHash, threadId: current.id, document, registered, expiresAt: daysFromNow(SUPPORT_SESSION_DAYS) } });
      if (!guest) return current;
      await tx.supportMessage.updateMany({ where: { threadId: guest.threadId, sessionRef: guest.tokenHash }, data: { threadId: current.id, sessionRef: null } });
      const [last, from] = await Promise.all([
        tx.supportMessage.findFirst({ where: { threadId: current.id, sender: { not: 'BOT' } }, orderBy: { id: 'desc' } }),
        tx.supportThread.findUniqueOrThrow({ where: { id: guest.threadId }, select: { status: true, unreadAdmin: true } }),
      ]);
      await tx.supportSession.deleteMany({ where: { tokenHash: guest.tokenHash } });
      // Si allí no queda nada de nadie, esa conversación vacía sobra en el panel
      await tx.supportThread.deleteMany({ where: { id: guest.threadId, messages: { none: {} } } });
      if (!last) return current;
      return tx.supportThread.update({
        where: { id: current.id },
        data: {
          status: from.status, version: { increment: 1 }, unreadAdmin: { increment: from.unreadAdmin },
          lastMessage: previewOf(last.text) || '[Adjunto]', lastSender: last.sender, lastMessageAt: last.createdAt,
        },
      });
    });

    if (guest) {
      void this.redis.del(sessionKey(guest.tokenHash)).catch(() => undefined);
      await this.notify(thread.id, thread.version);
    }
    return { token, session: await this.buildMe({ tokenHash, threadId: thread.id, document, registered }) };
  }

  /** El nombre, si los dos datos son de la misma persona. Registrar otro número con una cédula que ya estaba no abre la conversación que había. */
  private async verify(document: string, phone: string): Promise<string | null> {
    const key = `support:try:${document}`;
    const tries = await this.redis.multi().incr(key).expire(key, TRIES_TTL_S, 'NX').exec().then((r) => Number(r?.[0]?.[1] ?? 0)).catch(() => 0);
    if (tries > TRIES) throw new HttpException('Demasiados intentos con esa cédula. Espera 15 minutos y vuelve a probar.', 429);
    const [thread, first, applicant] = await Promise.all([
      this.db.supportThread.findUnique({ where: { document_registered: { document, registered: true } }, select: { phone: true } }),
      this.db.applicant.findFirst({ where: { document }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { phone: true } }),
      this.db.applicant.findFirst({ where: { document, phone }, select: { name: true } }),
    ]);
    if (!applicant || (thread?.phone ?? first?.phone) !== phone) return null;
    void this.redis.del(key).catch(() => undefined);
    return applicant.name;
  }

  async me(token: string | undefined): Promise<SupportMe | null> {
    const session = await this.resolveSession(token);
    if (!session) return null;
    try {
      return await this.buildMe(session);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        void this.redis.del(sessionKey(session.tokenHash)).catch(() => undefined);
        return null;
      }
      throw error;
    }
  }

  /**
   * Polling adaptativo ligero: revisa primero la versión en Redis (evita tocar Postgres cuando no hay novedades).
   * Si Redis no responde, lee directo de Postgres.
   */
  async sync(token: string | undefined, after?: string, clientVersion?: number): Promise<SupportSync> {
    const session = await this.requireSession(token);
    if (clientVersion !== undefined) {
      const cached = await this.redis.get(versionKey(session.threadId)).catch(() => null);
      if (cached !== null && Number(cached) === clientVersion) return { changed: false, version: clientVersion };
    }

    const thread = await this.db.supportThread.findUnique({
      where: { id: session.threadId },
      select: { status: true, version: true, unreadUser: true },
    });
    if (!thread) throw new UnauthorizedException('Sesión no válida');
    void this.redis.set(versionKey(session.threadId), String(thread.version), 'EX', VERSION_TTL_S).catch(() => undefined);

    if (clientVersion !== undefined && thread.version === clientVersion) {
      return { changed: false, version: thread.version };
    }

    const messageWhere: Prisma.SupportMessageWhereInput = {
      threadId: session.threadId,
      ...(session.registered ? { sessionRef: null } : { sessionRef: session.tokenHash }),
      ...(after ? { id: { gt: after } } : {}),
    };

    const [messages, orders, licenses] = await Promise.all([
      this.db.supportMessage.findMany({ where: messageWhere, orderBy: { id: after ? 'asc' : 'desc' }, take: INITIAL_MESSAGES }).then((list) => (after ? list : list.toReversed())),
      session.registered ? this.ordersFor(session.document, MOST_ORDERS) : Promise.resolve([]),
      session.registered ? this.activeLicenses(session.document) : Promise.resolve([]),
    ]);

    if (thread.unreadUser > 0) {
      await this.db.supportThread.updateMany({ where: { id: session.threadId, unreadUser: { gt: 0 } }, data: { unreadUser: 0 } });
    }

    return {
      changed: true,
      version: thread.version,
      status: thread.status as SupportStatus,
      messages: messages.map(toMessage),
      orders,
      licenses,
    };
  }

  async unread(token: string | undefined): Promise<{ unread: number }> {
    const session = await this.resolveSession(token);
    const thread = session && await this.db.supportThread.findUnique({ where: { id: session.threadId }, select: { unreadUser: true } });
    return { unread: thread?.unreadUser ?? 0 };
  }

  async sendUserMessage(token: string | undefined, text: string): Promise<SupportSync> {
    return this.hear(await this.requireSession(token), text);
  }

  async sendUserUpload(token: string | undefined, file: { filename: string; mimetype: string; body: Buffer }, caption: string): Promise<SupportSync> {
    const session = await this.requireSession(token);
    return this.hear(session, caption.trim(), await saveSupportAttachment(this.config.MEDIA_DIR, session.threadId, file));
  }

  /** Lo que escribe o adjunta la persona, y el horario si nadie la está atendiendo. */
  private async hear(session: SessionCtx, text: string, attachment?: SupportAttachment): Promise<SupportSync> {
    const scope = session.registered ? null : session.tokenHash;
    const { saved, created } = await this.db.$transaction(async (tx) => {
      const last = (sender: SupportSender) => tx.supportMessage.findFirst({ where: { threadId: session.threadId, sender, sessionRef: scope }, orderBy: { id: 'desc' }, select: { createdAt: true } });
      const [thread, advisor, bot] = await Promise.all([tx.supportThread.findUnique({ where: { id: session.threadId }, select: { status: true } }), last('ADMIN'), last('BOT')]);
      if (!thread) throw new UnauthorizedException('Sesión no válida');
      const reply = buildAutoReply({ advisorAt: advisor?.createdAt ?? null, recentBotReplyAt: bot?.createdAt ?? null });
      const created: RawMessage[] = await tx.supportMessage.createManyAndReturn({
        data: [
          { threadId: session.threadId, sender: 'USER', sessionRef: scope, text, meta: (attachment ? { attachments: [attachment] } : {}) as unknown as Prisma.InputJsonValue },
          ...(reply ? [{ threadId: session.threadId, sender: 'BOT', sessionRef: scope, text: reply }] : []),
        ],
        select: { id: true, sender: true, authorName: true, text: true, meta: true, createdAt: true },
      });
      const saved = await tx.supportThread.update({
        where: { id: session.threadId },
        data: {
          status: thread.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'WAITING',
          version: { increment: 1 },
          lastMessage: previewOf(text) || labelOf(attachment),
          lastSender: 'USER',
          lastMessageAt: created.at(-1)!.createdAt,
          unreadUser: 0,
          unreadAdmin: { increment: 1 },
        },
        select: { status: true, version: true },
      });
      return { saved, created };
    });
    await this.notify(session.threadId, saved.version);
    return { changed: true, version: saved.version, status: saved.status as SupportStatus, messages: created.map(toMessage) };
  }

  /**
   * Vincula un pedido recién creado (probando autoría con su `idempotencyKey`) al documento de la sesión
   * y deja la tarjeta de seguimiento en el chat.
   */
  async claimOrder(token: string | undefined, idempotencyKey: string): Promise<SupportSync> {
    const session = await this.requireSession(token);
    if (!session.registered) throw new BadRequestException('Regístrate en capacitación para vincular pedidos a tu documento');

    const order = await this.db.order.findUnique({
      where: { idempotencyKey },
      include: { items: { orderBy: { id: 'asc' } } },
    });
    if (!order) throw new NotFoundException('No encontramos ese pedido');
    if (order.document && order.document !== session.document) {
      throw new ConflictException('Ese pedido ya pertenece a otro documento');
    }

    const { saved, created } = await this.db.$transaction(async (tx) => {
      const alreadyLinked = order.document === session.document;
      if (!alreadyLinked) {
        await tx.order.update({ where: { id: order.id }, data: { document: session.document, updatedAt: new Date() } });
      }
      if (alreadyLinked) {
        const current = await tx.supportThread.findUniqueOrThrow({ where: { id: session.threadId }, select: { status: true, version: true } });
        return { saved: current, created: [] as RawMessage[] };
      }

      const summaryText = orderSummaryText(order);
      const userMsg = await tx.supportMessage.create({
        data: {
          threadId: session.threadId,
          sender: 'USER',
          text: summaryText,
          meta: { orderCode: order.code, status: order.status } as unknown as Prisma.InputJsonValue,
        },
        select: { id: true, sender: true, authorName: true, text: true, meta: true, createdAt: true },
      });
      const current = await tx.supportThread.update({
        where: { id: session.threadId },
        data: {
          status: 'WAITING',
          version: { increment: 1 },
          unreadAdmin: { increment: 1 },
          unreadUser: 0,
          lastMessage: previewOf(summaryText),
          lastSender: 'USER',
          lastMessageAt: userMsg.createdAt,
        },
        select: { status: true, version: true },
      });
      return { saved: current, created: [userMsg] };
    });

    if (created.length) await this.notify(session.threadId, saved.version);
    const orders = await this.ordersFor(session.document, MOST_ORDERS);
    return { changed: true, version: saved.version, status: saved.status as SupportStatus, messages: created.map(toMessage), orders };
  }

  async logout(token: string | undefined) {
    if (!token) return;
    const tokenHash = sha256(token);
    await Promise.all([
      this.db.supportSession.deleteMany({ where: { tokenHash } }),
      this.redis.del(sessionKey(tokenHash)).catch(() => undefined),
    ]);
  }

  // ---------- Panel Admin ----------

  async listThreads({ bucket, q, page, pageSize }: z.output<typeof AdminSupportQuery>): Promise<{ items: SupportThreadRow[]; total: number; page: number; pageSize: number; counts: BucketCounts }> {
    const skip = (page - 1) * pageSize;
    const statusFilter = (b: Bucket) => (b === 'pending' ? PENDING : b === 'active' ? Prisma.sql`status <> 'RESOLVED' AND NOT ${PENDING}` : b === 'resolved' ? Prisma.sql`status = 'RESOLVED'` : Prisma.sql`TRUE`);
    const like = q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : null;

    // Quien entró y todavía no ha escrito no espera nada de nadie
    const baseWhere = like
      ? Prisma.sql`last_sender <> '' AND id IN (
          SELECT id FROM support_threads WHERE document ILIKE ${like} OR display_name ILIKE ${like}
          UNION
          SELECT t.id FROM support_threads t JOIN orders o ON o.document = t.document AND t.registered WHERE o.code ILIKE ${like}
        )`
      : Prisma.sql`last_sender <> ''`;

    const [rows, [countRow]] = await Promise.all([
      this.db.$queryRaw<(Omit<SupportThreadRow, 'lastMessageAt' | 'orderCount'> & { lastMessageAt: Date; orderCount: number })[]>`
        SELECT t.id, t.document, t.registered, t.display_name AS "displayName", t.status,
               t.unread_admin AS "unreadAdmin", t.last_message AS "lastMessage",
               t.last_sender AS "lastSender", t.last_message_at AS "lastMessageAt",
               (SELECT count(*)::int FROM orders o WHERE t.registered AND o.document = t.document) AS "orderCount"
        FROM support_threads t
        WHERE ${baseWhere} AND ${statusFilter(bucket)}
        ORDER BY (t.unread_admin > 0) DESC, t.last_message_at DESC, t.id DESC
        LIMIT ${pageSize} OFFSET ${skip}`,
      this.db.$queryRaw<BucketCounts[]>`
        SELECT
          (count(*) FILTER (WHERE ${statusFilter('pending')}))::int AS pending,
          (count(*) FILTER (WHERE ${statusFilter('active')}))::int AS active,
          (count(*) FILTER (WHERE status = 'RESOLVED'))::int AS resolved,
          count(*)::int AS all
        FROM support_threads WHERE ${baseWhere}`,
    ]);

    const counts = countRow ?? { pending: 0, active: 0, resolved: 0, all: 0 };
    return {
      items: rows.map((r) => ({ ...r, lastMessageAt: r.lastMessageAt.toISOString() })),
      total: counts[bucket],
      page,
      pageSize,
      counts,
    };
  }

  async getThread(id: string, { before }: z.output<typeof AdminSupportMessagesQuery>): Promise<SupportThreadDetail> {
    const thread = await this.db.supportThread.findUnique({ where: { id } });
    if (!thread) throw new NotFoundException('Conversación no encontrada');

    if (thread.unreadAdmin > 0) {
      await this.db.supportThread.updateMany({ where: { id, unreadAdmin: { gt: 0 } }, data: { unreadAdmin: 0 } });
      this.live.emit({ t: 'support', threadId: id });
    }

    const [applicant, orders, licenses, messagesRaw] = await Promise.all([
      // De quien no está verificado no se muestran datos ni pedidos de esa cédula: podría ser otra persona
      thread.registered ? this.db.applicant.findFirst({
        where: { document: thread.document, phone: thread.phone ?? undefined },
        orderBy: { createdAt: 'desc' },
        select: { name: true, phone: true, trained: true, status: true, createdAt: true },
      }) : null,
      thread.registered ? this.db.order.findMany({
        where: { document: thread.document },
        include: ORDER_ITEMS_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: ADMIN_ORDERS,
      }) : [],
      thread.registered ? this.licensesOf(thread.document) : [],
      this.db.supportMessage.findMany({
        where: { threadId: id, ...(before ? { id: { lt: before } } : {}) },
        orderBy: { id: 'desc' },
        take: ADMIN_MESSAGES + 1,
      }),
    ]);

    const hasMore = messagesRaw.length > ADMIN_MESSAGES;
    const messages = messagesRaw.slice(0, ADMIN_MESSAGES).toReversed().map(toMessage);

    return {
      thread: {
        id: thread.id,
        document: thread.document,
        phone: thread.phone,
        registered: thread.registered,
        displayName: thread.displayName,
        status: thread.status as SupportStatus,
        version: thread.version,
        lastMessageAt: thread.lastMessageAt.toISOString(),
        createdAt: thread.createdAt.toISOString(),
      },
      applicant: applicant ? { ...applicant, createdAt: applicant.createdAt.toISOString() } : null,
      orders: orders.map((o) => {
        const mapped = toOrder(o);
        return {
          ...mapped,
          items: mapped.items.map((item, idx) => ({ ...item, source: o.items[idx]?.source ?? null })),
        };
      }),
      licenses,
      messages,
      hasMore,
    };
  }

  async adminUpload(id: string, file: { filename: string; mimetype: string; body: Buffer }, caption: string, actor: { id: string; name: string }) {
    if (!(await this.db.supportThread.count({ where: { id } }))) throw new NotFoundException('Conversación no encontrada');
    return this.adminReply(id, { text: caption.trim() }, actor, await saveSupportAttachment(this.config.MEDIA_DIR, id, file));
  }

  async adminReply(id: string, { text }: z.output<typeof AdminSupportReplyInput>, actor: { id: string; name: string }, attachment?: SupportAttachment) {
    const author = { threadId: id, authorId: actor.id, authorName: actor.name };
    const result = await this.db.$transaction(async (tx) => {
      const thread = await tx.supportThread.findUnique({ where: { id }, select: { document: true, registered: true } });
      if (!thread) throw new NotFoundException('Conversación no encontrada');

      // Si el usuario no está registrado, la respuesta se dirige solo a su última sesión activa
      const lastUser = thread.registered ? null : await tx.supportMessage.findFirst({
        where: { threadId: id, sender: 'USER', sessionRef: { not: null } },
        orderBy: { id: 'desc' },
        select: { sessionRef: true },
      });
      const msg = await tx.supportMessage.create({
        data: { ...author, sender: 'ADMIN', sessionRef: lastUser?.sessionRef ?? null, text, meta: (attachment ? { attachments: [attachment] } : {}) as unknown as Prisma.InputJsonValue },
      });

      let lastAt = msg.createdAt;
      // Si el admin entrega una licencia en el chat y hay un único pedido abierto, lo activa sin copiar claves fuera del chat.
      if (thread.registered && detectLicenseDelivery(text)) {
        const open = await tx.order.findMany({ where: { document: thread.document, status: { in: ['PENDING', 'CONFIRMED', 'IN_PROGRESS'] } }, select: { id: true, code: true }, take: 2 });
        if (open.length === 1) {
          const { id: orderId, code } = open[0]!;
          await tx.order.update({ where: { id: orderId }, data: { status: 'COMPLETED', statusNote: 'Entregado en el chat', updatedAt: new Date() } });
          await grantLicenses(tx, { id: orderId, code, document: thread.document });
          const sys = await tx.supportMessage.create({
            data: { ...author, sender: 'SYSTEM', text: `Actualización del pedido ${code}: Entregado`, meta: { orderCode: code, status: 'COMPLETED', statusNote: null } },
          });
          lastAt = sys.createdAt;
        }
      }

      const saved = await tx.supportThread.update({
        where: { id },
        data: { status: 'IN_PROGRESS', unreadAdmin: 0, unreadUser: { increment: 1 }, version: { increment: 1 }, lastMessage: previewOf(text) || labelOf(attachment), lastSender: 'ADMIN', lastMessageAt: lastAt },
        select: { version: true, status: true },
      });
      return { msg, saved };
    });

    await this.notify(id, result.saved.version);
    return { message: toMessage(result.msg), status: result.saved.status };
  }

  async readAttachment(fileName: string, cookies: Record<string, string | undefined>): Promise<{ body: Buffer; mime: string }> {
    const match = SUPPORT_FILE_RE.exec(fileName);
    if (!match) throw new NotFoundException('Archivo no encontrado');
    const attachmentId = match[2];

    const adminToken = cookies[SESSION_COOKIE];
    const admin = adminToken ? await this.auth.resolve(adminToken) : undefined;
    if (!admin) {
      const session = await this.resolveSession(cookies[SUPPORT_COOKIE]);
      if (!session) throw new UnauthorizedException('Inicia sesión para ver este adjunto');
      const owns = await this.db.$queryRaw<unknown[]>`
        SELECT 1 FROM support_messages
        WHERE thread_id = ${session.threadId}::uuid AND session_ref IS NOT DISTINCT FROM ${session.registered ? null : session.tokenHash}
          AND meta->'attachments' @> ${JSON.stringify([{ id: attachmentId }])}::jsonb
        LIMIT 1`;
      if (!owns.length) throw new ForbiddenException('Sin acceso a este archivo');
    }

    const file = await readSupportAttachmentFile(this.config.MEDIA_DIR, fileName);
    if (!file) throw new NotFoundException('Archivo no encontrado');
    return file;
  }

  async setThreadStatus(id: string, { status }: z.output<typeof AdminSupportStatusInput>) {
    const saved = await this.db.supportThread.update({
      where: { id },
      data: { status, version: { increment: 1 }, ...(status === 'RESOLVED' ? { unreadAdmin: 0 } : {}) },
      select: { id: true, status: true, version: true },
    }).catch((error: { code?: string }) => {
      if (error.code === 'P2025') throw new NotFoundException('Conversación no encontrada');
      throw error;
    });
    await this.notify(saved.id, saved.version);
    return { id: saved.id, status: saved.status };
  }

  /** Actualiza el estado de un pedido y notifica en tiempo real al usuario en su chat de soporte. */
  async updateOrderStatus(orderId: string, { status, note }: z.output<typeof AdminOrderStatusInput>, actor: { id: string; name: string }) {
    const out = await this.db.$transaction(async (tx) => {
      const existing = await tx.order.findUnique({ where: { id: orderId }, select: { id: true, code: true, document: true, status: true } });
      if (!existing) throw new NotFoundException('Pedido no encontrado');

      const order = await tx.order.update({
        where: { id: orderId },
        data: { status, statusNote: note, updatedAt: new Date() },
        include: { items: { omit: { orderId: true, variantId: true }, orderBy: { id: 'asc' } } },
      });

      if (status === 'COMPLETED') await grantLicenses(tx, existing, existing.status === 'CANCELLED');
      else if (status === 'CANCELLED') await cancelLicenses(tx, existing.code);

      let threadUpdate: { id: string; version: number } | null = null;
      if (existing.document) {
        const thread = await tx.supportThread.findUnique({ where: { document_registered: { document: existing.document, registered: true } }, select: { id: true } });
        if (thread) {
          const text = `Actualización del pedido ${existing.code}: ${ORDER_STATUS_LABELS[status]}${note ? `\n${note}` : ''}`;
          await tx.supportMessage.create({
            data: {
              threadId: thread.id,
              sender: 'SYSTEM',
              authorId: actor.id,
              authorName: actor.name,
              text,
              meta: { orderCode: existing.code, status, statusNote: note } as unknown as Prisma.InputJsonValue,
            },
          });
          threadUpdate = await tx.supportThread.update({
            where: { id: thread.id },
            data: {
              version: { increment: 1 },
              unreadUser: { increment: 1 },
              lastMessage: previewOf(text),
              lastSender: 'SYSTEM',
              lastMessageAt: new Date(),
            },
            select: { id: true, version: true },
          });
        }
      }
      return { order, threadUpdate };
    });

    if (out.threadUpdate) await this.notify(out.threadUpdate.id, out.threadUpdate.version);
    else this.live.emit({ t: 'support' });

    return toOrder(out.order);
  }

  /** Permite a un admin vincular un pedido por su código al documento de esta conversación. */
  async linkOrderToThread(threadId: string, { code }: z.output<typeof AdminOrderLinkInput>, actor: { id: string; name: string }) {
    const out = await this.db.$transaction(async (tx) => {
      const thread = await tx.supportThread.findUnique({ where: { id: threadId }, select: { id: true, document: true, registered: true } });
      if (!thread) throw new NotFoundException('Conversación no encontrada');
      if (!thread.registered) throw new BadRequestException('Esta cédula aún no está registrada en capacitación');

      const existing = await tx.order.findUnique({ where: { code }, select: { id: true, code: true, document: true } });
      if (!existing) throw new NotFoundException(`No existe una consulta con el código ${code}`);
      if (existing.document && existing.document !== thread.document) {
        throw new ConflictException(`El pedido ${code} ya está vinculado a otro documento`);
      }

      const order = await tx.order.update({
        where: { id: existing.id },
        data: { document: thread.document, updatedAt: new Date() },
        include: { items: { omit: { orderId: true, variantId: true }, orderBy: { id: 'asc' } } },
      });

      if (order.status === 'COMPLETED') await grantLicenses(tx, { id: order.id, code, document: thread.document });

      const text = `Vinculamos tu pedido ${code} a tu documento. Estado actual: ${ORDER_STATUS_LABELS[order.status as OrderStatus]}.`;
      await tx.supportMessage.create({
        data: {
          threadId: thread.id,
          sender: 'SYSTEM',
          authorId: actor.id,
          authorName: actor.name,
          text,
          meta: { orderCode: code, status: order.status } as unknown as Prisma.InputJsonValue,
        },
      });
      const updated = await tx.supportThread.update({
        where: { id: thread.id },
        data: { version: { increment: 1 }, unreadUser: { increment: 1 }, lastMessage: previewOf(text), lastSender: 'SYSTEM', lastMessageAt: new Date() },
        select: { id: true, version: true },
      });
      return { order, updated };
    });

    await this.notify(out.updated.id, out.updated.version);
    return toOrder(out.order);
  }

  async addLicense(threadId: string, { name, plan, expiresOn }: z.output<typeof AdminLicenseInput>, actor: { id: string; name: string }) {
    if (expiresOn && expiresOn < colombiaDay()) throw new BadRequestException('Esa fecha ya pasó: elige hoy o un día que falte');
    return this.tellLicense(actor, async (tx) => {
      const thread = await tx.supportThread.findUnique({ where: { id: threadId }, select: { document: true, registered: true } });
      if (!thread) throw new NotFoundException('Conversación no encontrada');
      if (!thread.registered) throw new BadRequestException('Esta cédula aún no está registrada en capacitación');
      return tx.license.create({ data: { document: thread.document, name, plan, ...licenseDates(expiresOn) } });
    });
  }

  async changeLicense(id: string, { status, expiresOn }: z.output<typeof AdminLicenseChange>, actor: { id: string; name: string }) {
    if (status === 'ACTIVE' && expiresOn && expiresOn < colombiaDay()) throw new BadRequestException('Para dejarla activa, elige una fecha que no haya pasado');
    return this.tellLicense(actor, async (tx) => {
      if (!(await tx.license.count({ where: { id } }))) throw new NotFoundException('Licencia no encontrada');
      return tx.license.update({ where: { id }, data: { status, expiresOn: licenseDates(expiresOn).expiresOn } });
    });
  }

  /** Cambia la licencia y se lo cuenta a la persona. No toca quién escribió de último: si esperaba respuesta, sigue por responder. */
  private async tellLicense(actor: { id: string; name: string }, change: (tx: Tx) => Promise<Prisma.LicenseModel>): Promise<SupportLicense> {
    const out = await this.db.$transaction(async (tx) => {
      const row = await change(tx), license = toLicense(row);
      const where = { document_registered: { document: row.document, registered: true } };
      const thread = await tx.supportThread.findUnique({ where, select: { id: true } });
      if (!thread) return { license };
      await tx.supportMessage.create({ data: { threadId: thread.id, sender: 'SYSTEM', authorId: actor.id, authorName: actor.name, text: licenseNotice(license) } });
      return { license, thread: await tx.supportThread.update({ where, data: { version: { increment: 1 }, unreadUser: { increment: 1 } }, select: { id: true, version: true } }) };
    });
    if (out.thread) await this.notify(out.thread.id, out.thread.version);
    return out.license;
  }

  // ---------- Internos ----------

  private async resolveSession(token: string | undefined): Promise<SessionCtx | null> {
    if (!token) return null;
    const tokenHash = sha256(token);
    const cached = await this.redis.get(sessionKey(tokenHash)).catch(() => null);
    if (cached) {
      try {
        const parsed = JSON.parse(cached) as SessionCtx & { exp: number };
        if (parsed.exp > Date.now()) {
          return { tokenHash: parsed.tokenHash, threadId: parsed.threadId, document: parsed.document, registered: parsed.registered };
        }
      } catch { /* lee de Postgres si el caché se corrompió */ }
    }
    const row = await this.db.supportSession.findUnique({
      where: { tokenHash },
      select: { tokenHash: true, threadId: true, document: true, registered: true, expiresAt: true },
    });
    if (!row || row.expiresAt <= new Date()) return null;
    const ctx: SessionCtx = { tokenHash: row.tokenHash, threadId: row.threadId, document: row.document, registered: row.registered };
    const ttl = Math.max(1, Math.min(SESSION_TTL_S, Math.floor((row.expiresAt.getTime() - Date.now()) / 1000)));
    void this.redis.set(sessionKey(tokenHash), JSON.stringify({ ...ctx, exp: row.expiresAt.getTime() }), 'EX', ttl).catch(() => undefined);
    return ctx;
  }

  private async requireSession(token: string | undefined): Promise<SessionCtx> {
    const session = await this.resolveSession(token);
    if (!session) throw new UnauthorizedException('Ingresa tu número de documento para continuar');
    return session;
  }

  private async buildMe(session: SessionCtx): Promise<SupportMe> {
    const [thread, messages, orders, licenses] = await Promise.all([
      this.db.supportThread.findUniqueOrThrow({ where: { id: session.threadId }, select: { status: true, version: true, displayName: true } }),
      this.db.supportMessage.findMany({
        where: { threadId: session.threadId, ...(session.registered ? { sessionRef: null } : { sessionRef: session.tokenHash }) },
        orderBy: { id: 'desc' },
        take: INITIAL_MESSAGES,
      }),
      session.registered ? this.ordersFor(session.document, MOST_ORDERS) : Promise.resolve([]),
      session.registered ? this.activeLicenses(session.document) : Promise.resolve([]),
    ]);
    await this.db.supportThread.updateMany({ where: { id: session.threadId, unreadUser: { gt: 0 } }, data: { unreadUser: 0 } });
    return {
      registered: session.registered,
      firstName: session.registered ? firstNameOf(thread.displayName) : null,
      documentMask: maskDoc(session.document),
      status: thread.status as SupportStatus,
      version: thread.version,
      broadcastUrl: session.registered ? (this.config.WHATSAPP_CHANNEL_URL ?? null) : null,
      messages: messages.toReversed().map(toMessage),
      orders,
      licenses,
    };
  }

  private async ordersFor(document: string, limit: number): Promise<SupportOrder[]> {
    const rows = await this.db.order.findMany({
      where: { document },
      include: ORDER_ITEMS_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    return rows.map(toOrder);
  }

  /** Primero lo que vence antes; lo que no vence, al final. */
  private async licensesOf(document: string): Promise<SupportLicense[]> {
    const rows = await this.db.license.findMany({ where: { document }, orderBy: [{ expiresOn: { sort: 'asc', nulls: 'last' } }, { id: 'desc' }], take: MOST_LICENSES });
    return rows.map((row) => toLicense(row));
  }
  private async activeLicenses(document: string): Promise<SupportLicense[]> {
    const rows = await this.db.license.findMany({ where: { document, status: 'ACTIVE', OR: [{ expiresOn: null }, { expiresOn: { gte: new Date(colombiaDay()) } }] }, orderBy: [{ expiresOn: { sort: 'asc', nulls: 'last' } }, { id: 'desc' }], take: MOST_LICENSES });
    return rows.map((row) => toLicense(row));
  }

  private async notify(threadId: string, version: number) {
    await this.redis.set(versionKey(threadId), String(version), 'EX', VERSION_TTL_S).catch(() => undefined);
    this.live.emit({ t: 'support', threadId });
  }
}
