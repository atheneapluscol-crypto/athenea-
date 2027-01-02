import { randomBytes } from 'node:crypto';
import { ForbiddenException, BadRequestException, ConflictException, Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type {
  AdminOrderLinkInput,
  AdminOrderStatusInput,
  AdminSupportMessagesQuery,
  AdminSupportQuery,
  AdminSupportReplyInput,
  AdminSupportStatusInput,
  OrderStatus,
  SupportMe,
  SupportMessage,
  SupportMessageMeta,
  SupportOrder,
  SupportSender,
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
import { PrismaService } from '../../platform/prisma.service.js';
import { formatCop, sha256 } from '../../platform/text.js';
import { AuthService, SESSION_COOKIE } from '../identity/index.js';
import { readSupportAttachmentFile, saveSupportAttachment, SUPPORT_FILE_RE } from './attachments.js';
import { buildAutoReply, needsOrderLookup, ORDER_STATUS_LABELS, QUICK_REPLIES } from './auto-reply.js';

export const SUPPORT_COOKIE = 'athenea_support';
export const SUPPORT_SESSION_DAYS = 30;
const INITIAL_MESSAGES = 60, ADMIN_MESSAGES = 80, MOST_ORDERS = 30, ADMIN_ORDERS = 50, VERSION_TTL_S = 3600, SESSION_TTL_S = 300;
const versionKey = (threadId: string) => `support:v:${threadId}`;
const sessionKey = (tokenHash: string) => `support:s:${tokenHash}`;
const maskDoc = (doc: string) => (doc.length <= 4 ? doc : `${'•'.repeat(doc.length - 4)}${doc.slice(-4)}`);
const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] || 'hola';
const previewOf = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, 140);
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

type RawOrder = {
  id: string; code: string; total: bigint; status: string; statusNote: string | null; createdAt: Date; updatedAt: Date;
  items: { id: string; productName: string; variantLabel: string; unitPrice: number | null; quantity: number; source?: string | null }[];
};
const toOrder = (o: RawOrder): SupportOrder => ({
  id: o.id,
  code: o.code,
  total: Number(o.total),
  status: o.status as OrderStatus,
  statusNote: o.statusNote,
  createdAt: o.createdAt.toISOString(),
  updatedAt: o.updatedAt.toISOString(),
  items: o.items.map(({ id, productName, variantLabel, unitPrice, quantity }) => ({ id, productName, variantLabel, unitPrice, quantity })),
});

const orderSummaryText = (o: { code: string; total: bigint; items: { productName: string; variantLabel: string; unitPrice: number | null; quantity: number }[] }) => {
  const lines = o.items.map((l) => {
    const variant = l.variantLabel === 'Único' ? '' : ` (${l.variantLabel})`;
    return `• ${l.quantity} x ${l.productName}${variant}: ${l.unitPrice === null ? 'por consultar' : formatCop(l.unitPrice * l.quantity)}`;
  });
  const total = Number(o.total);
  return [`Consulta de pedido ${o.code}:`, ...lines, ...(total > 0 ? [`Total: ${formatCop(total)}`] : [])].join('\n');
};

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
   * Identifica al usuario por su cédula registrada en `/unirme`.
   * Nunca expone historial ni pedidos previos a sesiones no registradas.
   */
  async openSession(document: string, helpWithoutRegistration: boolean): Promise<{ token?: string; session: SupportMe | { registered: false; message: string; joinUrl: string } }> {
    const applicant = await this.db.applicant.findFirst({
      where: { document },
      orderBy: { createdAt: 'desc' },
      select: { name: true },
    });

    if (!applicant && !helpWithoutRegistration) {
      return {
        session: {
          registered: false,
          message: 'No encontramos ese número de documento en el registro de capacitación. Completa tu registro en Unirme para abrir el chat y hacer seguimiento de tus pedidos.',
          joinUrl: '/unirme',
        },
      };
    }

    const token = randomBytes(32).toString('base64url');
    const tokenHash = sha256(token);
    const registered = Boolean(applicant);
    const welcomeText = applicant
      ? `¡Hola, ${firstNameOf(applicant.name)}! Ya ubicamos tu documento. Desde aquí puedes revisar el estado de tus pedidos en tiempo real, resolver dudas o hablar con un asesor.`
      : 'Dejamos abierta esta consulta para ayudarte con tu registro. Cuéntanos qué dificultad tienes y un asesor te responderá por aquí.';
    const welcomeMeta: SupportMessageMeta = applicant
      ? { quickReplies: [...QUICK_REPLIES] }
      : { link: { href: '/unirme', label: 'Ir a capacitación y registro' }, quickReplies: ['Capacitaciones', 'Hablar con un asesor'] };

    const { thread, bumped } = await this.db.$transaction(async (tx) => {
      const existing = await tx.supportThread.findUnique({ where: { document } });
      let current = existing;
      let changed = false;

      if (!current) {
        current = await tx.supportThread.create({
          data: {
            document,
            registered,
            displayName: applicant?.name ?? `Sin registro (${document})`,
            status: registered ? 'OPEN' : 'WAITING',
            lastMessage: previewOf(welcomeText),
            lastSender: 'BOT',
          },
        });
        changed = true;
      } else if (registered && (!current.registered || current.displayName !== applicant!.name)) {
        current = await tx.supportThread.update({
          where: { id: current.id },
          data: { registered: true, displayName: applicant!.name, version: { increment: 1 } },
        });
        changed = true;
      }

      await tx.supportSession.create({
        data: { tokenHash, threadId: current.id, document, registered, expiresAt: daysFromNow(SUPPORT_SESSION_DAYS) },
      });

      const msgCount = await tx.supportMessage.count({
        where: { threadId: current.id, ...(registered ? { sessionRef: null } : { sessionRef: tokenHash }) },
      });
      if (msgCount === 0) {
        await tx.supportMessage.create({
          data: {
            threadId: current.id,
            sender: 'BOT',
            sessionRef: registered ? null : tokenHash,
            text: welcomeText,
            meta: welcomeMeta as unknown as Prisma.InputJsonValue,
          },
        });
        current = await tx.supportThread.update({
          where: { id: current.id },
          data: { version: { increment: 1 }, lastMessage: previewOf(welcomeText), lastSender: 'BOT', lastMessageAt: new Date() },
        });
        changed = true;
      }
      return { thread: current, bumped: changed };
    });

    if (bumped) await this.notify(thread.id, thread.version);
    const view = await this.buildMe({ tokenHash, threadId: thread.id, document, registered });
    return { token, session: view };
  }

  async me(token: string | undefined): Promise<SupportMe | null> {
    const session = await this.resolveSession(token);
    if (!session) return null;
    return this.buildMe(session);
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

    const [messages, orders] = await Promise.all([
      this.db.supportMessage.findMany({ where: messageWhere, orderBy: { id: 'asc' }, take: INITIAL_MESSAGES }),
      session.registered ? this.ordersFor(session.document, MOST_ORDERS) : Promise.resolve([]),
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
    };
  }

  async sendUserMessage(token: string | undefined, text: string): Promise<SupportSync> {
    const session = await this.requireSession(token);
    const fetchOrders = session.registered && needsOrderLookup(text);
    const orders = fetchOrders ? await this.ordersFor(session.document, MOST_ORDERS) : [];
    const scope = session.registered ? null : session.tokenHash;

    const updated = await this.db.$transaction(async (tx) => {
      const thread = await tx.supportThread.findUnique({ where: { id: session.threadId }, select: { status: true } });
      if (!thread) throw new UnauthorizedException('Sesión no válida');

      const reply = buildAutoReply(text, {
        registered: session.registered,
        orders,
        activeHuman: thread.status === 'IN_PROGRESS',
      });

      const rows: Prisma.SupportMessageCreateManyInput[] = [
        { threadId: session.threadId, sender: 'USER', sessionRef: scope, text },
        ...(reply ? [{
          threadId: session.threadId,
          sender: 'BOT',
          sessionRef: scope,
          text: reply.text,
          meta: reply.meta as unknown as Prisma.InputJsonValue,
        }] : []),
      ];
      const created: RawMessage[] = await tx.supportMessage.createManyAndReturn({
        data: rows,
        select: { id: true, sender: true, authorName: true, text: true, meta: true, createdAt: true },
      });

      const nextStatus: SupportStatus = reply?.needsHuman
        ? 'WAITING'
        : thread.status === 'RESOLVED'
          ? 'OPEN'
          : (thread.status as SupportStatus);
      const bumpUnread = !reply || reply.needsHuman || thread.status === 'IN_PROGRESS';
      const last = created.at(-1)!;
      const saved = await tx.supportThread.update({
        where: { id: session.threadId },
        data: {
          status: nextStatus,
          version: { increment: 1 },
          lastMessage: previewOf(last.text),
          lastSender: last.sender,
          lastMessageAt: last.createdAt,
          unreadUser: 0,
          ...(bumpUnread ? { unreadAdmin: { increment: 1 } } : {}),
        },
        select: { status: true, version: true },
      });
      return { saved, created };
    });

    await this.notify(session.threadId, updated.saved.version);
    return {
      changed: true,
      version: updated.saved.version,
      status: updated.saved.status as SupportStatus,
      messages: updated.created.map(toMessage),
      ...(fetchOrders ? { orders } : {}),
    };
  }

  async sendUserUpload(
    token: string | undefined,
    file: { filename: string; mimetype: string; body: Buffer },
    caption: string,
  ): Promise<SupportSync> {
    const session = await this.requireSession(token);
    const attachment = await saveSupportAttachment(this.config.MEDIA_DIR, session.threadId, file);
    const scope = session.registered ? null : session.tokenHash;
    const text = caption.trim();
    const preview = previewOf(text || (attachment.kind === 'audio' ? '[Audio]' : '[Imagen]'));

    const updated = await this.db.$transaction(async (tx) => {
      const thread = await tx.supportThread.findUnique({ where: { id: session.threadId }, select: { status: true } });
      if (!thread) throw new UnauthorizedException('Sesión no válida');
      const created = await tx.supportMessage.create({
        data: {
          threadId: session.threadId,
          sender: 'USER',
          sessionRef: scope,
          text,
          meta: { attachments: [attachment] } as unknown as Prisma.InputJsonValue,
        },
      });
      const nextStatus: SupportStatus = thread.status === 'RESOLVED' ? 'OPEN' : (thread.status as SupportStatus);
      const saved = await tx.supportThread.update({
        where: { id: session.threadId },
        data: {
          status: nextStatus,
          version: { increment: 1 },
          lastMessage: preview,
          lastSender: 'USER',
          lastMessageAt: created.createdAt,
          unreadUser: 0,
          unreadAdmin: { increment: 1 },
        },
        select: { status: true, version: true },
      });
      return { saved, created };
    });

    await this.notify(session.threadId, updated.saved.version);
    return {
      changed: true,
      version: updated.saved.version,
      status: updated.saved.status as SupportStatus,
      messages: [toMessage(updated.created)],
    };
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
      const created: RawMessage[] = await tx.supportMessage.createManyAndReturn({
        data: [
          {
            threadId: session.threadId,
            sender: 'USER',
            text: summaryText,
            meta: { orderCode: order.code, status: order.status } as unknown as Prisma.InputJsonValue,
          },
          {
            threadId: session.threadId,
            sender: 'BOT',
            text: `Recibimos tu consulta ${order.code} (estado actual: ${ORDER_STATUS_LABELS[order.status as OrderStatus]}). Ya avisamos al equipo y por este mismo chat te mantendremos al tanto de cada actualización.`,
            meta: { orderCode: order.code, status: order.status, quickReplies: ['Mis pedidos', 'Hablar con un asesor'] } as unknown as Prisma.InputJsonValue,
          },
        ],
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
          lastMessageAt: created.at(-1)!.createdAt,
        },
        select: { status: true, version: true },
      });
      return { saved: current, created };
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
    const statusFilter = (b: Bucket) => (b === 'pending' ? Prisma.sql`status IN ('OPEN', 'WAITING')` : b === 'active' ? Prisma.sql`status = 'IN_PROGRESS'` : b === 'resolved' ? Prisma.sql`status = 'RESOLVED'` : Prisma.sql`TRUE`);
    const like = q ? `%${q.replace(/[\\%_]/g, '\\$&')}%` : null;

    const baseWhere = like
      ? Prisma.sql`id IN (
          SELECT id FROM support_threads WHERE document ILIKE ${like} OR display_name ILIKE ${like}
          UNION
          SELECT t.id FROM support_threads t JOIN orders o ON o.document = t.document WHERE o.code ILIKE ${like}
        )`
      : Prisma.sql`TRUE`;

    const [rows, [countRow]] = await Promise.all([
      this.db.$queryRaw<(Omit<SupportThreadRow, 'lastMessageAt' | 'orderCount'> & { lastMessageAt: Date; orderCount: number })[]>`
        SELECT t.id, t.document, t.registered, t.display_name AS "displayName", t.status,
               t.unread_admin AS "unreadAdmin", t.last_message AS "lastMessage",
               t.last_sender AS "lastSender", t.last_message_at AS "lastMessageAt",
               (SELECT count(*)::int FROM orders o WHERE o.document = t.document) AS "orderCount"
        FROM support_threads t
        WHERE ${baseWhere} AND ${statusFilter(bucket)}
        ORDER BY (t.unread_admin > 0) DESC, t.last_message_at DESC, t.id DESC
        LIMIT ${pageSize} OFFSET ${skip}`,
      this.db.$queryRaw<BucketCounts[]>`
        SELECT
          (count(*) FILTER (WHERE status IN ('OPEN', 'WAITING')))::int AS pending,
          (count(*) FILTER (WHERE status = 'IN_PROGRESS'))::int AS active,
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

    const [applicant, orders, messagesRaw] = await Promise.all([
      this.db.applicant.findFirst({
        where: { document: thread.document },
        orderBy: { createdAt: 'desc' },
        select: { name: true, phone: true, trained: true, status: true, createdAt: true },
      }),
      this.db.order.findMany({
        where: { document: thread.document },
        include: { items: { omit: { orderId: true, variantId: true }, orderBy: { id: 'asc' } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: ADMIN_ORDERS,
      }),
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
        registered: thread.registered,
        displayName: thread.displayName,
        status: thread.status as SupportStatus,
        version: thread.version,
        lastMessageAt: thread.lastMessageAt.toISOString(),
        createdAt: thread.createdAt.toISOString(),
      },
      applicant: applicant ? { ...applicant, createdAt: applicant.createdAt.toISOString() } : null,
      orders: orders.map((o) => ({
        ...toOrder(o),
        items: o.items.map(({ id: itemId, productName, variantLabel, unitPrice, quantity, source }) => ({
          id: itemId, productName, variantLabel, unitPrice, quantity, source,
        })),
      })),
      messages,
      hasMore,
    };
  }

  async adminReply(id: string, { text }: z.output<typeof AdminSupportReplyInput>, actor: { id: string; name: string }) {
    const result = await this.db.$transaction(async (tx) => {
      const thread = await tx.supportThread.findUnique({ where: { id }, select: { id: true, registered: true } });
      if (!thread) throw new NotFoundException('Conversación no encontrada');

      // Si el usuario no está registrado, la respuesta se dirige solo a su última sesión activa
      const lastUser = thread.registered ? null : await tx.supportMessage.findFirst({
        where: { threadId: id, sender: 'USER', sessionRef: { not: null } },
        orderBy: { id: 'desc' },
        select: { sessionRef: true },
      });

      const msg = await tx.supportMessage.create({
        data: {
          threadId: id,
          sender: 'ADMIN',
          sessionRef: thread.registered ? null : (lastUser?.sessionRef ?? null),
          authorId: actor.id,
          authorName: actor.name,
          text,
        },
      });
      const saved = await tx.supportThread.update({
        where: { id },
        data: {
          status: 'IN_PROGRESS',
          unreadAdmin: 0,
          unreadUser: { increment: 1 },
          version: { increment: 1 },
          lastMessage: previewOf(text),
          lastSender: 'ADMIN',
          lastMessageAt: msg.createdAt,
        },
        select: { version: true, status: true },
      });
      return { msg, saved };
    });

    await this.notify(id, result.saved.version);
    return { message: toMessage(result.msg), status: result.saved.status };
  }

  async adminUpload(
    id: string,
    file: { filename: string; mimetype: string; body: Buffer },
    caption: string,
    actor: { id: string; name: string },
  ) {
    const exists = await this.db.supportThread.findUnique({ where: { id }, select: { id: true, registered: true } });
    if (!exists) throw new NotFoundException('Conversación no encontrada');
    const attachment = await saveSupportAttachment(this.config.MEDIA_DIR, id, file);
    const text = caption.trim();
    const preview = previewOf(text || (attachment.kind === 'audio' ? '[Audio]' : '[Imagen]'));

    const result = await this.db.$transaction(async (tx) => {
      const lastUser = exists.registered ? null : await tx.supportMessage.findFirst({
        where: { threadId: id, sender: 'USER', sessionRef: { not: null } },
        orderBy: { id: 'desc' },
        select: { sessionRef: true },
      });
      const msg = await tx.supportMessage.create({
        data: {
          threadId: id,
          sender: 'ADMIN',
          sessionRef: exists.registered ? null : (lastUser?.sessionRef ?? null),
          authorId: actor.id,
          authorName: actor.name,
          text,
          meta: { attachments: [attachment] } as unknown as Prisma.InputJsonValue,
        },
      });
      const saved = await tx.supportThread.update({
        where: { id },
        data: {
          status: 'IN_PROGRESS',
          unreadAdmin: 0,
          unreadUser: { increment: 1 },
          version: { increment: 1 },
          lastMessage: preview,
          lastSender: 'ADMIN',
          lastMessageAt: msg.createdAt,
        },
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
    const [, fileThreadId, attachmentId] = match;

    const adminToken = cookies[SESSION_COOKIE];
    const admin = adminToken ? await this.auth.resolve(adminToken) : undefined;
    if (!admin) {
      const session = await this.resolveSession(cookies[SUPPORT_COOKIE]);
      if (!session) throw new UnauthorizedException('Inicia sesión para ver este adjunto');
      if (session.threadId !== fileThreadId) throw new ForbiddenException('Sin acceso a este archivo');
      if (!session.registered) {
        const owns = await this.db.$queryRaw<{ ok: number }[]>`
          SELECT 1 AS ok FROM support_messages
          WHERE thread_id = ${fileThreadId}::uuid AND session_ref = ${session.tokenHash}
            AND EXISTS (
              SELECT 1 FROM jsonb_array_elements(COALESCE(meta->'attachments', '[]'::jsonb)) elem
              WHERE elem->>'id' = ${attachmentId}
            )
          LIMIT 1`;
        if (!owns.length) throw new ForbiddenException('Sin acceso a este archivo');
      }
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
      const existing = await tx.order.findUnique({ where: { id: orderId }, select: { id: true, code: true, document: true } });
      if (!existing) throw new NotFoundException('Pedido no encontrado');

      const order = await tx.order.update({
        where: { id: orderId },
        data: { status, statusNote: note, updatedAt: new Date() },
        include: { items: { omit: { orderId: true, variantId: true }, orderBy: { id: 'asc' } } },
      });

      let threadUpdate: { id: string; version: number } | null = null;
      if (existing.document) {
        const thread = await tx.supportThread.findUnique({ where: { document: existing.document }, select: { id: true } });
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
    const [thread, messages, orders] = await Promise.all([
      this.db.supportThread.findUniqueOrThrow({ where: { id: session.threadId }, select: { status: true, version: true, displayName: true } }),
      this.db.supportMessage.findMany({
        where: { threadId: session.threadId, ...(session.registered ? { sessionRef: null } : { sessionRef: session.tokenHash }) },
        orderBy: { id: 'desc' },
        take: INITIAL_MESSAGES,
      }),
      session.registered ? this.ordersFor(session.document, MOST_ORDERS) : Promise.resolve([]),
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
    };
  }

  private async ordersFor(document: string, limit: number): Promise<SupportOrder[]> {
    const rows = await this.db.order.findMany({
      where: { document },
      include: { items: { omit: { orderId: true, variantId: true }, orderBy: { id: 'asc' } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    return rows.map(toOrder);
  }

  private async notify(threadId: string, version: number) {
    await this.redis.set(versionKey(threadId), String(version), 'EX', VERSION_TTL_S).catch(() => undefined);
    this.live.emit({ t: 'support', threadId });
  }
}
