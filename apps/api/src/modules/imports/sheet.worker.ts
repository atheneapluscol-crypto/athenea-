import { on } from 'node:events';
import { parentPort, workerData } from 'node:worker_threads';
import writeExcel from 'write-excel-file/node';
import { normalize, pathKey } from '../../platform/text.js';
import { DEFAULT_VARIANT, HEADERS, STATUS_LABELS, parseTable, readTable } from './parse.js';
import type { Listing, Reading, SheetTask } from './sheets.js';

type Cell = string | number | null;
const STATUS_NAMES = Object.fromEntries(Object.entries(STATUS_LABELS).map(([es, en]) => [en, es]));
/** Un texto que empieza por = + - @ podría ejecutarse como fórmula en Excel; como celda de texto es inerte. */
const sheet = (rows: Cell[][], headers: readonly string[] = HEADERS) =>
  writeExcel([headers.map((value) => ({ value, fontWeight: 'bold' as const })), ...rows.map((r) => r.map((value) => (value === null ? null : typeof value === 'number' ? { value, type: Number } : { value, type: String })))]).toBuffer();

/** Lo que por su nombre es un cobro o una nota de la bodega, no algo para vender. */
const ODD = /^(x )?(envios?|fletes?|domicilio)\b|^garantia\b|^producto\b|^agotado$|\b(privado|no usar|revisar|eliminado|whatsapp)\b/;
const keyed = (p: { name: string; categoryPath: string[] }) => { const search = normalize(p.name); return { key: pathKey(p.categoryPath), search, ...(ODD.test(search) ? { odd: true } : {}) }; };
async function read({ file, name, line, stocked }: Extract<SheetTask, { do: 'read' }>): Promise<Reading> {
  const table = await readTable(Buffer.from(file), name).catch(() => null);
  if (!table) return { unreadable: true };
  const { products, columns, errors, rows, store, same } = parseTable(table, line, stocked);
  return {
    unreadable: false, rows, store, errors, same, several: store ? products.filter((p) => p.variants.length > 1).length : 0, skus: products.map((p) => p.sku),
    paths: [...new Map(products.filter((p) => p.categoryPath.length).map((p) => [pathKey(p.categoryPath), p.categoryPath])).values()],
    // `key` y `search` son para la vista previa: la base separa por sección y busca sin tener que saber de tildes
    payload: JSON.stringify(errors.length ? {} : { store, columns, products: products.map((p) => ({ ...p, ...keyed(p), variants: p.variants.map((v) => (v.own ? { ...v, own: { ...v.own, ...keyed(v.own) } } : v)) })) }),
  };
}

/** Cuántas filas de la lista lleva cada consulta: así ninguna tarda más porque el catálogo crezca. */
const PART = 4_000;

/** Lo que no es la plantilla de la Tienda no es una lista. */
async function list({ file, name, line }: Extract<SheetTask, { do: 'list' }>): Promise<Listing | null> {
  const table = await readTable(Buffer.from(file), name).catch(() => null), read = table && parseTable(table, line, undefined, true);
  if (!read?.store) return null;
  const all = read.products.map((p) => ({ ...p, ...keyed(p) }));
  return { rows: read.rows, errors: read.errors.slice(0, 5), stocked: read.products.some((p) => p.variants[0]?.stock !== undefined), list: Array.from({ length: Math.ceil(all.length / PART) }, (_, i) => JSON.stringify(all.slice(i * PART, (i + 1) * PART))) };
}

/** Las filas llegan por tandas, en texto, y al final un aviso vacío. */
async function write(headers?: string[]): Promise<Buffer> {
  const rows: Cell[][] = [];
  for await (const [text] of on(parentPort!, 'message') as AsyncIterable<[string]>) {
    if (!text) break;
    for (const row of JSON.parse(text) as Cell[][]) { if (headers) { rows.push(row); continue; } if (row[5] === DEFAULT_VARIANT) row[5] = null; row[8] = STATUS_NAMES[row[8]!] ?? row[8]!; rows.push(row); }
  }
  return sheet(rows, headers);
}

const task = workerData as SheetTask;
parentPort!.postMessage(task.do === 'read' ? await read(task) : task.do === 'list' ? await list(task) : await write(task.headers));
