import { ACRONYMS, BRANDS, plain, sentenceCase, softWord } from './copy';

/*
 * El catálogo se escribe en mayúsculas y así se guarda. Aquí se prepara solo para leerse:
 * si algo no se reconoce, se queda como lo escribió el dueño.
 */
const SMALL = new Set('de del la las el los y e o u con sin para por en al a of the and or for to in on vs'.split(' '));
const ROMAN = /^(?=[IVX]+$)(X{0,3})(IX|IV|V?I{0,3})$/;

/** Por encima de esto el texto está "en mayúsculas"; un nombre como "Samsung TV 55 QLED" no lo está. */
const shouting = (text: string) => { const letters = text.replace(/\([^)]*\)/g, '').match(/\p{L}/gu) ?? []; return letters.length > 0 && letters.filter((l) => l !== l.toLocaleLowerCase('es')).length / letters.length > 0.7; };

function titleCase(text: string): string {
  if (!shouting(text)) return text;
  return text.replace(/[\p{L}\d'’]+/gu, (word, at: number) => {
    if (word !== word.toLocaleUpperCase('es')) return word;
    if (/\d/.test(word)) return /^\d+X\d+$/.test(word) ? word.toLowerCase() : word;
    const lower = word.toLocaleLowerCase('es');
    if (ACRONYMS.has(word) || (ROMAN.test(word) && word !== 'X')) return word;
    if (BRANDS[lower]) return BRANDS[lower];
    // "ANDROID / A 4K" o el inicio del texto: ahí sí va en mayúscula
    if (SMALL.has(lower) && at > 0 && !/(?:[/(:]|\s\+)\s*$/.test(text.slice(0, at))) return lower;
    const soft = softWord(word);
    return soft.charAt(0).toLocaleUpperCase('es') + soft.slice(1);
  });
}

/** "BORDERLANDS 3 / PS5 / PS4" -> nombre "Borderlands 3" y detalle "PS5 / PS4". "500 / 900 MB" es una medida: no se parte. */
export function productName(raw: string): { title: string; detail: string | null; full: string } {
  // Los de un proveedor traen emojis y empiezan en minúscula: "combo cepillo⚡". "iPhone" y las medidas se quedan como están
  const tidy = titleCase((plain(raw) || raw).replace(/\s+/g, ' ').trim()), full = /^\p{Ll}+(?![\p{L}\d])/u.test(tidy) ? tidy.charAt(0).toLocaleUpperCase('es') + tidy.slice(1) : tidy;
  const match = /^(.+?)(?:\s+\/\s+(?!\d+\s*(?:MB|GB|MEGAS)\b)(.+)|\s+\(([^()]+)\))$/i.exec(full);
  const title = match?.[1], detail = match?.[2] ?? match?.[3];
  if (!title || !detail || (title.match(/\(/g)?.length ?? 0) !== (title.match(/\)/g)?.length ?? 0)) return { title: full, detail: null, full };
  return { title, detail: detail.charAt(0).toLocaleUpperCase('es') + detail.slice(1), full };
}

const DAYS = /^\s*(\d+)\s*d[ií]as?\s*$/i;
export const daysOf = (label: string) => { const days = Number(DAYS.exec(label)?.[1]); return days > 0 ? days : null; };

/** "30 DIAS" -> "30 días", "PRINCIPAL" -> "Principal". */
export function optionLabel(label: string): string {
  const days = daysOf(label);
  if (days) return days === 1 ? '1 día' : `${days} días`;
  return shouting(label) && !/\d\s*(MB|GB|TB)\b/.test(label) ? sentenceCase(label.trim()) : label.trim();
}

/** Los plazos de un producto, de menor a mayor: [30, 60, 90]. null si sus opciones no son plazos. */
export function terms(options: string[]): number[] | null {
  const days = options.map(daysOf);
  return days.length && days.every((d) => d !== null) ? [...new Set(days)].toSorted((a, b) => a - b) : null;
}

/** Los plazos en una línea: "30, 60 y 90 días". Con otras opciones, las que quepan y cuántas faltan. */
export function optionsLine(options: string[], fit = 3): string {
  const days = options.map(daysOf);
  const join = (parts: (string | number)[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : String(parts[0] ?? ''));
  if (options.length > 1 && days.every((d) => d !== null)) return `${join(days.toSorted((a, b) => a - b))} días`;
  const labels = options.map(optionLabel);
  // De varios proveedores: "Opción 1, Opción 2 y Opción 3" no dice más que cuántas son
  if (labels.length > 1 && labels.every((l) => /^Opción \d+$/.test(l))) return `${labels.length} opciones`;
  // Una opción larga ("1 Pant Netflix / WIN+, Salud") no dice nada recortada: se cuenta
  if (labels.some((l) => l.length > 18)) return `${labels.length} opciones`;
  return labels.length > fit ? `${labels.slice(0, fit - 1).join(', ')} y ${labels.length - fit + 1} más` : join(labels);
}

/** Lo que sale cada 30 días en un plazo más largo. Sirve para comparar: null si no aplica. */
export function monthly(price: number | null, label: string): number | null {
  const days = daysOf(label);
  return price && days && days > 30 ? Math.round((price / days) * 30) : null;
}

export interface Choice { name: string | null; values: string[] }
/**
 * "WIN+, Salud", "WIN+, Hogar", "MAX, Salud", "MAX, Hogar" son dos preguntas, no una lista de cuatro.
 * Solo se separa si están todas las combinaciones; si falta alguna, se muestran tal cual.
 */
export function splitOptions(labels: string[], optionName: string | null): { choices: [Choice, Choice]; at: (first: string, second: string) => number } | null {
  if (labels.length < 4) return null;
  const pairs = labels.map((label) => { const cut = label.lastIndexOf(', '); return cut > 0 ? [label.slice(0, cut), label.slice(cut + 2)] as const : null; });
  if (pairs.some((p) => !p)) return null;
  const values = [0, 1].map((i) => [...new Set(pairs.map((p) => p![i as 0 | 1]))]) as [string[], string[]];
  if (values.some((v) => v.length < 2) || values[0].length * values[1].length !== labels.length || new Set(labels).size !== labels.length) return null;
  const names = (optionName ?? '').split(/\s+y\s+|\s*[,/]\s*/i);
  return {
    choices: [{ name: names.length === 2 ? names[0]! : optionName, values: values[0] }, { name: names.length === 2 ? names[1]! : null, values: values[1] }],
    at: (first, second) => pairs.findIndex((p) => p![0] === first && p![1] === second),
  };
}

export type Block = { type: 'text'; lead: string | null; text: string } | { type: 'list'; items: { lead: string | null; text: string }[] };
export interface Passage { title: string | null; blocks: Block[] }

const BULLET = /^(?:[-–•*·✓✔]|\d{1,2}[.)])\s+/u;
const calm = (line: string) => (shouting(line) ? sentenceCase(line.toLocaleUpperCase('es')) : line);
// "*PYMES:*Cédula": al quitar los asteriscos no queda pegado
const clean = (line: string) => plain(line).replace(/(^|\s)\*([^*\n]+:)\*(?=\S)/g, '$1$2 ').replace(/(^|\s)\*([^*\n]+)\*/g, '$1$2').trim();

/**
 * Ordena una descripción pegada desde WhatsApp o desde la página vieja: títulos, listas y párrafos.
 * No cambia ni una palabra; solo decide qué es cada línea.
 */
export function readText(text: string): Passage[] {
  // "Fallas de la cuenta: Si la cuenta..." -> el inicio va resaltado
  const withLead = (line: string) => {
    const match = /^(\p{Lu}[^:.]{2,59}):\s+(\S.*)$/su.exec(line);
    return match ? { lead: calm(match[1]!), text: match[2]! } : { lead: null, text: line };
  };
  const passages: Passage[] = [{ title: null, blocks: [] }];
  let gap = 0, open = false;
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    if (!raw.trim()) { gap++; continue; }
    const line = clean(raw), bold = /^\P{L}*\*[^*\n]+\*\P{L}*$/u.test(raw);
    if (!line) continue;
    const { blocks } = passages.at(-1)!;
    const bullet = BULLET.test(line) || /^\s*[-–•*·]\s/.test(raw), content = line.replace(BULLET, '');
    const loud = shouting(content) && /\p{L}{3}/u.test(content);
    const heading = content.length <= 90 && !/:\s/.test(content) && (loud ? (!bullet || /^\d/.test(line)) && !/[.,;]$/.test(content) : bold && !bullet && !/[.,;:]$/.test(content));
    const last = blocks.at(-1);
    if (heading) { passages.push({ title: calm(content.replace(/:$/, '')), blocks: [] }); open = false; }
    // La página vieja separa cada punto de una lista con tres renglones vacíos
    else if (bullet || gap >= 3) {
      if (open && last?.type === 'list') last.items.push(withLead(content)); else blocks.push({ type: 'list', items: [withLead(content)] });
      open = true;
    } else {
      if (gap === 0 && last?.type === 'text') last.text += `\n${line}`; else blocks.push({ type: 'text', ...withLead(line) });
      open = false;
    }
    gap = 0;
  }
  return passages.filter((p) => p.title || p.blocks.length);
}

/** Separa los enlaces del texto para poder abrirlos. */
export const splitLinks = (text: string): { text: string; href?: string }[] =>
  text.split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:)])/g).filter(Boolean).map((part) => {
    if (!/^https?:\/\//.test(part) || !URL.canParse(part)) return { text: part };
    const { hostname } = new URL(part);
    return { href: part, text: /^(docs\.google\.com|forms\.gle)$/.test(hostname) && /form/.test(part) ? 'Abrir el formulario' : hostname.replace(/^www\./, '') };
  });

/** Lo que hace el formulario de un producto, con el nombre que le dan los videos de capacitación. */
export const formLabel = (category: string) => (/telecom|claro|tigo|movistar|etb/i.test(category) ? 'Digitar venta' : /financ/i.test(category) ? 'Validar cupo' : 'Abrir el formulario');
