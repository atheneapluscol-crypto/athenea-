import type { AddressInfo } from 'node:net';
import { LIVE_HEADER, type LiveOutput, type LivePeer } from '@athenea/contracts';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { CODE, startApp, type Harness } from './harness.js';

/** Dos copias de la API, como en producción: lo que pasa en una se ve en la otra. */
let one: Harness, two: Harness, owner: string;
const PANEL = 'panel.web.test', open: WebSocket[] = [];
beforeAll(async () => { process.env.PANEL_URL = `https://${PANEL}`; [one, two] = [await startApp(), await startApp()]; await Promise.all([one, two].map((h) => h.app.listen(0, '127.0.0.1'))); });
afterAll(async () => { delete process.env.PANEL_URL; await Promise.all([one, two].map((h) => h.app.close())); });
beforeEach(async () => { await one.reset(); await one.db.user.create({ data: { name: 'Dueño', role: 'OWNER', passwordHash: (await one.db.user.findFirst())?.passwordHash ?? await hash() } }); owner = await login(CODE); });
afterEach(async () => { for (const s of open.splice(0)) s.terminate(); });

const hash = async () => (await import('../../src/modules/identity/index.js')).hashCode(CODE.replaceAll('-', ''));
const call = (h: Harness, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, cookie: string, body?: object, headers = {}) => h.call(method, url, { cookie, body, headers: { host: PANEL, ...headers } });
const login = async (code: string) => one.cookieOf((await one.call('POST', '/auth/login', { headers: { host: PANEL }, body: { code } })).headers);
const person = async (name: string) => { const { code, person: p } = (await call(one, 'POST', '/admin/people', owner, { name })).body; return { id: p.id as string, cookie: await login(code) }; };

const dial = (h: Harness, cookie?: string, { path = '/admin/live', host = PANEL, origin = `https://${PANEL}` }: { path?: string; host?: string; origin?: string | null } = {}) => {
  const socket = new WebSocket(`ws://127.0.0.1:${(h.app.getHttpServer().address() as AddressInfo).port}${path}`, { headers: { host, ...(origin ? { origin } : {}), ...(cookie ? { cookie } : {}) } });
  open.push(socket); return socket;
};
const refused = (socket: WebSocket) => new Promise<number>((done) => { socket.on('unexpected-response', (_, res) => { done(res.statusCode!); }); socket.on('open', () => done(101)); socket.on('error', () => undefined); });
/** Un navegador que va anotando lo que le llega. */
const join = async (h: Harness, cookie: string, path = '/panel/productos', over: object = {}) => {
  const socket = dial(h, cookie), got: LiveOutput[] = [];
  let closed: number | undefined;
  socket.on('message', (d) => got.push(JSON.parse(String(d)))); socket.on('close', (code) => { closed = code; });
  await new Promise((done, fail) => { socket.on('open', done); socket.on('error', fail); });
  const send = (m: object | string) => socket.send(typeof m === 'string' ? m : JSON.stringify(m));
  const here = (to: string, more: object = {}) => send({ t: 'here', path: to, title: 'Pantalla', field: null, away: false, ...more });
  here(path, over);
  await vi.waitFor(() => expect(got.some((m) => m.t === 'hello')).toBe(true));
  const people = (): LivePeer[] => (got.findLast((m) => m.t === 'people') as { people: LivePeer[] } | undefined)?.people ?? [];
  return { socket, got, send, here, people, names: () => people().map((p) => p.name).toSorted(), conn: (got.find((m) => m.t === 'hello') as { conn: string }).conn, moves: () => got.filter((m) => m.t === 'move'), changes: () => got.filter((m) => m.t === 'changed'), closed: () => closed };
};
const soon = (check: () => void) => vi.waitFor(check, { timeout: 4_000, interval: 15 });
const quiet = () => new Promise((r) => { setTimeout(r, 150); });

it('sin sesión, desde otra web, desde el dominio de la página o a otra dirección, no se entra', async () => {
  expect(await Promise.all([
    refused(dial(one)), refused(dial(one, 'athenea_session=inventada')),
    refused(dial(one, owner, { origin: 'https://web.test' })), refused(dial(one, owner, { origin: null })), refused(dial(one, owner, { origin: `https://${PANEL}.malo.test` })),
    refused(dial(one, owner, { host: 'web.test' })), refused(dial(one, owner, { path: '/admin/otra' })), refused(dial(one, owner, { path: '/orders' })),
  ])).toEqual([401, 401, 403, 403, 403, 404, 404, 404]);
});

it('cada uno ve quién está y dónde, aunque estén en copias distintas; al irse, desaparece', async () => {
  const ana = await person('Ana'), a = await join(one, owner), b = await join(two, ana.cookie, '/panel/categorias', { field: 'Nombre' });
  await soon(() => { for (const x of [a, b]) expect(x.names()).toEqual(['Ana', 'Dueño']); });
  expect(a.people().find((p) => p.name === 'Ana')).toMatchObject({ id: ana.id, path: '/panel/categorias', field: 'Nombre', away: false, conn: b.conn });
  expect(JSON.stringify(a.got)).not.toMatch(/passwordHash|codeStart|token/);
  b.socket.close();
  await soon(() => expect(a.names()).toEqual(['Dueño']));
});

it('el cursor le llega a quien está en la misma pantalla, y a nadie más', async () => {
  const [ana, luis] = [await person('Ana'), await person('Luis')];
  const a = await join(one, owner), b = await join(two, ana.cookie), c = await join(two, luis.cookie, '/panel/consultas');
  await soon(() => { for (const x of [a, b, c]) expect(x.names()).toHaveLength(3); });
  a.send({ t: 'move', spot: { at: 'Nombre', x: 0.5, y: 0.25 } });
  await soon(() => expect(b.moves()).toEqual([{ t: 'move', conn: a.conn, spot: { at: 'Nombre', x: 0.5, y: 0.25 }, touch: false }]));
  await quiet();
  expect([a.moves(), c.moves()]).toEqual([[], []]);
});

it('lo que uno guarda se le avisa a los demás, y no a sí mismo', async () => {
  const ana = await person('Ana'), a = await join(one, owner), b = await join(two, ana.cookie);
  await soon(() => expect(a.names()).toHaveLength(2));
  expect((await call(two, 'POST', '/admin/catalog/categories', ana.cookie, { name: 'NUEVA' }, { [LIVE_HEADER]: b.conn })).status).toBe(201);
  await soon(() => expect(a.changes()).toEqual([{ t: 'changed', path: '/admin/catalog/categories', by: 'Ana', conn: b.conn }]));
  // Lo que se rechaza no cambió nada, y no se avisa
  await call(two, 'POST', '/admin/catalog/categories', ana.cookie, {}); await quiet();
  expect([a.changes().length, b.changes().length]).toEqual([1, 0]);
});

it('a quien se quita, o se le cambia el código, se le cierra enseguida; a los demás no', async () => {
  const [ana, luis] = [await person('Ana'), await person('Luis')], a = await join(one, owner), b = await join(two, ana.cookie), c = await join(one, luis.cookie);
  await soon(() => expect(a.names()).toHaveLength(3));
  await call(one, 'DELETE', `/admin/people/${ana.id}`, owner); await call(two, 'POST', `/admin/people/${luis.id}/code`, owner);
  await soon(() => { expect([b.closed(), c.closed()]).toEqual([4401, 4401]); expect(a.names()).toEqual(['Dueño']); });
  expect(a.closed()).toBeUndefined();
});

it('con basura, mensajes enormes o una lluvia de cursores, sigue atendiendo a los demás', async () => {
  const ana = await person('Ana'), a = await join(one, owner), b = await join(one, ana.cookie);
  await soon(() => expect(a.names()).toHaveLength(2));
  for (const bad of ['', '{', '[]', 'null', '{"t":"kick","userId":"x"}', { t: 'here', path: 'https://malo.test', title: '', field: null, away: false }, { t: 'move', spot: { at: 'x', x: 9e9, y: 0 } }, { t: 'people', people: [] }]) b.send(bad);
  await quiet();
  expect([a.names(), a.moves()]).toEqual([['Ana', 'Dueño'], []]);
  for (let i = 0; i < 2_000; i++) b.send({ t: 'move', spot: { at: 'x', x: 0, y: 0 } });
  await quiet(); await quiet();
  expect(a.moves().length).toBeGreaterThan(0); expect(a.moves().length).toBeLessThan(200);
  b.send(`{"t":"here","title":"${'x'.repeat(5_000)}"}`);
  await soon(() => expect(b.closed()).toBe(1009));
  expect((await call(one, 'GET', '/auth/me', owner)).status).toBe(200);
});

it('una persona no puede llenar los puestos de todos', async () => {
  const all = await Promise.all(Array.from({ length: 20 }, () => refused(dial(one, owner))));
  // Las que llegan en el mismo instante pueden colarse por muy poco; las siguientes, no
  expect(all.filter((s) => s === 429).length).toBeGreaterThan(0);
  expect(await refused(dial(one, owner))).toBe(429);
  expect(await refused(dial(one, (await person('Ana')).cookie))).toBe(101);
});
