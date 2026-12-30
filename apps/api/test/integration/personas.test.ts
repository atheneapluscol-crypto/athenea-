import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hashCode } from '../../src/modules/identity/index.js';
import { CODE, startApp, type Harness } from './harness.js';

let h: Harness, owner: string;
beforeAll(async () => { h = await startApp(); });
afterAll(() => h.app.close());
beforeEach(async () => { await h.reset(); owner = (await h.admin()).cookie; });

const enter = async (code: string) => { const r = await h.call('POST', '/auth/login', { body: { code } }); return { status: r.status, cookie: h.cookieOf(r.headers), user: r.body }; };
const add = async (name: string, cookie = owner) => h.call('POST', '/admin/people', { cookie, body: { name } });
const me = async (cookie: string) => (await h.call('GET', '/auth/me', { cookie })).status;

describe('personas', () => {
  it('con solo el nombre sale un código, y con ese código entra esa persona y no otra', async () => {
    const [ana, luis] = [(await add('  Ana ')).body, (await add('Luis')).body];
    expect(ana.code).toMatch(/^[2-9A-Z]{4}(-[2-9A-Z]{4}){2}$/);
    expect(ana.person).toMatchObject({ name: 'Ana', role: 'MEMBER', codeStart: ana.code.slice(0, 4) });
    expect([(await enter(ana.code)).user.name, (await enter(luis.code)).user.name, (await enter(CODE)).user.name]).toEqual(['Ana', 'Luis', 'Admin']);
    const people = (await h.call('GET', '/admin/people', { cookie: owner })).body;
    expect(people.map((p: { name: string }) => p.name)).toEqual(['Admin', 'Ana', 'Luis']);
    expect(new Set(people.map((p: { color: number }) => p.color)).size).toBe(3);
    // El código entero no queda en ninguna parte: ni en la lista ni en la base
    const kept = JSON.stringify([people, await h.db.user.findMany()]);
    expect(kept).not.toContain(ana.code); expect(kept).not.toContain(ana.code.replaceAll('-', ''));
  });
  it('quien ayuda trabaja en todo, pero no crea, ni cambia códigos, ni quita a nadie', async () => {
    const ana = (await add('Ana')).body, luis = (await add('Luis')).body.person.id, { cookie } = await enter(ana.code);
    expect((await h.call('GET', '/admin/catalog/products', { cookie })).status).toBe(200);
    // Ni ve cómo empieza el código de los demás
    const starts = async (as: string) => (await h.call('GET', '/admin/people', { cookie: as })).body.map((p: { codeStart: string | null }) => Boolean(p.codeStart));
    expect([await starts(cookie), await starts(owner)]).toEqual([[false, false, false], [true, true, true]]);
    expect((await h.call('POST', '/admin/catalog/categories', { cookie, body: { name: 'NUEVA' } })).status).toBe(201);
    expect([(await add('Otro', cookie)).status, (await h.call('POST', `/admin/people/${luis}/code`, { cookie })).status, (await h.call('DELETE', `/admin/people/${luis}`, { cookie })).status]).toEqual([403, 403, 403]);
    expect(await h.db.user.count()).toBe(3);
  });
  it('quien desarrolla también puede, y a él y al dueño nadie los quita ni les cambia el código', async () => {
    const dev = await h.db.user.create({ data: { name: 'Dev', role: 'DEVELOPER', codeStart: 'DVDV', passwordHash: await hashCode('DVDV2345WXYZ') } });
    const { cookie } = await enter('DVDV-2345-WXYZ'), boss = (await h.db.user.findFirstOrThrow({ where: { role: 'OWNER' } })).id;
    expect((await add('Ana', cookie)).status).toBe(201);
    for (const id of [dev.id, boss]) for (const who of [cookie, owner]) expect([(await h.call('POST', `/admin/people/${id}/code`, { cookie: who })).status, (await h.call('DELETE', `/admin/people/${id}`, { cookie: who })).status]).toEqual([403, 403]);
  });
  it('quitar a uno, o darle otro código, lo saca solo a él', async () => {
    const ana = (await add('Ana')).body, luis = (await add('Luis')).body, a = await enter(ana.code), l = await enter(luis.code);
    const again = (await h.call('POST', `/admin/people/${luis.person.id}/code`, { cookie: owner })).body;
    expect([await me(a.cookie), await me(l.cookie), await me(owner), (await enter(luis.code)).status, (await enter(again.code)).status]).toEqual([200, 401, 200, 401, 200]);
    expect((await h.call('DELETE', `/admin/people/${ana.person.id}`, { cookie: owner })).status).toBe(204);
    expect([await me(a.cookie), await me(owner), (await enter(ana.code)).status]).toEqual([401, 200, 401]);
    expect((await h.call('DELETE', `/admin/people/${ana.person.id}`, { cookie: owner })).status).toBe(404);
  });
  it('si le cambian el código mientras entra con el anterior, no entra', async () => {
    const ana = (await add('Ana')).body, { passwordHash } = await h.db.user.findUniqueOrThrow({ where: { id: ana.person.id } });
    let entering!: ReturnType<typeof enter>;
    await h.db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: ana.person.id }, data: { passwordHash: `${passwordHash}-otro` } });
      entering = enter(ana.code);
      // Ya comprobó el código de antes y la base lo tiene esperando: el cambio todavía no termina
      for (let waiting = 0; !waiting; ) [{ waiting }] = await tx.$queryRaw<[{ waiting: number }]>`SELECT count(*)::int AS waiting FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`;
    }, { timeout: 15_000 });
    expect([(await entering).status, await h.db.session.count({ where: { userId: ana.person.id } })]).toEqual([401, 0]);
  });
  it('dos cambios del propio código a la vez: vale uno solo, y es el que se mostró', async () => {
    const both = await Promise.all([1, 2].map(() => h.call('POST', '/auth/code', { cookie: owner, body: { current: CODE } })));
    expect(both.map((r) => r.status).toSorted()).toEqual([200, 401]);
    expect((await enter(both.find((r) => r.status === 200)!.body.code)).status).toBe(200);
  });
  it('por muchas que se creen a la vez, no pasan del tope', async () => {
    await h.db.user.createMany({ data: Array.from({ length: 47 }, (_, i) => ({ name: `P${i}`, passwordHash: '' })) });
    const made = await Promise.all(Array.from({ length: 6 }, (_, i) => add(`Nueva ${i}`)));
    expect([made.filter((r) => r.status === 201).length, await h.db.user.count()]).toEqual([2, 50]);
  });
  it('cambiar el propio código no saca a los demás', async () => {
    const ana = await enter((await add('Ana')).body.code);
    const mine = await h.call('POST', '/auth/code', { cookie: owner, body: { current: CODE } });
    expect([mine.status, await me(ana.cookie), await me(owner), (await enter(mine.body.code)).user.name]).toEqual([200, 200, 401, 'Admin']);
  });
  it('un código anterior a esto, sin sus primeros signos anotados, sigue sirviendo y queda anotado al entrar', async () => {
    await h.db.user.updateMany({ data: { codeStart: null } });
    await add('Ana');
    expect((await enter(CODE)).status).toBe(200);
    expect((await h.db.user.findFirstOrThrow({ where: { role: 'OWNER' } })).codeStart).toBe(CODE.slice(0, 4));
    // Y si otra persona ya empieza igual, entra lo mismo
    await h.db.user.updateMany({ where: { role: 'OWNER' }, data: { codeStart: null } }); await h.db.user.updateMany({ where: { name: 'Ana' }, data: { codeStart: CODE.slice(0, 4) } });
    expect((await Promise.all([enter(CODE), enter(CODE)])).map((r) => [r.status, r.user.name])).toEqual([[200, 'Admin'], [200, 'Admin']]);
  });
  it('la foto de los demás se ve con sesión, y sin ella no', async () => {
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300)]).toString('base64');
    await h.call('PUT', '/auth/photo', { cookie: owner, body: { image: jpg } });
    const { cookie } = await enter((await add('Ana')).body.code), [{ photo }] = (await h.call('GET', '/admin/people', { cookie })).body;
    expect(photo).toMatch(/^\/admin\/people\/[\w-]+\/photo\?v=\d+$/);
    expect([(await h.call('GET', photo, { cookie })).headers['content-type'], (await h.call('GET', photo)).status]).toEqual(['image/jpeg', 401]);
  });
});

describe('dos personas en el mismo producto', () => {
  it('quien guarda sobre algo que otro cambió no lo borra: se le avisa quién fue', async () => {
    const { product } = await h.catalog(), ana = await enter((await add('Ana')).body.code), url = `/admin/catalog/products/${product.id}`;
    const { name, categoryId, variants, updatedAt } = product;
    const save = (cookie: string, over: object) => h.call('PUT', url, { cookie, body: { name, categoryId, variants, seen: updatedAt, ...over } });
    const first = await save(ana.cookie, { name: 'DE ANA' });
    expect([first.status, first.body.updatedBy]).toEqual([200, 'Ana']);
    const late = await save(owner, { name: 'DEL DUEÑO' });
    expect([late.status, late.body.message]).toEqual([409, 'Ana guardó este producto mientras lo editabas']);
    expect((await h.call('GET', url, { cookie: owner })).body.name).toBe('DE ANA');
    expect((await save(owner, { name: 'DEL DUEÑO', seen: first.body.updatedAt })).status).toBe(200);
  });
  it('dos que guardan en el mismo instante: entra uno solo', async () => {
    const { product, admin } = await h.catalog(), { name, categoryId, variants, updatedAt } = product;
    const all = await Promise.all(Array.from({ length: 12 }, (_, i) => h.call('PUT', `/admin/catalog/products/${product.id}`, { cookie: admin.cookie, body: { name: `${name} ${i}`, categoryId, variants, seen: updatedAt } })));
    expect(all.filter((r) => r.status === 200)).toHaveLength(1);
    expect(all.filter((r) => r.status === 409)).toHaveLength(11);
  });
  it('un cambio en lote también cuenta como un cambio', async () => {
    const { product, admin } = await h.catalog(), { name, categoryId, variants, updatedAt } = product;
    await h.call('PATCH', '/admin/catalog/products', { cookie: admin.cookie, body: { ids: [product.id], priceChangePercent: 10 } });
    expect((await h.call('PUT', `/admin/catalog/products/${product.id}`, { cookie: admin.cookie, body: { name, categoryId, variants, seen: updatedAt } })).status).toBe(409);
  });
  it('se marca revisado con quién fue, sin que cuente como un cambio, y la lista de lo que falta baja', async () => {
    const { product, admin } = await h.catalog(), url = `/admin/catalog/products/${product.id}`, pending = async () => (await h.call('GET', '/admin/catalog/products?issue=no_review', { cookie: admin.cookie })).body.total;
    expect(await pending()).toBe(1);
    const done = (await h.call('PUT', `${url}/review`, { cookie: admin.cookie, body: { reviewed: true } })).body;
    expect(done).toMatchObject({ reviewedBy: 'Admin', reviewedAt: expect.any(String), updatedAt: product.updatedAt });
    expect(await pending()).toBe(0);
    expect((await h.call('PUT', `${url}/review`, { cookie: admin.cookie, body: { reviewed: false } })).body).toMatchObject({ reviewedBy: null, reviewedAt: null });
    const { name, categoryId, variants } = product;
    expect((await h.call('PUT', url, { cookie: admin.cookie, body: { name, categoryId, variants, reviewed: true } })).body.reviewedBy).toBe('Admin');
  });
  it('la página pública no dice quién trabaja en la empresa', async () => {
    const { product, admin } = await h.catalog();
    await h.call('PUT', `/admin/catalog/products/${product.id}/review`, { cookie: admin.cookie, body: { reviewed: true } });
    for (const url of [`/catalog/products/${product.slug}`, '/catalog/products']) expect((await h.call('GET', url)).raw.toString()).not.toMatch(/reviewed|updatedBy|Admin/);
  });
});
