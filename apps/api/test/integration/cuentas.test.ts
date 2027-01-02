import { randomUUID } from 'node:crypto';
import { USUAL } from '@athenea/contracts';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addPerson, giveCode } from '../../src/modules/identity/index.js';
import { CODE, startApp, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => { h = await startApp(); });
afterAll(() => h.app.close());
beforeEach(() => h.reset());

describe('permisos', () => {
  it('todas las rutas de administración rechazan a visitantes', async () => {
    const routes = h.routes().filter((r) => r.path.startsWith('/admin')).map((r) => ({ ...r, url: r.path.replace(/:\w+/g, randomUUID()) }));
    expect(routes.length).toBeGreaterThan(30);
    for (const { method, url } of routes) {
      expect((await h.call(method, url)).status, `${method} ${url} visitante`).toBe(401);
    }
  });
  it('rechaza escrituras desde otra web aunque lleven la cookie', async () => {
    const { cookie } = await h.admin();
    const send = (origin: string) => h.call('PUT', '/auth/preferences', { cookie, headers: { origin }, body: USUAL });
    expect([(await send('https://malo.test')).status, (await send('https://web.test')).status]).toEqual([403, 200]);
  });
});

describe('cuentas', () => {
  it('no existe registro público', async () => expect((await h.call('POST', '/auth/register', { body: {} })).status).toBe(404));
  it('sesión y cierre', async () => {
    const { cookie } = await h.admin();
    expect((await h.call('GET', '/auth/me', { cookie })).body).toEqual({ id: expect.any(String), role: 'OWNER', color: 0, name: 'Admin', photo: null, since: expect.any(String), preferences: USUAL });
    await h.call('POST', '/auth/logout', { cookie });
    expect((await h.call('GET', '/auth/me', { cookie })).status).toBe(401);
  });
  const login = async (code: string, ip?: string) => h.call('POST', '/auth/login', { body: { code }, ip });
  const inside = async (cookie: string) => (await h.call('GET', '/auth/me', { cookie })).status;
  it('cada código nuevo jubila al anterior y cierra las sesiones', async () => {
    const { id } = await addPerson(h.db, 'Dueño', 'OWNER'), first = await h.db.$transaction((tx) => giveCode(tx, id));
    expect(first).toMatch(/^([2-9A-HJKMNP-TV-Z]{4}-){2}[2-9A-HJKMNP-TV-Z]{4}$/);
    const entered = await login(first), cookie = h.cookieOf(entered.headers);
    expect([entered.status, await inside(cookie)]).toEqual([200, 200]);
    const second = await h.db.$transaction((tx) => giveCode(tx, id));
    expect([second === first, await h.db.user.count(), await inside(cookie), (await login(first)).status, (await login(second)).status]).toEqual([false, 1, 401, 401, 200]);
  });
  it('se puede escribir en minúscula, con espacios o sin guiones', async () => {
    await h.admin();
    for (const typed of ['prba-2345-wxyz', ' PRBA 2345 WXYZ ', 'prba2345wxyz']) expect((await login(typed)).status, typed).toBe(200);
  });
  it('desde el perfil pide el actual, da otro, saca a los demás equipos y sigue adentro en este', async () => {
    const { cookie } = await h.admin(), other = h.cookieOf((await login(CODE)).headers), change = (current: string) => h.call('POST', '/auth/code', { cookie, body: { current } });
    const wrong = await change('PRBA-2345-WXYA');
    expect([wrong.status, wrong.body.message, await inside(other)]).toEqual([401, 'Ese no es el código actual', 200]);
    const done = await change(CODE);
    expect([await inside(h.cookieOf(done.headers)), await inside(cookie), await inside(other)]).toEqual([200, 401, 401]);
    expect([(await login(CODE)).status, (await login(done.body.code)).status]).toEqual([401, 200]);
  });
  it('responde lo mismo con un código equivocado, uno mal escrito y sin ninguna cuenta', async () => {
    const none = await login(CODE); await h.admin();
    const answers = [none, await login('PRBA-2345-WXYA'), await login('x'), await login('')].map((r) => [r.status, r.body.message]);
    expect(new Set(answers.map(String))).toEqual(new Set(['401,Código incorrecto']));
  });
  it('limita los intentos de cada IP, y equivocarse a propósito no le cierra la puerta al dueño', async () => {
    await h.admin();
    const all = await Promise.all(Array.from({ length: 40 }, () => login('PRBA-2345-WXYA', '9.9.9.9')));
    expect(all.filter((r) => r.status === 429)).toHaveLength(30);
    expect((await login(CODE, '9.9.9.8')).status).toBe(200);
  });
  it('en el panel cada persona tiene su propio tope, aunque todo el equipo salga por la misma dirección', async () => {
    const { cookie } = await h.admin(), other = h.cookieOf((await login(CODE)).headers), left = async (session?: string) => Number((await h.call('GET', '/admin/tasks', { cookie: session, ip: '7.7.7.7' })).headers['x-ratelimit-remaining']);
    const start = await left(cookie); await left(cookie); await left(cookie);
    expect([await left(cookie), await left(other), await left()]).toEqual([start - 3, start, start]);
  });
  it('las lecturas del servidor web no gastan el límite por IP; todo lo demás sí', async () => {
    const limited = async (method: 'GET' | 'POST', url: string, key: string) => 'x-ratelimit-limit' in (await h.call(method, url, { headers: { 'x-web-key': key }, body: method === 'POST' ? {} : undefined })).headers;
    expect(await limited('GET', '/site', 'clave-del-servidor-web-123')).toBe(false);
    expect(await limited('GET', '/site', 'otra')).toBe(true);
    expect(await limited('POST', '/auth/login', 'clave-del-servidor-web-123')).toBe(true);
  });
  it('suspender expulsa de inmediato', async () => {
    const user = await h.admin();
    await h.db.user.update({ where: { id: user.id }, data: { status: 'SUSPENDED' } });
    expect((await h.call('GET', '/auth/me', { cookie: user.cookie })).status).toBe(401);
    expect((await login(CODE)).status).toBe(401);
  });
  it('no guarda tokens de sesión en claro', async () => {
    const { cookie } = await h.admin();
    expect((await h.db.session.findFirstOrThrow()).tokenHash).not.toBe(cookie.split('=')[1]);
  });
});

describe('perfil y personalización', () => {
  const me = async (cookie: string) => (await h.call('GET', '/auth/me', { cookie })).body;
  it('el nombre se cambia sin más', async () => {
    const { cookie } = await h.admin(), save = (name: string) => h.call('PUT', '/auth/profile', { cookie, body: { name } });
    expect((await save('  Ana  ')).body).toMatchObject({ name: 'Ana' });
    expect([(await save('')).status, (await me(cookie)).name]).toEqual([400, 'Ana']);
  });
  it('la foto se pone, se sirve solo a su dueño y se quita', async () => {
    const { cookie } = await h.admin(), jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(500)]).toString('base64');
    expect((await h.call('GET', '/auth/photo', { cookie })).status).toBe(404);
    for (const image of [Buffer.from('<svg/>').toString('base64'), 'no es base64', '/9j/' + 'A'.repeat(300_000)]) expect((await h.call('PUT', '/auth/photo', { cookie, body: { image } })).status).toBe(400);
    const { photo } = (await h.call('PUT', '/auth/photo', { cookie, body: { image: jpg } })).body;
    expect(photo).toMatch(/^\/auth\/photo\?v=\d+$/);
    const served = await h.call('GET', photo, { cookie });
    expect([served.status, served.headers['content-type'], served.headers['cache-control']]).toEqual([200, 'image/jpeg', 'private, max-age=31536000, immutable']);
    for (const [method, path] of [['GET', photo], ['PUT', '/auth/photo'], ['DELETE', '/auth/photo'], ['PUT', '/auth/profile'], ['PUT', '/auth/preferences']] as const) expect((await h.call(method, path)).status).toBe(401);
    expect((await h.call('DELETE', '/auth/photo', { cookie })).body.photo).toBeNull();
  });
  it('los gustos se guardan enteros y lo que falte o ya no exista vuelve a lo de siempre', async () => {
    const { cookie } = await h.admin(), save = (body: object) => h.call('PUT', '/auth/preferences', { cookie, body });
    const mine = { ...USUAL, theme: 'dark', accent: 'violeta', menu: ['productos', 'productos', 'sesiones'], menuHidden: ['carga'], calendar: 'semana' };
    expect((await save(mine)).status).toBe(200);
    expect((await me(cookie)).preferences).toEqual({ ...mine, menu: ['productos', 'sesiones', 'soporte', 'consultas', 'aspirantes', 'referidos', 'categorias', 'carga', 'capacitaciones'] });
    for (const wrong of [{ theme: 'rosa' }, { menu: ['equipo'] }, { start: 'https://malo.test' }]) expect((await save({ ...USUAL, ...wrong })).status).toBe(400);
    await h.db.user.updateMany({ data: { preferences: { theme: 'dark', accent: 'ya-no-existe', menu: 'roto' } } });
    expect((await me(cookie)).preferences).toEqual({ ...USUAL, theme: 'dark' });
  });
});
