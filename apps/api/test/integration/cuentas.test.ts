import { randomUUID } from 'node:crypto';
import { USUAL } from '@athenea/contracts';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { accessLink } from '../../src/modules/identity/index.js';
import { PASSWORD, startApp, type Harness } from './harness.js';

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
    expect((await h.call('GET', '/auth/me', { cookie })).body).toEqual({ id: expect.any(String), name: 'Admin', email: 'admin@test.co', photo: null, since: expect.any(String), preferences: USUAL });
    await h.call('POST', '/auth/logout', { cookie });
    expect((await h.call('GET', '/auth/me', { cookie })).status).toBe(401);
  });
  it('el panel es de una persona: el comando le da su enlace y no abre otra cuenta', async () => {
    const token = await accessLink(h.db, 'dueno@test.co');
    expect((await h.call('POST', '/auth/reset-password', { body: { token, password: 'mi-clave-propia' } })).status).toBe(204);
    expect((await h.call('POST', '/auth/login', { body: { email: 'Dueno@Test.co', password: 'mi-clave-propia' } })).status).toBe(200);
    await expect(accessLink(h.db, 'otro@test.co')).rejects.toThrow('dueno@test.co');
    expect(await h.db.user.count()).toBe(1);
  });
  it('cambia su contraseña con la actual, sale de los demás equipos y sigue adentro en este', async () => {
    const { cookie, email } = await h.admin(), other = h.cookieOf((await h.call('POST', '/auth/login', { body: { email, password: PASSWORD } })).headers);
    const change = (current: string) => h.call('POST', '/auth/password', { cookie, body: { current, password: 'otra-clave-nueva' } });
    expect((await change('no-es-esa')).body.message).toBe('La contraseña actual no coincide');
    const done = await change(PASSWORD);
    expect(done.status).toBe(204);
    const inside = async (c: string) => (await h.call('GET', '/auth/me', { cookie: c })).status;
    expect([await inside(h.cookieOf(done.headers)), await inside(cookie), await inside(other)]).toEqual([200, 401, 401]);
  });
  it('bloquea tras 10 fallos y responde igual si el correo no existe', async () => {
    await h.admin('a@test.co');
    const login = (email: string, password: string) => h.call('POST', '/auth/login', { body: { email, password } });
    expect((await login('a@test.co', 'mala')).body).toEqual((await login('nadie@test.co', 'mala')).body);
    for (let i = 0; i < 9; i++) await login('a@test.co', 'mala');
    expect((await login('a@test.co', PASSWORD)).status).toBe(429);
  });
  it('limita los intentos por IP', async () => {
    const all = await Promise.all(Array.from({ length: 35 }, (_, i) => h.call('POST', '/auth/login', { body: { email: `x${i}@test.co`, password: 'x' } })));
    expect(all.filter((r) => r.status === 429)).toHaveLength(5);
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
    expect((await h.call('POST', '/auth/login', { body: { email: user.email, password: PASSWORD } })).status).toBe(403);
  });
  it('el enlace de recuperación sirve una vez y cierra las sesiones', async () => {
    const user = await h.admin(), token = await accessLink(h.db, user.email);
    const reset = () => h.call('POST', '/auth/reset-password', { body: { token, password: 'otra-clave-nueva' } });
    expect((await Promise.all([reset(), reset(), reset()])).map((r) => r.status).sort()).toEqual([204, 401, 401]);
    expect((await h.call('GET', '/auth/me', { cookie: user.cookie })).status).toBe(401);
    expect((await h.call('POST', '/auth/login', { body: { email: user.email, password: 'otra-clave-nueva' } })).status).toBe(200);
  });
  it('no guarda tokens de sesión en claro', async () => {
    const { cookie } = await h.admin('otro@test.co');
    expect((await h.db.session.findFirstOrThrow()).tokenHash).not.toBe(cookie.split('=')[1]);
  });
});

describe('perfil y personalización', () => {
  const me = async (cookie: string) => (await h.call('GET', '/auth/me', { cookie })).body;
  it('el nombre se cambia sin más; el correo pide la contraseña y desde ahí se entra con él', async () => {
    const { cookie, email } = await h.admin(), save = (body: object) => h.call('PUT', '/auth/profile', { cookie, body });
    expect((await save({ name: '  Ana  ', email })).body).toMatchObject({ name: 'Ana', email });
    expect((await save({ name: 'Ana', email: 'nuevo@test.co' })).body.message).toBe('La contraseña actual no coincide');
    expect((await save({ name: 'Ana', email: 'nuevo@test.co', current: 'no-es-esa' })).status).toBe(401);
    expect((await save({ name: '', email })).status).toBe(400);
    expect((await save({ name: 'Ana', email: 'Nuevo@Test.co', current: PASSWORD })).status).toBe(200);
    expect((await me(cookie)).email).toBe('nuevo@test.co');
    const login = async (e: string) => (await h.call('POST', '/auth/login', { body: { email: e, password: PASSWORD } })).status;
    expect([await login(email), await login('nuevo@test.co')]).toEqual([401, 200]);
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
    expect((await me(cookie)).preferences).toEqual({ ...mine, menu: ['productos', 'sesiones', 'consultas', 'aspirantes', 'referidos', 'categorias', 'carga', 'capacitaciones'] });
    for (const wrong of [{ theme: 'rosa' }, { menu: ['equipo'] }, { start: 'https://malo.test' }]) expect((await save({ ...USUAL, ...wrong })).status).toBe(400);
    await h.db.user.updateMany({ data: { preferences: { theme: 'dark', accent: 'ya-no-existe', menu: 'roto' } } });
    expect((await me(cookie)).preferences).toEqual({ ...USUAL, theme: 'dark' });
  });
});
