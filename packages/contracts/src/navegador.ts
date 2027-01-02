/** Lo que la página pública usa al andar. Aparte y sin zod: quien visita no debe descargar las validaciones, que pesan más que la página. */

/** Con este encabezado, quien guarda no recibe el aviso de su propio cambio. */
export const LIVE_HEADER = 'x-live';

/** Bunny Stream identifica sus videos con un UUID; YouTube, con 11 caracteres. */
export const isVideoId = (id: string) => /^(?:[\w-]{11}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i.test(id);

/**
 * Lo que se pregunta al unirse: tres cosas de los videos de la capacitación inicial, de un toque. Son las que más enredos evitan al vender.
 * `right` es la correcta y `why` lo que se explica al responder, se acierte o no. Fallar no impide registrarse: queda anotado y el dueño lo ve.
 */
export const JOIN_QUESTIONS = [
  { id: 'ganancia', text: 'Vendes una cuenta de streaming. ¿De dónde sale tu ganancia?', options: ['De lo que cobro de más', 'De la comisión del viernes', 'De un sueldo fijo'], right: 0, why: 'En servicios digitales cobras tú primero: te quedas con la diferencia y nos envías el valor base.' },
  { id: 'pago', text: 'Vendes un plan de internet. ¿Cuándo te pagamos la comisión?', options: ['El mismo día', 'El viernes de la semana siguiente', 'A fin de mes'], right: 1, why: 'Lo que factures de lunes a domingo se paga el viernes de la semana siguiente.' },
  { id: 'credito', text: 'Tu cliente quiere un crédito. ¿Qué le cobras por adelantado?', options: ['El estudio', 'Un porcentaje', 'Nada'], right: 2, why: 'Nunca se cobra nada por adelantado en un crédito: eso es fraude. Tu ganancia es la comisión que te paga ATHENEA+.' },
] as const;

// ---------- Asistente ----------
/** En qué se puede diferenciar el catálogo de lo que hay en Dropi, en el orden en que se cuenta. */
export const SUPPLY_KINDS = ['gone', 'sold_out', 'price', 'moved', 'renamed', 'back', 'new'] as const;

// ---------- Soporte y pedidos ----------
export const ORDER_STATUSES = ['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
export const LICENSE_STATUSES = ['ACTIVE', 'SUSPENDED', 'EXPIRED', 'CANCELLED'] as const;
export const SUPPORT_STATUSES = ['OPEN', 'WAITING', 'IN_PROGRESS', 'RESOLVED'] as const;
export const SUPPORT_SENDERS = ['USER', 'BOT', 'ADMIN', 'SYSTEM'] as const;
