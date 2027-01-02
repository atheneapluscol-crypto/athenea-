import type { OrderStatus, SupportMessageMeta, SupportOrder } from '@athenea/contracts';
import { formatCop } from '../../platform/text.js';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: 'Recibido',
  CONFIRMED: 'Confirmado',
  IN_PROGRESS: 'En proceso',
  COMPLETED: 'Completado',
  CANCELLED: 'Cancelado',
};

export const QUICK_REPLIES = [
  'Mis pedidos',
  'Comisiones y pagos',
  'Capacitaciones',
  'Referidos',
  'Hablar con un asesor',
] as const;

export interface AutoReplyResult {
  text: string;
  meta: SupportMessageMeta;
  /** Cuando true, la conversación queda marcada en WAITING para atención humana. */
  needsHuman: boolean;
}

const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

const ORDER_CODE_RE = /\b[A-HJ-NP-Z2-9]{8}\b/i;
const ORDER_INTENT_RE = /\b(mis pedidos|mis compras|mis consultas|estado de mi pedido|estado de un pedido|ver pedidos|seguimiento|mis cuentas|pedido|pedidos|orden|ordenes)\b/;

/** Evita consultar `orders` y `order_items` cuando el mensaje no trata sobre pedidos. */
export const needsOrderLookup = (rawText: string) => ORDER_CODE_RE.test(rawText) || ORDER_INTENT_RE.test(normalize(rawText));

function summarizeOrders(orders: SupportOrder[]): AutoReplyResult {
  if (!orders.length) {
    return {
      text: 'Todavía no tienes pedidos o consultas vinculadas a tu documento. Cuando elijas un producto en el catálogo y toques "Consultar por chat", aparecerá aquí automáticamente.',
      meta: { link: { href: '/catalogo', label: 'Ver catálogo' }, quickReplies: [...QUICK_REPLIES] },
      needsHuman: false,
    };
  }
  const lines = orders.slice(0, 6).map((order) => {
    const label = ORDER_STATUS_LABELS[order.status];
    const items = order.items.map((i) => `${i.quantity}x ${i.productName}`).join(', ');
    const price = order.total > 0 ? ` · ${formatCop(order.total)}` : '';
    const note = order.statusNote ? `\n  Nota: ${order.statusNote}` : '';
    return `• ${order.code} — ${label}${price}\n  ${items}${note}`;
  });
  const extra = orders.length > 6 ? `\n\nMostrando los 6 más recientes de ${orders.length}.` : '';
  return {
    text: `Estos son tus pedidos recientes:\n\n${lines.join('\n\n')}${extra}\n\nSi necesitas actualizar algún pedido o tienes una duda, toca "Hablar con un asesor".`,
    meta: { quickReplies: ['Hablar con un asesor', 'Comisiones y pagos'] },
    needsHuman: false,
  };
}

function summarizeOrder(order: SupportOrder): AutoReplyResult {
  const items = order.items.map((i) => {
    const variant = i.variantLabel === 'Único' ? '' : ` (${i.variantLabel})`;
    const price = i.unitPrice === null ? 'por consultar' : formatCop(i.unitPrice * i.quantity);
    return `• ${i.quantity} x ${i.productName}${variant}: ${price}`;
  });
  const total = order.total > 0 ? `\nTotal: ${formatCop(order.total)}` : '';
  const note = order.statusNote ? `\n\nNota del equipo: ${order.statusNote}` : '';
  return {
    text: `Estado del pedido ${order.code}: ${ORDER_STATUS_LABELS[order.status]}\n\n${items.join('\n')}${total}${note}`,
    meta: { orderCode: order.code, status: order.status, statusNote: order.statusNote, quickReplies: ['Mis pedidos', 'Hablar con un asesor'] },
    needsHuman: false,
  };
}

/**
 * Motor determinístico de respuestas automáticas del chat de soporte.
 * Cuando un asesor ya está atendiendo el hilo (`activeHuman = true`), solo contesta
 * consultas explícitas de pedidos o atajos directos para no interrumpir la conversación.
 */
export function buildAutoReply(
  rawText: string,
  context: { registered: boolean; orders: SupportOrder[]; activeHuman: boolean },
): AutoReplyResult | null {
  const t = normalize(rawText);
  if (!t) return null;

  const codeMatch = ORDER_CODE_RE.exec(rawText);
  if (codeMatch) {
    const code = codeMatch[0].toUpperCase();
    const found = context.orders.find((o) => o.code.toUpperCase() === code);
    if (found) return summarizeOrder(found);
    if (context.registered && /\b(pedido|consulta|orden|estado|codigo|seguimiento)\b/.test(t)) {
      return {
        text: `No encontré el código ${code} vinculado a tu documento. Si lo hiciste antes de identificarte, un asesor puede revisarlo y vincularlo por ti.`,
        meta: { quickReplies: ['Mis pedidos', 'Hablar con un asesor'] },
        needsHuman: true,
      };
    }
  }

  if (ORDER_INTENT_RE.test(t)) {
    if (!context.registered) {
      return {
        text: 'Para consultar el estado de tus pedidos y cuentas, primero completa tu registro en la capacitación inicial.',
        meta: { link: { href: '/unirme', label: 'Registrarme en capacitación' }, quickReplies: ['Hablar con un asesor'] },
        needsHuman: false,
      };
    }
    return summarizeOrders(context.orders);
  }

  if (/\b(asesor|humano|persona|agente|soporte humano|hablar con alguien|ayuda personalizada|reclamo|problema|inconveniente)\b/.test(t)) {
    return {
      text: 'Listo, ya notifiqué a nuestro equipo de soporte. Un asesor te responderá por este mismo chat en unos momentos.',
      meta: { quickReplies: ['Mis pedidos', 'Comisiones y pagos'] },
      needsHuman: true,
    };
  }

  if (/\b(comision|comisiones|pago|pagos|cuando pagan|liquidacion|viernes)\b/.test(t)) {
    return {
      text: 'Las comisiones generadas de lunes a domingo se liquidan y pagan el viernes de la semana siguiente, en horario nocturno, según las ventas válidas y registradas.\n\nSi tienes una novedad con un pago específico, escribe el detalle o toca "Hablar con un asesor".',
      meta: { quickReplies: ['Hablar con un asesor', 'Mis pedidos'] },
      needsHuman: false,
    };
  }

  if (/\b(capacitacion|capacitaciones|curso|cursos|video|videos|guia|guias|aprender|unirme|registro)\b/.test(t)) {
    return {
      text: 'Todas las capacitaciones son gratis en la página. Entra a Unirme, mira la capacitación inicial, responde 3 preguntas y deja tus datos: con eso quedan abiertas todas las demás.',
      meta: { link: { href: '/capacitaciones', label: 'Ver capacitaciones' }, quickReplies: ['Mis pedidos', 'Hablar con un asesor'] },
      needsHuman: false,
    };
  }

  if (/\b(referido|referidos|invitar|presentar|bono)\b/.test(t)) {
    return {
      text: 'Puedes registrar a tus referidos desde la sección Referidos. Ganas $ 10.000 por cada venta de telecomunicaciones, hogar o empresas que haga una persona registrada por ti, sin mínimo ni máximo.',
      meta: { link: { href: '/referidos', label: 'Ir a Referidos' }, quickReplies: ['Mis pedidos', 'Hablar con un asesor'] },
      needsHuman: false,
    };
  }

  if (/\b(publicidad|material|pieza|piezas|banner|promocion)\b/.test(t)) {
    return {
      text: 'Recibimos tu solicitud de material publicitario. Un asesor te compartirá las piezas disponibles para promocionar tus ofertas en cuanto tome tu chat.',
      meta: { quickReplies: ['Mis pedidos'] },
      needsHuman: true,
    };
  }

  if (/\b(horario|horarios|atencion|abierto|cierran|abren)\b/.test(t)) {
    return {
      text: 'Nuestro horario de atención es de lunes a viernes de 8:00 a. m. a 10:00 p. m., y sábados y domingos de 9:00 a. m. a 10:00 p. m. (hora Colombia). Puedes escribirnos en cualquier momento y tus consultas quedan registradas.',
      meta: { quickReplies: [...QUICK_REPLIES] },
      needsHuman: false,
    };
  }

  if (/\b(actualizar datos|cambiar datos|datos bancarios|banco|cuenta bancaria|telefono|cambiar numero)\b/.test(t)) {
    return {
      text: 'Para actualizar tus datos personales o bancarios te atenderá un asesor directamente. Déjanos qué dato necesitas cambiar y te indicamos el paso a paso.',
      meta: { quickReplies: ['Mis pedidos'] },
      needsHuman: true,
    };
  }

  if (context.activeHuman) return null;

  if (/^(hola|buenas|buen dia|buenos dias|buenas tardes|buenas noches|hey|ola|saludos|menu|inicio|ayuda)$/.test(t)) {
    return {
      text: '¡Hola! Soy el asistente de soporte de ATHENEA+. Puedes consultar el estado de tus pedidos, resolver dudas frecuentes o pedir atención directa de un asesor.',
      meta: { quickReplies: [...QUICK_REPLIES] },
      needsHuman: false,
    };
  }

  return {
    text: 'Gracias por escribirnos. Dejé tu consulta en la fila del equipo de soporte para que un asesor te responda por este mismo chat. Mientras tanto puedes revisar tus pedidos o dudas frecuentes:',
    meta: { quickReplies: [...QUICK_REPLIES] },
    needsHuman: true,
  };
}
