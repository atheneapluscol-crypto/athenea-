import { createHmac, randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import type { ChatMessage, ChatPiece, SupplyKind } from '@athenea/contracts';
import { startApp, type Harness } from './harness.js';

/** El asistente: lo que manda el bot se compara con el catálogo, y nada cambia hasta que una persona lo aprueba. */
const KEY = 'llave-del-bot-solo-para-estas-pruebas';
type Line = [sku: string, name: string, price: number, supplier: string, warehouse?: string, stock?: number];
const sheet = (lines: Line[], stocked = true) => [`SKU;CATEGORIA;NOMBRE;BODEGA;PRECIO;NOMBRE BODEGA;PROVEEDOR${stocked ? ';EXISTENCIAS' : ''}`,
  ...lines.map(([sku, name, price, supplier, warehouse = 'CALI', stock = 9]) => [sku, 'Hogar', name, warehouse, price, '', supplier, ...(stocked ? [stock] : [])].join(';'))].join('\n');
const TODAY: Line[] = [['A1', 'Olla', 50_000, 'Uno'], ['A2', 'Olla', 60_000, 'Dos'], ['A3', 'Sartén', 30_000, 'Uno'], ['A4', 'Vaso', 9_000, 'Tres'], ['A5', 'Plato', 12_000, 'Dos']];

/** Un Claude de mentira: contesta lo que se le deje preparado y guarda lo que se le preguntó. */
type Block = { type: 'text'; text: string } | { type: 'tool_use'; id: string; name: string; input: unknown };
const asked: { system: unknown; messages: { role: string; content: unknown }[]; tools: { name: string }[] }[] = []; let answers: Block[][] = [], claude: Server;
function stream(blocks: Block[]) {
  const events: object[] = [{ type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } }];
  blocks.forEach((b, index) => events.push(
    { type: 'content_block_start', index, content_block: b.type === 'text' ? { type: 'text', text: '' } : { ...b, input: {} } },
    { type: 'content_block_delta', index, delta: b.type === 'text' ? { type: 'text_delta', text: b.text } : { type: 'input_json_delta', partial_json: JSON.stringify(b.input) } }, { type: 'content_block_stop', index }));
  events.push({ type: 'message_delta', delta: { stop_reason: blocks.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 5 } }, { type: 'message_stop' });
  return events.map((e) => `event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

/** Un bot de mentira: guarda lo que se le manda del panel, entrega sus hojas y dice cómo está cada código. */
let dropi: Server, told: { path: string; signed: boolean; body: { de: string; id: string; texto: string; boton: string; skus: string[] } }[] = [], state: object = {}, down = false;
const hoja = { csv: '' };

let h: Harness, cookie: string, me: string;
beforeAll(async () => {
  dropi = createServer((req, res) => {
    if (req.url?.startsWith('/export-csv')) { res.writeHead(hoja.csv ? 200 : 404).end(hoja.csv); return; }
    let body = ''; req.on('data', (d) => { body += d; }); req.on('end', () => {
      told.push({ path: req.url!, signed: req.headers['x-hub-signature-256'] === `sha256=${createHmac('sha256', KEY).update(body).digest('hex')}`, body: JSON.parse(body) });
      res.writeHead(down ? 502 : 200, { 'content-type': 'application/json' }).end(JSON.stringify(req.url === '/panel-estado' ? state : { status: 'ok' }));
    });
  });
  await new Promise<void>((r) => { dropi.listen(0, '127.0.0.1', r); });
  claude = createServer((req, res) => {
    let body = ''; req.on('data', (d) => { body += d; }); req.on('end', () => { asked.push(JSON.parse(body)); const next = answers.shift(); if (!next) { res.writeHead(401, { 'content-type': 'application/json' }).end('{"type":"error","error":{"type":"authentication_error","message":"no"}}'); return; } res.writeHead(200, { 'content-type': 'text/event-stream' }).end(stream(next)); });
  });
  await new Promise<void>((r) => { claude.listen(0, '127.0.0.1', r); });
  Object.assign(process.env, { BOT_KEY: KEY, BOT_URL: `http://127.0.0.1:${(dropi.address() as AddressInfo).port}`, ANTHROPIC_API_KEY: 'de-mentira', ANTHROPIC_BASE_URL: `http://127.0.0.1:${(claude.address() as AddressInfo).port}`, CHAT_PER_DAY: '3' });
  h = await startApp();
});
afterAll(async () => { for (const k of ['BOT_KEY', 'BOT_URL', 'ANTHROPIC_API_KEY', 'ANTHROPIC_BASE_URL', 'CHAT_PER_DAY']) delete process.env[k]; await h.app.close(); claude.close(); dropi.close(); });
beforeEach(async () => {
  await h.reset(); asked.length = 0; answers = []; told = []; state = { existencias: {}, retirados: [] }; down = false; hoja.csv = '';
  ({ cookie, id: me } = await h.admin());
  await h.db.category.create({ data: { slug: 'tienda', name: 'TIENDA' } });
  const first = await bot(TODAY); if (first.status !== 200) throw new Error(JSON.stringify(first.body)); await decide('new');
});

/** Salvo que se diga otra cosa, lo que había hoy y no viene es porque Dropi ya no lo publica. */
const bot = async (lines: Line[], { gone = TODAY.map(([sku]) => sku).filter((sku) => !lines.some((l) => l[0] === sku)), stocked = true, key = KEY, visto = new Date().toISOString() } = {}) => h.upload('/bot/lista', '', 'dropi.csv', sheet(lines, stocked), 'text/csv', { 'x-bot-key': key }, { retirados: JSON.stringify(gone), visto });
const overview = async () => (await h.call('GET', '/admin/assistant', { cookie })).body;
const groups = async () => Object.fromEntries((await overview()).groups.map((g: { kind: string; count: number }) => [g.kind, g.count]));
const decide = async (kind?: SupplyKind, over: object = {}) => h.call('POST', '/admin/assistant/decisions', { cookie, body: { report: (await overview()).report.id, approve: true, kind, ...over } });
const stock = async () => (await h.db.product.findMany({ include: { variants: { orderBy: { position: 'asc' } } }, orderBy: { name: 'asc' } })).map((p) => `${p.name} ${p.status} ${p.variants.map((v) => `${v.label}:${v.sku ?? p.sku}:${v.price}${v.available ? '' : ':agotado'}`).join(' ')}`);
const START = ['Olla ACTIVE Opción 1:A1:50000 Opción 2:A2:60000', 'Plato ACTIVE Único:A5:12000', 'Sartén ACTIVE Único:A3:30000', 'Vaso ACTIVE Único:A4:9000'];

it('lo nuevo entra al aprobarlo, como si se hubiera cargado el archivo', async () => {
  expect(await stock()).toEqual(START);
  expect((await overview()).pending).toBe(0);
  const again = (await bot(TODAY)).body;
  expect([again.pending, again.message]).toEqual([0, null]);
});

it('encuentra cada clase de diferencia, no toca nada sin permiso, y al aprobar la pone al día', async () => {
  const { body } = await bot([['A2', 'Olla', 60_000, 'Dos', 'BOGOTA'], ['A3', 'Sartén', 33_000, 'Uno'], ['A4', 'Vaso', 9_000, 'Tres', 'CALI', 0], ['A5', 'Plato hondo', 12_000, 'Dos'], ['A6', 'Jarra', 20_000, 'Dos']]);
  expect(await groups()).toEqual({ gone: 1, sold_out: 1, price: 1, moved: 1, renamed: 1, new: 1 });
  expect(body.message).toContain('1 ya no está en Dropi');
  expect(body.message).toContain('Responde *sí* o *no*');
  expect(await stock()).toEqual(START);

  const done = (await decide()).body;
  expect(done).toMatchObject({ count: 6, left: 0 });
  expect(await stock()).toEqual(['Jarra ACTIVE Único:A6:20000', 'Olla ACTIVE Único:A2:60000', 'Plato hondo ACTIVE Único:A5:12000', 'Sartén ACTIVE Único:A3:33000', 'Vaso ACTIVE Único:A4:9000:agotado']);
  expect((await h.db.variant.findFirstOrThrow({ where: { product: { name: 'Olla' } } })).warehouse).toBe('BOGOTA');
  const [log] = (await h.call('GET', '/admin/history', { cookie })).body.items;
  expect([log.action, log.kind, log.subject]).toEqual(['approved', 'supply', '6']);

  const { last } = await overview();
  expect(last).toMatchObject({ id: done.batch, by: 'Admin', count: 6 });
  expect((await h.call('POST', '/admin/assistant/undo', { cookie, body: { batch: last.id } })).body).toEqual({ count: 6 });
  expect(await stock()).toEqual(['Jarra ARCHIVED Único:A6:20000', 'Olla ACTIVE Opción 1:A2:60000 Opción 2:A1:50000', ...START.slice(1)]);
  expect((await h.call('POST', '/admin/assistant/undo', { cookie, body: { batch: last.id } })).status).toBe(409);
});

it('lo que se queda sin ningún proveedor se oculta, no se borra, y vuelve cuando vuelve', async () => {
  const without = TODAY.filter(([sku]) => sku !== 'A4');
  expect((await bot(without)).body.message).toContain('Se quedaría sin productos: Tres (1)');
  expect((await overview()).empty).toEqual([{ name: 'Tres', count: 1 }]);
  await decide('gone');
  expect((await stock()).at(-1)).toBe('Vaso ARCHIVED Único:A4:9000');
  expect((await bot(without)).body.pending).toBe(0);
  await bot(TODAY);
  expect(await groups()).toEqual({ back: 1 });
  await decide('back');
  expect(await stock()).toEqual(START);
  // Lo que archivó una persona no se propone de nuevo
  await h.db.product.updateMany({ where: { sku: 'A4' }, data: { status: 'ARCHIVED' } });
  expect((await bot(TODAY)).body.pending).toBe(0);
});

it('que algo falte en la lista no dice que ya no está: lo tiene que decir el bot', async () => {
  await bot(TODAY.slice(1));
  expect(await groups()).toEqual({ gone: 1 });
  await bot([['A3', 'Sartén', 31_000, 'Uno']], { gone: [] });
  expect(await groups()).toEqual({ gone: 1, price: 1 });
  // Sin las existencias no se sabe qué está agotado
  await bot(TODAY, { stocked: false });
  expect(await groups()).toEqual({});
});

it('lo que se deja así no se vuelve a preguntar mientras siga igual', async () => {
  const at = (price: number): Line[] => TODAY.map((l) => (l[0] === 'A3' ? ['A3', 'Sartén', price, 'Uno'] : l));
  await bot(at(31_000));
  await decide('price', { approve: false });
  expect((await bot(at(31_000))).body).toMatchObject({ pending: 0, message: null });
  expect((await bot(at(32_000))).body.pending).toBe(1);
  // De ese ya se sabía: sigue esperando, y el bot se entera de que no es nuevo para no insistir
  expect((await bot(at(32_000))).body).toMatchObject({ pending: 1, fresh: 0 });
  expect(await stock()).toEqual(START);
});

it('lo que se sale de lo normal no se aprueba sin verlo, ni por WhatsApp', async () => {
  const { body } = await bot(TODAY.map((l) => (l[0] === 'A3' ? ['A3', 'Sartén', 300, 'Uno'] : l[0] === 'A5' ? ['A5', 'Plato', 13_000, 'Dos'] : l)));
  expect(body.message).toContain('1 se sale de lo normal');
  const answer = (approve: boolean, report = body.report, key = KEY) => h.call('POST', '/bot/respuesta', { headers: { 'x-bot-key': key }, body: { report, approve, by: 'Camilo' } });
  expect((await answer(true)).body).toEqual({ count: 1, left: 1 });
  expect((await stock())[2]).toBe('Sartén ACTIVE Único:A3:30000');
  expect((await stock())[1]).toBe('Plato ACTIVE Único:A5:13000');
  expect((await overview()).last.by).toBe('Camilo, por WhatsApp');
  expect((await decide('price')).body).toMatchObject({ count: 0, left: 1 });
  expect((await decide('price', { odd: true })).body).toMatchObject({ count: 1, left: 0 });
  expect((await answer(true, body.report, 'otra')).status).toBe(404);
});

it('un «sí» que llega tarde aprueba solo lo que se había contado y sigue igual', async () => {
  const at = (sarten: number, plato: number, vaso = 9_000): Line[] => TODAY.map((l) => (l[0] === 'A3' ? ['A3', 'Sartén', sarten, 'Uno'] : l[0] === 'A5' ? ['A5', 'Plato', plato, 'Dos'] : l[0] === 'A4' ? ['A4', 'Vaso', vaso, 'Tres'] : l));
  const told = (await bot(at(31_000, 13_000))).body, yes = (report: string) => h.call('POST', '/bot/respuesta', { headers: { 'x-bot-key': KEY }, body: { report, approve: true, by: 'Camilo' } });
  expect([told.fresh, (await bot(at(31_000, 14_000, 9_500))).body.fresh]).toEqual([2, 2]);
  expect((await yes(told.report)).body).toEqual({ count: 1, left: 0 });
  expect(await stock()).toEqual([START[0], START[1], 'Sartén ACTIVE Único:A3:31000', START[3]]);
  expect((await overview()).pending).toBe(2);
  expect((await yes('00000000-0000-4000-8000-000000000000')).status).toBe(409);
});

it('el bot sabe de qué productos averiguar: los que vienen de un proveedor', async () => {
  const { category } = await h.db.category.create({ data: { slug: 'otra', name: 'OTRA' } }).then((c) => ({ category: c }));
  await h.call('POST', '/admin/catalog/products', { cookie, body: { name: 'Propio', sku: 'X1', categoryId: category.id, variants: [{ label: 'a', price: 1_000 }] } });
  expect((await h.call('GET', '/bot/catalogo', { headers: { 'x-bot-key': KEY } })).body).toEqual({ skus: ['A1', 'A2', 'A3', 'A4', 'A5'] });
  expect((await h.call('GET', '/bot/catalogo')).status).toBe(404);
});

it('un producto de un proveedor que no es de Dropi no falta: nunca estuvo allá', async () => {
  const { id } = await h.db.product.findFirstOrThrow({ where: { sku: 'A4' } });
  await h.db.product.update({ where: { id }, data: { sku: 'PROPIO-4' } });
  // El A4 de la lista es la misma oferta con otro código: tampoco es nuevo
  expect((await bot(TODAY)).body.pending).toBe(0);
});

it('si alguien lo cambió a mano mientras tanto, no se le pasa por encima', async () => {
  await bot(TODAY.map((l) => (l[0] === 'A3' ? ['A3', 'Sartén', 33_000, 'Uno'] : l)));
  await h.db.variant.updateMany({ where: { product: { sku: 'A3' } }, data: { price: 28_000 } });
  expect((await decide('price')).body).toMatchObject({ count: 0 });
  expect((await stock())[2]).toBe('Sartén ACTIVE Único:A3:28000');
});

it('si a una de varias opciones le cambian el producto, las demás siguen siendo lo que eran', async () => {
  await bot(TODAY.map((l) => (l[0] === 'A1' ? ['A1', 'Sartén', 50_000, 'Uno'] : l)));
  expect(await groups()).toEqual({ renamed: 1 });
  await decide('renamed');
  expect(await stock()).toEqual(['Olla ACTIVE Único:A2:60000', START[1], 'Sartén ACTIVE Opción 1:A3:30000 Opción 2:A1:50000', START[3]]);
});

it('la puerta del bot no existe sin su llave, y no recibe cualquier archivo', async () => {
  expect((await bot(TODAY, { key: '' })).status).toBe(404);
  expect((await bot(TODAY, { key: `${KEY}x` })).status).toBe(404);
  const send = (name: string, content: string, fields = {}) => h.upload('/bot/lista', '', name, content, 'text/csv', { 'x-bot-key': KEY }, fields);
  for (const fields of [{ retirados: 'x' }, { retirados: '{"a":1}' }, { visto: 'ayer' }]) expect((await send('x.csv', sheet(TODAY), fields)).status).toBe(400);
  expect((await send('foto.png', 'x')).status).toBe(400);
  expect((await send('x.csv', 'a;b\n1;2')).status).toBe(400);
  expect((await send('x.csv', sheet([['A1', '', 1, 'Uno']]))).body.message).toContain('Fila 2');
  expect((await overview()).pending).toBe(0);
  expect(await stock()).toEqual(START);
});

const talk = async () => (await h.call('GET', '/admin/assistant/talk', { cookie })).body as ChatMessage[];
const say = (body: object) => h.call('POST', '/admin/assistant/talk', { cookie, body });
/** Lo que contesta el bot por su puerta. */
const hear = (over: object, key = KEY) => h.call('POST', '/bot/mensaje', { headers: { 'x-bot-key': key }, body: { id: randomUUID(), a: `panel-${me}`, tipo: 'text', payload: 'Hola', ...over } });
const document = (over: object = {}, doc: object = {}) => hear({ tipo: 'document', payload: { link: `${process.env.BOT_URL}/export-csv?sig=1`, filename: 'Catálogo de Uno.csv', caption: `*Uno*\n2 productos\n\nEnlace directo, vence en 15 minutos:\n${process.env.BOT_URL}/export-csv?sig=1` }, doc: { fmt: 'empresa', total: 2, titulo: 'Catálogo de Uno', entero: true, comprobado: true, ...doc }, ...over });

it('lo que se escribe en el panel le llega firmado al bot, y su respuesta entra una sola vez a la conversación de quien preguntó', async () => {
  expect((await say({ text: 'menú' })).status).toBe(202);
  expect(told).toMatchObject([{ path: '/panel', signed: true, body: { de: `panel-${me}`, texto: 'menú', boton: '' } }]);
  expect((await talk())[0]).toMatchObject({ who: 'me', text: 'menú', working: true });

  const id = randomUUID(), list = { id, tipo: 'list', payload: { type: 'list', header: { type: 'text', text: 'Menú' }, body: { text: '¿Qué hacemos?' }, footer: { text: 'DropiBot' }, action: { button: 'Ver', sections: [{ title: 'Uno', rows: [{ id: 'exp', title: 'Exportar', description: 'En una hoja' }] }] } } };
  expect((await hear({ payload: 'Buscando…', sigue: true })).status).toBe(200);
  expect([(await hear(list)).status, (await hear(list)).status]).toEqual([200, 200]);
  const all = await talk();
  expect(all).toHaveLength(3);
  expect(all[1]).toMatchObject({ who: 'bot', text: 'Buscando…', working: true });
  expect(all[2]).toMatchObject({ text: '*Menú*\n\n¿Qué hacemos?\n\n_DropiBot_', options: [{ id: 'exp', title: 'Exportar', detail: 'En una hoja' }] });
  expect(all[2]!.working).toBeUndefined();

  await say({ text: 'Exportar', option: 'exp' });
  expect(told.at(-1)!.body).toMatchObject({ texto: 'Exportar', boton: 'exp' });
  // El aviso de la comparación se muestra con sus puertas, no con los botones de WhatsApp
  await bot(TODAY.slice(1));
  await hear({ tipo: 'buttons', payload: { body: { text: (await bot(TODAY.slice(1))).body.message }, action: { buttons: [{ reply: { id: `ath_si_${randomUUID()}`, title: 'Sí' } }] } } });
  expect((await talk()).at(-1)).toMatchObject({ news: true, text: '' });
  expect((await talk()).at(-1)!.options).toBeUndefined();

  // Cada quien ve solo lo suyo, y nadie escribe por otra puerta
  const other = await h.db.user.create({ data: { role: 'MEMBER', name: 'Otra', passwordHash: 'x' } });
  await hear({ a: `panel-${other.id}`, payload: 'Para otra persona' });
  expect(JSON.stringify(await talk())).not.toContain('otra persona');
  expect((await hear({}, 'otra')).status).toBe(404);
  expect((await hear({ a: `panel-${randomUUID()}` })).status).toBe(404);
  expect((await hear({ a: '573001112233' })).status).toBe(400);
  expect((await hear({ tipo: 'sticker', payload: { raro: 1 } })).status).toBe(200);
  expect((await talk()).at(-1)!.text).toContain('no se puede mostrar');

  // Si el bot no está, lo dice y no queda una pregunta sin respuesta
  const before = (await talk()).length; down = true;
  expect((await say({ text: 'hola' })).status).toBe(503);
  expect(await talk()).toHaveLength(before);
  expect((await h.call('POST', '/admin/assistant/talk/restart', { cookie })).status).toBe(204);
  expect(await talk()).toEqual([]);
});

it('una hoja queda guardada, se descarga igual y se compara con el catálogo sin tocarlo', async () => {
  hoja.csv = sheet([['A1', 'Olla', 50_000, 'Uno'], ['A3', 'Sartén', 33_000, 'Uno'], ['B1', 'Colador', 8_000, 'Uno'], ['B2', 'Rallador', 7_000, 'Uno']], false);
  await document();
  const [said] = await talk();
  expect(said).toMatchObject({ text: '*Uno*\n2 productos', file: { name: 'Catálogo de Uno.csv', title: 'Catálogo de Uno', rows: 2, state: 'ready', size: Buffer.byteLength(hoja.csv), compared: null } });
  const file = await h.call('GET', `/admin/assistant/talk/${said!.id}/file`, { cookie });
  expect([file.raw.toString(), file.headers['content-type']]).toEqual([hoja.csv, 'text/csv; charset=utf-8']);
  expect(String(file.headers['content-disposition'])).toContain("filename*=UTF-8''Cat%C3%A1logo%20de%20Uno.csv");

  // A1 se agotó, B2 también (así que no se propone), y de las de Uno la A1 y la A3 son las de la página
  state = { existencias: { A1: 0, A3: 4, B1: 9, B2: 0 }, retirados: [], visto: '2026-12-31T10:00:00.000Z' };
  const compare = () => h.call('POST', `/admin/assistant/talk/${said!.id}/compare`, { cookie });
  expect((await compare()).status).toBe(200);
  expect(told.at(-1)).toMatchObject({ path: '/panel-estado', signed: true });
  expect(told.at(-1)!.body.skus.toSorted()).toEqual(['A1', 'A3', 'B1', 'B2']);
  const summary = async () => (await talk())[0]!.file!.compared!;
  expect(await summary()).toMatchObject({ rows: 4, same: 0, out: 1, kept: 0, found: 3, seenAt: '2026-12-31T10:00:00.000Z' });
  expect((await summary()).groups.toSorted((a, b) => a.kind.localeCompare(b.kind))).toEqual([{ kind: 'new', count: 1, odd: 0 }, { kind: 'price', count: 1, odd: 0 }, { kind: 'sold_out', count: 1, odd: 0 }]);
  expect(await stock()).toEqual(START);

  // Lo de la hoja se mira y se decide por aparte de lo demás
  await bot([...TODAY.slice(0, 2), ['A3', 'Sartén', 33_000, 'Uno'], ['A4', 'Vaso', 9_500, 'Tres'], TODAY[4]!]);
  const doc = said!.id, seen = (await h.call('GET', `/admin/assistant/changes?kind=price&doc=${doc}`, { cookie })).body;
  expect([seen.total, seen.items[0].name]).toEqual([1, 'Sartén']);
  expect((await h.call('POST', '/admin/assistant/decisions', { cookie, body: { doc, approve: true, kind: 'price' } })).body).toMatchObject({ count: 1, left: 0 });
  expect((await stock()).slice(2)).toEqual(['Sartén ACTIVE Único:A3:33000', START[3]]);
  expect((await h.call('POST', '/admin/assistant/decisions', { cookie, body: { approve: true } })).status).toBe(400);

  // Lo que se dejó así no se vuelve a proponer, pero se cuenta
  await h.call('POST', '/admin/assistant/decisions', { cookie, body: { doc, approve: false, kind: 'new' } });
  await compare(); await compare();
  expect(await summary()).toMatchObject({ same: 1, kept: 1, found: 2 });
  expect((await summary()).groups).toEqual([{ kind: 'sold_out', count: 1, odd: 0 }]);

  // Carga masiva la recibe tal cual
  const { body: job } = await h.call('POST', `/admin/assistant/talk/${doc}/import`, { cookie });
  expect((await h.call('GET', `/admin/imports/${job.id}`, { cookie })).body).toMatchObject({ status: 'READY', fileName: 'Catálogo de Uno.csv' });
});

it('solo dice que algo ya no está con la hoja entera de ese proveedor y si Dropi lo confirma', async () => {
  hoja.csv = sheet([['A1', 'Olla', 50_000, 'Uno']], false); state = { existencias: { A1: 3 }, retirados: ['A3'] };
  const run = async (doc: object) => { await document({}, doc); const id = (await talk()).at(-1)!.id; await h.call('POST', `/admin/assistant/talk/${id}/compare`, { cookie }); return told.at(-1)!.body.skus.toSorted(); };
  expect(await run({ entero: false })).toEqual(['A1']);
  expect(await run({})).toEqual(['A1', 'A3']);
  expect(await groups()).toEqual({ gone: 1 });
});

it('no compara lo que no puede comparar bien', async () => {
  const compare = async (id: string) => { const { status, body } = await h.call('POST', `/admin/assistant/talk/${id}/compare`, { cookie }); return [status, body.message]; };
  const last = async () => (await talk()).at(-1)!;
  // No alcanzó a llegar, o dice venir de otra parte
  await document(); expect((await last()).file).toMatchObject({ state: 'lost' });
  expect((await h.call('GET', `/admin/assistant/talk/${(await last()).id}/file`, { cookie })).status).toBe(410);
  hoja.csv = sheet(TODAY, false);
  await document({ payload: { link: 'http://127.0.0.1:1/otra.csv', filename: '../../x"\r\n.csv', caption: '' } }, { titulo: '../../x"\r\n' });
  expect((await last()).file).toMatchObject({ state: 'lost', name: 'x.csv' });
  // Otro formato, vieja, o demasiado grande
  await document({}, { fmt: 'dropi' }); const plain = await last();
  expect(plain.file!.state).toBe('plain'); expect((await compare(plain.id))[0]).toBe(400);
  await document({}, { total: 40_000 }); expect((await compare((await last()).id))[1]).toContain('Pídela por proveedor');
  await document(); const { id } = await last();
  // Sin el bot no se inventa nada
  down = true; expect((await compare(id))[0]).toBe(503); down = false;
  state = { raro: true }; expect((await compare(id))[0]).toBe(503);
  expect((await overview()).pending).toBe(0);
  await h.db.assistantMessage.updateMany({ where: { id }, data: { createdAt: new Date(Date.now() - 13 * 3_600_000) } });
  expect((await last()).file!.state).toBe('old'); expect((await compare(id))[0]).toBe(409);
  // La de otra persona no existe
  const other = await h.db.user.create({ data: { role: 'MEMBER', name: 'Otra', passwordHash: 'x' } });
  await h.db.assistantMessage.updateMany({ where: { id }, data: { userId: other.id } });
  expect((await compare(id))[0]).toBe(404);
});

it('lo nuevo que espera permiso también se averigua, y se quita si se acaba antes', async () => {
  await bot([...TODAY, ['A9', 'Jarra', 20_000, 'Dos']]);
  expect((await h.call('GET', '/bot/catalogo', { headers: { 'x-bot-key': KEY } })).body.skus).toContain('A9');
  await bot([...TODAY, ['A9', 'Jarra', 20_000, 'Dos', 'CALI', 0]]);
  expect((await overview()).pending).toBe(0);
});

it('si contestan desde el panel, queda a nombre de esa persona; y avisa si los datos son viejos', async () => {
  const at = (price: number): Line[] => TODAY.map((l) => (l[0] === 'A3' ? ['A3', 'Sartén', price, 'Uno'] : l));
  const { body } = await bot(at(31_000), { visto: new Date(Date.now() - 50 * 3_600_000).toISOString() });
  expect(body.message).toContain('hace 50 horas');
  await h.call('POST', '/bot/respuesta', { headers: { 'x-bot-key': KEY }, body: { report: body.report, approve: true, by: 'El dueño', de: `panel-${me}` } });
  expect((await overview()).last).toMatchObject({ by: 'Admin', count: 1 });
});

const ask = async (text: string) => {
  const { status, body, headers } = await h.call('POST', '/admin/assistant/talk/ask', { cookie, body: { text } });
  return { status, body, type: headers['content-type'], pieces: status === 200 ? String(body).trim().split('\n').map((l) => JSON.parse(l) as ChatPiece) : [] };
};
it('contesta con lo que miran sus herramientas, muestra la tarjeta y no puede cambiar nada', async () => {
  await bot(TODAY.slice(0, 4));
  answers = [[{ type: 'tool_use', id: 't1', name: 'ver_cambios', input: { kind: 'gone' } }, { type: 'tool_use', id: 't2', name: 'mostrar_cambios', input: { kind: 'gone' } }], [{ type: 'text', text: 'Se acabó ' }, { type: 'text', text: 'el plato.' }]];
  const { pieces } = await ask('¿Qué ya no hay?');
  expect(pieces).toEqual([{ t: 'doing', text: 'Mirando los cambios' }, { t: 'card', kind: 'gone' }, { t: 'text', text: 'Se acabó ' }, { t: 'text', text: 'el plato.' }, { t: 'end' }]);
  expect(JSON.stringify(asked[1]!.messages)).toContain('Plato');
  expect(asked[0]!.tools.map((t) => t.name)).toEqual(['ver_cambios', 'buscar_productos', 'ver_proveedores', 'mostrar_cambios', 'pedir_al_bot']);
  expect(await stock()).toEqual(START);
  expect((await talk()).map(({ who, text, cards }) => ({ who, text, cards }))).toEqual([{ who: 'me', text: '¿Qué ya no hay?', cards: undefined }, { who: 'ai', text: 'Se acabó el plato.', cards: [{ kind: 'gone' }] }]);

  answers = [[{ type: 'tool_use', id: 't3', name: 'buscar_productos', input: { q: 'olla' } }, { type: 'tool_use', id: 't4', name: 'ver_proveedores', input: {} }, { type: 'tool_use', id: 't5', name: 'mostrar_cambios', input: { kind: 'inventada' } }, { type: 'tool_use', id: 't6', name: 'pedir_al_bot', input: { pedido: 'exporta el proveedor Uno' } }], [{ type: 'text', text: 'Listo.' }]];
  await ask('¿y las ollas?');
  expect(asked.at(-1)!.messages[1]).toMatchObject({ role: 'assistant', content: 'Se acabó el plato.' });
  expect(told.at(-1)).toMatchObject({ path: '/panel', signed: true, body: { texto: 'exporta el proveedor Uno' } });
  const results = (asked.at(-1)!.messages.at(-1)!.content as { content: unknown; is_error?: boolean }[]);
  expect(JSON.stringify(results[0])).toContain('Olla');
  expect(JSON.stringify(results[1])).toContain('Uno');
  expect(results[2]!.is_error).toBe(true);

  // Sin una llave que sirva lo dice, y al tope del día también
  expect((await ask('hola')).pieces.at(-2)).toMatchObject({ t: 'error', text: expect.stringContaining('llave') });
  expect((await ask('hola')).status).toBe(429);
});

it('un aviso de la cuenta, sin destinatario, le llega una vez a cada persona del panel', async () => {
  const other = await h.db.user.create({ data: { name: 'Otra persona', passwordHash: 'x' } }), gone = await h.db.user.create({ data: { name: 'Ya no está', passwordHash: 'x', status: 'SUSPENDED' } });
  const id = randomUUID(), notice = { id, a: null, payload: 'Se agotó la olla' };
  for (let i = 0; i < 2; i++) expect((await hear(notice)).status).toBe(200);
  const got = await h.db.assistantMessage.findMany({ select: { userId: true, who: true } });
  expect(got.map((m) => m.userId).toSorted()).toEqual([me, other.id].toSorted());
  expect(got.some((m) => m.userId === gone.id)).toBe(false);
  expect((await talk())[0]).toMatchObject({ who: 'bot', text: 'Se agotó la olla' });
});
