import { on } from 'node:events';
import { parentPort, workerData } from 'node:worker_threads';
import writeExcel from 'write-excel-file/node';
import { pathKey } from '../../platform/text.js';
import { DEFAULT_VARIANT, HEADERS, STATUS_LABELS, parseTable, readTable } from './parse.js';
import type { Reading, SheetTask } from './sheets.js';

type Cell = string | number | null;
const STATUS_NAMES = Object.fromEntries(Object.entries(STATUS_LABELS).map(([es, en]) => [en, es]));
/** Un texto que empieza por = + - @ podría ejecutarse como fórmula en Excel; como celda de texto es inerte. */
const sheet = (rows: Cell[][]) =>
  writeExcel([HEADERS.map((value) => ({ value, fontWeight: 'bold' as const })), ...rows.map((r) => r.map((value) => (value === null ? null : typeof value === 'number' ? { value, type: Number } : { value, type: String })))]).toBuffer();

async function read(file: Uint8Array, name: string): Promise<Reading> {
  const table = await readTable(Buffer.from(file), name).catch(() => null);
  if (!table) return { unreadable: true };
  const { products, columns, errors, rows } = parseTable(table);
  return {
    unreadable: false, rows, errors, skus: products.map((p) => p.sku),
    paths: [...new Map(products.filter((p) => p.categoryPath.length).map((p) => [pathKey(p.categoryPath), p.categoryPath])).values()],
    payload: JSON.stringify(errors.length ? {} : { products, columns }),
  };
}

/** Las filas llegan por tandas, en texto, y al final un aviso vacío. */
async function write(): Promise<Buffer> {
  const rows: Cell[][] = [];
  for await (const [text] of on(parentPort!, 'message') as AsyncIterable<[string]>) {
    if (!text) break;
    for (const row of JSON.parse(text) as Cell[][]) { if (row[5] === DEFAULT_VARIANT) row[5] = null; row[8] = STATUS_NAMES[row[8]!] ?? row[8]!; rows.push(row); }
  }
  return sheet(rows);
}

const task = workerData as SheetTask;
parentPort!.postMessage(task.do === 'read' ? await read(task.file, task.name) : await write());
