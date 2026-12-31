import type { SiteValue } from '@athenea/contracts';

type Hours = SiteValue<'contact'>['hours'];

/** Se hace la primera vez que hace falta: un formateador de fechas le cuesta varios milisegundos a un celular, y casi ninguna página los usa todos. */
export const later = <T>(make: () => T) => { let made: T | undefined; return () => (made ??= make()); };

/** Siglas que no se escriben en minúscula. */
export const ACRONYMS = new Set('TV PC EPM GTA HBO VPN IPTV ESPN APK ETB IA NBA NFS EA FC UFC WWE WRC WWII DC XL DLC EDU HMA GPT AOT TCG CTR DGO BBVA GNB AV HD FHD UHD LED OLED QLED USB SSD HDD RAM LCD HP LG JBL MB GB TB VR AC XNXX DAZN EEUU PES GP RUT PDF X2 X3 X4 X5'.split(' '));
/** Marcas y lugares, como se escriben. */
export const BRANDS: Record<string, string> = Object.fromEntries(
  'PlayStation YouTube TikTok WhatsApp Telegram Discord CapCut McAfee iPhone iPad iOS macOS NordVPN ChatGPT DirecTV WiFi AirPods Facebook Instagram Netflix Disney Spotify Xbox Nintendo Microsoft Office Windows Google Android Adobe Canva Claro Tigo Movistar Bogotá Colombia Pichincha Finandina Occidente Nequi Binance Vanti Bold ATHENEA'.split(' ').map((w) => [w.toLowerCase(), w]),
);
BRANDS.bogota = 'Bogotá';
// En mayúsculas se escribieron sin tilde; en minúsculas la tilde sí hace falta
export const ACCENTS: Record<string, string> = Object.fromEntries(
  'música fotografía electrodomésticos más días día móvil básico gestión crédito genérico turísticos académicos asesorías clásico portátil audífonos cámara diseño telefonía teléfono televisión electrónico pokémon púrpura capitán estándar unión tecnología juguetería vehículos bisutería bebé'.split(' ').map((w) => [w.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), w]),
);
ACCENTS.gamming = 'gaming';
// Al quitar las tildes también se iba la de la eñe
ACCENTS.piñateria = 'piñatería';
/** Una palabra en mayúsculas, en minúscula y con su tilde. */
export const softWord = (word: string) => { const lower = word.toLowerCase(); return ACCENTS[lower] ?? lower.replace(/([^s])([cs])ion$/, '$1$2ión'); };

/** "SERVICIOS DIGITALES" -> "Servicios digitales". Si el dueño ya usó minúsculas, se respeta tal cual. */
export function sentenceCase(text: string): string {
  if (text !== text.toUpperCase()) return text;
  return text.trim().replace(/\s+/g, ' ')
    .replace(/[\p{L}\d]+/gu, (word) => (ACRONYMS.has(word) ? word : BRANDS[word.toLowerCase()] ?? softWord(word)))
    .replace(/\bbanco (?=de \p{Lu}|\p{Lu})/gu, 'Banco ')
    // Mayúscula al empezar y después de punto, salvo en marcas como "iPhone"
    .replace(/(^[^\p{L}\d]*|[.!?]\s+)(\p{Ll}+)(?!\p{L})/gu, (_, before: string, word: string) => before + word.charAt(0).toUpperCase() + word.slice(1));
}

/** Por dónde se puede partir una palabra larga si no cabe en su cuadro: "Telecomuni-caciones". El guion solo sale si hace falta. */
export const breakable = (text: string) => text.replace(/\p{L}{14,}/gu, (word) => word.replace(/(?<=\p{L}[aeiouáéíóú])(?=[bcdfgjklmnñprstvz][aeiouáéíóú]\p{L})/giu, '\u00ad'));

/** Anchos, de 6 columnas, para que un mosaico de cualquier cantidad cierre parejo y no quede en cuadrícula. */
export function spans(count: number): (2 | 3 | 4 | 6)[] {
  if (count === 2) return [3, 3];
  const out: (2 | 3 | 4 | 6)[] = [];
  for (let left = count; left > 0;) {
    if (left === 3) { out.push(2, 2, 2); break; }
    if (left === 1) { out.push(6); break; }
    out.push(...((out.length / 2) % 2 ? [2, 4] as const : [4, 2] as const)); left -= 2;
  }
  return out;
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

/** La hora de Colombia, esté donde esté quien mira, para leerla con `getUTC…`. Allá no cambia en el año: siempre son cinco horas menos. */
export const local = (at: number | string | Date) => new Date(new Date(at).getTime() - 5 * 3_600_000);

/** Estado de atención en hora de Colombia, sin importar dónde esté quien mira. */
export function attention(hours: Hours, now: Date): { open: boolean; text: string } {
  const here = local(now), today = (here.getUTCDay() + 6) % 7, time = here.toISOString().slice(11, 16);
  const current = hours[DAYS[today]!];
  if (current.open && time >= current.from && time < current.to) return { open: true, text: `Atendemos hasta las ${clock(current.to)}` };
  for (let i = 0; i <= 7; i++) {
    const index = (today + i) % 7, day = hours[DAYS[index]!];
    if (!day.open || (i === 0 && time >= day.from)) continue;
    return { open: false, text: `Atendemos ${i === 0 ? 'hoy' : i === 1 ? 'mañana' : `el ${NAMES[index]}`} desde las ${clock(day.from)}` };
  }
  return { open: false, text: 'Escríbenos y te respondemos' };
}
