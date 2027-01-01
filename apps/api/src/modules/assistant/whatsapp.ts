import { storable, type ChatCard, type ChatFile, type ChatMessage } from '@athenea/contracts';
import { z } from 'zod';
import { isNotice } from './words.js';

/** Un mensaje como se guarda. De la hoja, además, lo que hace falta para compararla. */
export interface Said {
  text: string; options?: ChatMessage['options']; link?: ChatMessage['link']; cards?: ChatCard[]; news?: boolean;
  file?: { name: string; title: string; size: number; rows: number | null; fmt: string; whole: boolean; lost: boolean; compared?: Omit<NonNullable<ChatFile['compared']>, 'groups'> };
}

const words = z.string().transform(storable).catch(''), Text = z.object({ text: words }).catch({ text: '' });
const Row = z.object({ id: z.string().min(1).max(256).transform(storable), title: words, description: words });
const Interactive = z.object({
  header: Text, body: Text, footer: Text,
  action: z.object({
    buttons: z.array(z.object({ reply: Row })).catch([]), sections: z.array(z.object({ rows: z.array(Row).catch([]) })).catch([]),
    parameters: z.object({ display_text: words, url: words }).catch({ display_text: '', url: '' }),
  }).catch({ buttons: [], sections: [], parameters: { display_text: '', url: '' } }),
});
const Media = z.object({ link: words, filename: words, caption: words });
/** El enlace que acompaña a una hoja en WhatsApp dura 15 minutos; aquí la hoja queda guardada. */
const LINK_NOTE = /\n*[^\n]*(?:enlace|link)[^\n]*(?:\n?\s*https?:\/\/\S+)/gi;
const MOST_TEXT = 8_000, MOST_OPTIONS = 30;

/** Va en un encabezado al descargarla. Con el título, en el computador se distingue una hoja de otra: el bot las llama casi igual. */
export const fileName = (file: string, title = '') => `${(title || file.replace(/\.\w+$/, '')).replace(/[^\p{L}\p{N} ._()-]/gu, ' ').replace(/ +/g, ' ').replace(/^[. ]+| +$/g, '').slice(0, 140) || 'hoja'}${/\.(csv|xlsx|zip)$/i.exec(file)?.[0] ?? '.csv'}`;

/** Lo que el bot mandaría por WhatsApp, en lo que se muestra en el panel. Lo que no conoce lo dice: nunca se pierde en silencio. `from`: de dónde se trae la hoja. */
export function read(tipo: string, payload: unknown): { said: Said; from?: string } {
  if (tipo === 'document') {
    const { link, filename, caption } = Media.catch({ link: '', filename: '', caption: '' }).parse(payload);
    return { from: link, said: { text: caption.replace(LINK_NOTE, '').trim(), file: { name: fileName(filename), title: '', size: 0, rows: null, fmt: '', whole: false, lost: true } } };
  }
  const plain = z.union([z.string(), z.object({ text: z.string() }).transform((p) => p.text), z.object({ body: z.string() }).transform((p) => p.body)]).transform(storable).safeParse(payload).data;
  if (plain !== undefined) return { said: isNotice(plain) ? { text: '', news: true } : { text: plain.trim().slice(0, MOST_TEXT) } };
  const { header, body, footer, action } = Interactive.parse(payload && typeof payload === 'object' ? payload : {});
  if (isNotice(body.text)) return { said: { text: '', news: true } };
  const options = [...action.buttons.map((b) => b.reply), ...action.sections.flatMap((s) => s.rows)].slice(0, MOST_OPTIONS).map(({ id, title, description }) => ({ id, title: title || id, ...(description ? { detail: description } : {}) }));
  const { display_text: title, url } = action.parameters, all = [header.text && !body.text.includes(header.text) ? `*${header.text.replace(/\*/g, '')}*` : '', body.text, footer.text ? `_${footer.text}_` : ''].filter(Boolean).join('\n\n').trim();
  return { said: { text: all.slice(0, MOST_TEXT) || 'El bot mandó algo que aquí no se puede mostrar.', ...(options.length ? { options } : {}), ...(url.startsWith('https://') ? { link: { url, title: title || url } } : {}) } };
}
