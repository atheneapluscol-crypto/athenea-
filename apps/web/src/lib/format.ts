import { dayKey, longDate } from './live';

const number = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });
export const count = (n: number) => number.format(n);
/** El espacio es fijo: el signo nunca queda en un renglón y el número en otro. */
export const cop = (n: number) => `$\u00a0${number.format(n)}`;
export const price = (n: number | null) => (n === null ? 'Consultar' : cop(n));
export const priceRange = (min: number | null, max: number | null) =>
  min === null ? 'Consultar' : max === null || min === max ? cop(min) : `${cop(min)} a ${cop(max)}`;

/** "$ 8.000" -> 8000. Vacío es null, es decir, "Consultar". */
export const parseCop = (text: string) => { const digits = text.replace(/\D/g, ''); return digits ? Number(digits) : null; };
export const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;

const fullDate = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const relative = new Intl.RelativeTimeFormat('es-CO', { numeric: 'auto' });
export const dateTime = (iso: string) => fullDate.format(new Date(iso));
export function ago(iso: string, now = Date.now()) {
  const minutes = Math.round((new Date(iso).getTime() - now) / 60_000);
  if (Math.abs(minutes) < 1) return 'ahora';
  if (Math.abs(minutes) < 60) return relative.format(minutes, 'minute');
  if (Math.abs(minutes) < 60 * 24) return relative.format(Math.round(minutes / 60), 'hour');
  if (Math.abs(minutes) < 60 * 24 * 7) return relative.format(Math.round(minutes / 1440), 'day');
  return dateTime(iso);
}

const clock = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' });
export const timeOfDay = (iso: string) => clock.format(new Date(iso));
/** El día de algo que ya pasó, como título de un grupo: Hoy, Ayer o la fecha. */
export function pastDay(iso: string, now = Date.now()) {
  const day = dayKey(iso);
  if (day === dayKey(now)) return 'Hoy';
  if (day === dayKey(now - 86_400_000)) return 'Ayer';
  return `${longDate(iso)}${day.slice(0, 4) === dayKey(now).slice(0, 4) ? '' : ` de ${day.slice(0, 4)}`}`;
}

const SECTIONS: Record<string, string> = {
  announcement: 'la barra de anuncios', hero: 'la portada', contact: 'el contacto y horario', faqs: 'las preguntas frecuentes', tools: 'el centro de gestiones', legal: 'los textos legales',
};
/** Convierte una entrada de auditoría en una frase que el dueño entienda. */
export function describeAudit(method: string, path: string): string {
  const [, , area, section, id, extra, last] = path.split('/');
  const verb = method === 'POST' ? 'Creó' : method === 'DELETE' ? 'Eliminó' : 'Editó';
  if (area === 'catalog') {
    if (section === 'products') return id ? `${verb} un producto` : method === 'PATCH' ? 'Editó varios productos a la vez' : 'Creó un producto';
    return id === 'order' ? 'Cambió el orden de las categorías' : `${verb} una categoría`;
  }
  if (area === 'imports') return id === 'confirm' ? 'Aplicó una carga masiva' : 'Subió un archivo de productos';
  // Ya no se puede, pero quedan registros de cuando sí
  if (area === 'orders') return 'Cambió el estado de una consulta';
  if (area === 'referrals') return method === 'DELETE' ? 'Eliminó un referido' : 'Cambió el estado de un referido';
  if (area === 'site') return `Editó ${SECTIONS[section ?? ''] ?? 'el sitio'}`;
  if (area === 'training') {
    if (section === 'live') return `${method === 'POST' ? 'Programó' : verb} una sesión en línea`;
    if (id === 'order') return 'Cambió el orden de las capacitaciones';
    if (last === 'order') return 'Reordenó los videos y las guías';
    return `${verb} ${section === 'lessons' || extra === 'lessons' ? 'un video o una guía' : 'una capacitación'}`;
  }
  if (area === 'tasks') return method === 'POST' ? 'Anotó un pendiente' : `${verb} un pendiente`;
  if (area === 'users') return id === 'reset-link' ? 'Generó un enlace de acceso' : method === 'POST' ? 'Agregó a una persona al equipo' : 'Cambió el acceso de una persona';
  if (area === 'media') return 'Subió un archivo';
  return `${method} ${path}`;
}
