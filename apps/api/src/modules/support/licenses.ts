import type { LicenseStatus, SupportLicense } from '@athenea/contracts';
import type { Tx } from '../../platform/prisma.service.js';

export const LICENSE_STATUS_LABELS: Record<LicenseStatus, string> = { ACTIVE: 'activa', SUSPENDED: 'suspendida', EXPIRED: 'vencida', CANCELLED: 'cancelada' };
const DAY = 86_400_000, MOST_UNITS = 50;
const PERIOD = /(\d{1,4})\s*(d[ií]as?|mes(?:es)?|a[ñn]os?)\b/i, ACCOUNT = /^(principal|secundaria|offline|online)$/i;

/** El día de hoy en Colombia, que es siempre UTC-5. */
export const colombiaDay = (now = Date.now()) => new Date(now - 5 * 3_600_000).toISOString().slice(0, 10);
const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);

/** Cuánto dura lo que se pidió, según su opción: «30 DIAS» son 30; una cuenta principal no vence (`null`). Lo demás no es una licencia. */
export function licenseDays(option: string): number | null | undefined {
  const found = PERIOD.exec(option.normalize('NFC'));
  if (found) return Number(found[1]) * ({ d: 1, m: 30, a: 365 }[found[2]![0]!.toLowerCase()] ?? 1) || undefined;
  return ACCOUNT.test(option.trim()) ? null : undefined;
}

type Row = { id: string; name: string; plan: string; status: string; startsOn: Date; expiresOn: Date | null; orderCode: string | null };
export const toLicense = ({ id, name, plan, status, startsOn, expiresOn, orderCode }: Row, today = colombiaDay()): SupportLicense => {
  const until = expiresOn && toDay(expiresOn);
  return { id, name, plan, orderCode, startsOn: toDay(startsOn), expiresOn: until, status: status === 'ACTIVE' && until && until < today ? 'EXPIRED' : status as LicenseStatus };
};

const longDay = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
/** Lo que se le cuenta a la persona cuando el equipo cambia algo. */
export const licenseNotice = ({ name, plan, status, expiresOn }: SupportLicense) =>
  `Tu licencia ${name}${plan ? ` (${plan})` : ''} está ${LICENSE_STATUS_LABELS[status]}.${status === 'ACTIVE' && expiresOn ? ` Vence el ${longDay.format(toDate(expiresOn))}.` : ''}`;

/** Al entregar un pedido quedan activas sus licencias, una por unidad. Entregarlo otra vez no las repite. `again`: se había cancelado, y vuelven. */
export async function grantLicenses(tx: Tx, order: { id: string; code: string; document: string | null }, again = false) {
  if (!order.document) return;
  if (again) await tx.license.updateMany({ where: { orderCode: order.code, status: 'CANCELLED' }, data: { status: 'ACTIVE' } });
  const items = await tx.orderItem.findMany({ where: { orderId: order.id }, select: { id: true, productName: true, variantLabel: true, quantity: true } });
  const startsOn = toDate(colombiaDay());
  await tx.license.createMany({
    skipDuplicates: true,
    data: items.flatMap((item) => {
      const days = licenseDays(item.variantLabel);
      if (days === undefined) return [];
      return Array.from({ length: Math.min(item.quantity, MOST_UNITS) }, (_, i) => ({
        document: order.document!, name: item.productName, plan: item.variantLabel, startsOn, orderCode: order.code, itemId: item.id, unit: i + 1,
        expiresOn: days === null ? null : new Date(startsOn.getTime() + days * DAY),
      }));
    }),
  });
}
/** Un pedido cancelado no deja nada activo. */
export const cancelLicenses = (tx: Tx, orderCode: string) => tx.license.updateMany({ where: { orderCode, status: { in: ['ACTIVE', 'SUSPENDED'] } }, data: { status: 'CANCELLED' } });

export const licenseDates = (expiresOn: string | null) => ({ startsOn: toDate(colombiaDay()), expiresOn: expiresOn ? toDate(expiresOn) : null });
