import type { SiteValue } from '@athenea/contracts';

type Hours = SiteValue<'contact'>['hours'];

const ACRONYMS = new Set(['TV', 'PC', 'VPN', 'APK', 'ETB', 'IA', 'X2', 'X3', 'X4', 'X5']);
// En mayúsculas se escribieron sin tilde; en minúsculas la tilde sí hace falta
const SPELLING: Record<string, string> = { musica: 'música', fotografia: 'fotografía', electrodomesticos: 'electrodomésticos', gamming: 'gaming', mas: 'más', playstation: 'PlayStation' };

/** "SERVICIOS DIGITALES" -> "Servicios digitales". Si el dueño ya usó minúsculas, se respeta tal cual. */
export function sentenceCase(name: string): string {
  if (name !== name.toUpperCase()) return name;
  const text = name.trim().split(/\s+/).map((word) => {
    if (ACRONYMS.has(word)) return word;
    const lower = word.toLocaleLowerCase('es');
    return SPELLING[lower] ?? lower.replace(/([cs])ion$/, '$1ión');
  }).join(' ');
  return text.charAt(0).toLocaleUpperCase('es') + text.slice(1);
}

/** Quita emojis: en el sitio los reemplazan los íconos y la jerarquía. El texto guardado no cambia. */
export const plain = (text: string) => text.replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D\u20E3]/gu, '').replace(/[ \t]{2,}/g, ' ').replace(/^[ \t]+|[ \t]+$/gm, '').trim();

/** "Conectamos, escuchamos y vendemos" -> tres palabras para el lema animado. Una frase normal devuelve null. */
export function mottoWords(text: string | null): string[] | null {
  const words = (text ?? '').split(/\s*[,·•|]\s*|\s+y\s+/i).map((w) => w.replace(/\.$/, '').trim()).filter(Boolean);
  return words.length >= 2 && words.length <= 4 && words.every((w) => !/\s/.test(w)) ? words : null;
}

export function duration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ');
}

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
const NAMES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/** "22:00" -> "10 p. m." */
export function clock(time: string): string {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/** Une los días seguidos con el mismo horario: "Lunes a viernes". */
export function groupHours(hours: Hours): { days: string; time: string }[] {
  const groups: { from: number; to: number; time: string }[] = [];
  DAYS.forEach((day, i) => {
    const { open, from, to } = hours[day];
    const time = open ? `${clock(from)} a ${clock(to)}` : 'Cerrado';
    const last = groups.at(-1);
    if (last?.time === time) last.to = i; else groups.push({ from: i, to: i, time });
  });
  return groups.map(({ from, to, time }) => {
    const days = from === 0 && to === 6 ? 'todos los días' : from === to ? NAMES[from]! : `${NAMES[from]} ${to - from === 1 ? 'y' : 'a'} ${NAMES[to]}`;
    return { days: days.charAt(0).toUpperCase() + days.slice(1), time };
  });
}

const bogota = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Bogota', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** Estado de atención en hora de Colombia, sin importar dónde esté quien mira. */
export function attention(hours: Hours, now: Date): { open: boolean; text: string } {
  const part = Object.fromEntries(bogota.formatToParts(now).map((p) => [p.type, p.value]));
  const today = DAYS.indexOf(part.weekday!.toLowerCase() as (typeof DAYS)[number]);
  const time = `${part.hour}:${part.minute}`;
  const current = hours[DAYS[today]!];
  if (current.open && time >= current.from && time < current.to) return { open: true, text: `Atendemos hasta las ${clock(current.to)}` };
  for (let i = 0; i <= 7; i++) {
    const index = (today + i) % 7, day = hours[DAYS[index]!];
    if (!day.open || (i === 0 && time >= day.from)) continue;
    return { open: false, text: `Atendemos ${i === 0 ? 'hoy' : i === 1 ? 'mañana' : `el ${NAMES[index]}`} desde las ${clock(day.from)}` };
  }
  return { open: false, text: 'Escríbenos y te respondemos' };
}

export const whatsappLink = (phone: string, message = 'Hola ATHENEA+, quiero información para vender.') => `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
