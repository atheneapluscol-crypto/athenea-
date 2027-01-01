import { Worker } from 'node:worker_threads';
import { PayloadTooLargeException } from '@nestjs/common';
import type { RowError } from './parse.js';
import type { Stocked } from './store.js';

export type SheetTask = { do: 'read'; file: Uint8Array; name: string; line?: string; stocked?: Stocked } | { do: 'list'; file: Uint8Array; name: string; line?: string } | { do: 'write'; headers?: string[] };
export type Reading = { unreadable: true } | { unreadable: false; rows: number; store: boolean; errors: RowError[]; several: number; same: number; skus: string[]; paths: string[][]; payload: string };

/** La lista del bot: cada fila por su lado, en texto. */
export interface Listing { rows: number; stocked: boolean; errors: RowError[]; /** En tandas, ya en texto */ list: string[] }

/** En las pruebas corre el ya compilado: un hilo no pasa por el traductor de Vitest. */
const FILE = new URL('./sheet.worker.js', import.meta.url.replace(/\/src\/(modules\/.*\.ts)$/, '/dist/$1'));
/** Cuánta memoria más puede tomar el proceso mientras lee uno. Un catálogo entero se lleva cerca de 1 GB, y el contenedor tiene 1,8. */
const MOST_BYTES = 1_300_000_000;
let turn: Promise<unknown> = Promise.resolve();

/**
 * Leer o armar un Excel de miles de filas ocupa el procesador varios segundos. En un hilo aparte nadie más espera,
 * y si se queda sin memoria muere ese hilo y no la API. De a uno: dos a la vez no caben en este proceso.
 */
export function inThread<T>(task: SheetTask, chunks: () => AsyncIterable<string> = async function* () {}): Promise<T> {
  const mine = turn.catch(() => undefined).then(() => run<T>(task, chunks()));
  turn = mine;
  return mine;
}

async function run<T>(task: SheetTask, chunks: AsyncIterable<string>): Promise<T> {
  const thread = new Worker(FILE, { workerData: task, resourceLimits: { maxOldGenerationSizeMb: 900 } });
  const answer = new Promise<T>((resolve, reject) => { thread.once('message', resolve); thread.once('error', reject); thread.once('exit', () => reject(new Error('El hilo terminó sin responder'))); });
  answer.catch(() => undefined);
  // Lo que se descomprime no cuenta en el límite del hilo: un archivo de 2 MB puede traer gigas de aire
  const before = process.memoryUsage.rss();
  let full = false;
  const watch = setInterval(() => { full ||= process.memoryUsage.rss() - before > MOST_BYTES; if (full) void thread.terminate(); }, 100);
  try {
    for await (const chunk of chunks) thread.postMessage(chunk);
    if (task.do === 'write') thread.postMessage('');
    return await answer.catch((error: NodeJS.ErrnoException) => { throw full || error.code === 'ERR_WORKER_OUT_OF_MEMORY' ? new PayloadTooLargeException('El archivo tiene demasiado contenido. Divídelo en varios.') : error; });
  } finally { clearInterval(watch); await thread.terminate(); }
}
