/** 9999:59. Lo que pase de ahí no se podría volver a leer, y ningún video dura tanto. */
const LONGEST = 599_999;
/** Una frase de lo que se dice en un video, y el segundo en que empieza. */
export interface TranscriptLine { at: number; text: string }

/** 82 → "1:22". Más de una hora sigue en minutos. */
export const stamp = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

/** 0:22, 1:02:03 o 1440:00 al comienzo del renglón, y lo que siga. */
const TIMED = /^\s*(?:(\d{1,2}):(?=\d{1,2}:))?(\d{1,4}):(\d\d)(?:[.,]\d+)?(?:\s(.*))?$/;
/** El renglón que abre cada subtítulo en un .srt o un .vtt: 00:00:22,500 --> 00:00:25,000. */
const CUE = /^\s*(?:(\d{1,2}):(?=\d{1,2}:))?(\d{1,4}):(\d\d)(?:[.,]\d+)?\s*-->\s*\d+:\d/;
/** En esos archivos el texto trae etiquetas, y algunos signos van con su nombre. En lo escrito a mano, "<" es lo que se quiso escribir. */
const SIGNS: Record<string, string> = { amp: '&', lt: '<', gt: '>', nbsp: ' ', quot: '"', apos: "'", iquest: '¿', iexcl: '¡', lrm: '', rlm: '' };
const MARKS: Record<string, string> = { acute: '\u0301', tilde: '\u0303', uml: '\u0308' };
/** &#233; o &#xE9; es é. Un número que no es de ninguna letra se vuelve un espacio: la base de datos no lo recibiría. */
const letter = (n: number) => (n > 31 && n < 0x110000 && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : ' ');
const plain = (said: string) => said.replace(/<[^<>]*>/g, '').replace(/&(?:#(\d{1,7})|#[xX]([\da-fA-F]{1,6})|([a-zA-Z])(acute|tilde|uml)|(\w{2,6}));/g,
  (whole, ten?: string, hex?: string, base?: string, over?: string, name?: string) => ten ? letter(Number(ten)) : hex ? letter(parseInt(hex, 16)) : base ? (base + MARKS[over!]!).normalize('NFC') : SIGNS[name!] ?? whole);

/**
 * Entiende lo que se escribe a mano ("0:22 Lo que se dice"), lo que se copia de YouTube, con el tiempo en su propio renglón, y los
 * archivos de subtítulos (.srt, .vtt). Un renglón sin tiempo sigue la frase de antes, y dos que empiezan en el mismo segundo son una sola.
 * Sin ningún tiempo no hay transcripción.
 */
export function transcriptLines(raw: string): TranscriptLine[] {
  // En un archivo de subtítulos solo es tiempo el renglón de la flecha: "10:30 de la mañana" puede ser algo que se dice
  const rows = raw.split(/\r\n?|[\n\u2028\u2029]/), file = rows.some((row) => CUE.test(row)), found: { at: number; said: string[] }[] = [];
  let any = false, open = false, heard = false;
  rows.forEach((row, i) => {
    const time = (file ? CUE : TIMED).exec(row);
    if (time) { any = open = true; heard = Boolean(time[4]); found.push({ at: Math.min(LONGEST, Number(time[1] ?? 0) * 3600 + Number(time[2]) * 60 + Number(time[3])), said: [time[4] ?? ''] }); return; }
    if (file) {
      // Un renglón vacío cierra cada subtítulo: de ahí al siguiente solo hay números, nombres y notas, que no se dicen
      if (!row && heard) open = false;
      if (!open || (/^\s*\d+\s*$/.test(row) && CUE.test(rows[i + 1] ?? ''))) return;
    }
    heard ||= Boolean(row);
    if (found.length) found.at(-1)!.said.push(row); else found.push({ at: 0, said: [row] });
  });
  if (!any) return [];
  const lines: TranscriptLine[] = [];
  for (const { at, said } of found.sort((a, b) => a.at - b.at)) {
    const all = said.join(' '), text = (file ? plain(all) : all).replace(/\s+/g, ' ').trim(), last = lines.at(-1);
    if (text && last?.at === at) last.text += ` ${text}`; else if (text) lines.push({ at, text });
  }
  return lines;
}
/** Como se guarda y se edita: una frase por renglón, con su tiempo delante. */
export const transcriptText = (lines: TranscriptLine[]) => lines.map(({ at, text }) => `${stamp(at)} ${text}`).join('\n');
