import { formatCop } from '../../platform/text.js';

export interface OrderLine { productName: string; variantLabel: string; unitPrice: number | null; quantity: number }

export const orderTotal = (lines: OrderLine[]) => lines.reduce((sum, l) => sum + (l.unitPrice ?? 0) * l.quantity, 0);

export function orderMessage(order: { code: string; customerName: string | null; note: string | null; items: OrderLine[] }): string {
  const lines = order.items.map((l) => {
    const variant = l.variantLabel === 'Único' ? '' : ` (${l.variantLabel})`;
    return `• ${l.quantity} x ${l.productName}${variant}: ${l.unitPrice === null ? 'por consultar' : formatCop(l.unitPrice * l.quantity)}`;
  });
  const total = orderTotal(order.items);
  const pending = order.items.some((l) => l.unitPrice === null);
  return [
    `Hola ATHENEA+${order.customerName ? `, soy ${order.customerName}` : ''}. Me interesa esto (consulta ${order.code}):`,
    ...lines,
    ...(total > 0 ? [`Total${pending ? ' parcial' : ''}: ${formatCop(total)}`] : []),
    ...(order.note ? [`Nota: ${order.note}`] : []),
  ].join('\n');
}

export const whatsappUrl = (phone: string, message: string) => `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
