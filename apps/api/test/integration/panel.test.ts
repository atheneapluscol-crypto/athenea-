import { randomUUID } from 'node:crypto';
import { JOIN_QUESTIONS } from '@athenea/contracts';
import { CONTENT } from '@athenea/contracts/contenido';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startApp, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => { h = await startApp(); });
afterAll(() => h.app.close());
beforeEach(() => h.reset());

describe('sesiones en línea', () => {
  const session = { title: 'Cómo vender streaming', startsAt: '2099-01-07T19:00:00-05:00', minutes: 60, joinUrl: 'https://meet.google.com/abc-defg-hij' };

  it('el dueño la programa y aparece sin cuenta; repetirla crea una por semana a la misma hora', async () => {
    const { cookie } = await h.admin();
    expect((await h.call('GET', '/training/live')).body).toEqual([]);
    expect((await h.call('POST', '/admin/training/live', { cookie, body: { ...session, weeks: 3 } })).body).toHaveLength(3);
    const list = (await h.call('GET', '/training/live')).body;
    expect(list.map((s: { startsAt: string }) => s.startsAt)).toEqual(['2099-01-08T00:00:00.000Z', '2099-01-15T00:00:00.000Z', '2099-01-22T00:00:00.000Z']);
    expect(list[0]).toMatchObject({ title: session.title, minutes: 60, joinUrl: session.joinUrl, host: null });
    expect((await h.call('PUT', `/admin/training/live/${list[0].id}`, { cookie, body: { ...session, title: 'Nuevo título' } })).status).toBe(200);
    expect((await h.call('DELETE', `/admin/training/live/${list[1].id}`, { cookie })).status).toBe(204);
    expect((await h.call('GET', '/training/live')).body.map((s: { title: string }) => s.title)).toEqual(['Nuevo título', session.title]);
  });

  it('las de una serie se cambian o se borran juntas, solo de ahí en adelante', async () => {
    const { cookie } = await h.admin(), all = async () => (await h.call('GET', '/admin/training/live', { cookie })).body as { id: string; title: string; startsAt: string; joinUrl: string }[];
    await h.call('POST', '/admin/training/live', { cookie, body: { ...session, joinUrl: null, weeks: 4 } });
    await h.call('POST', '/admin/training/live', { cookie, body: { ...session, title: 'Otra', startsAt: '2099-01-20T10:00:00-05:00' } });
    const second = (await all())[1]!;
    // Un día y media hora más tarde, con enlace: las dos que siguen se corren igual; la primera y la de otra serie, no
    expect((await h.call('PUT', `/admin/training/live/${second.id}`, { cookie, body: { ...session, title: 'Nueva', startsAt: '2099-01-15T19:30:00-05:00', following: true } })).status).toBe(200);
    expect((await all()).map((s) => [s.title, s.startsAt.slice(0, 16), Boolean(s.joinUrl)])).toEqual([
      [session.title, '2099-01-08T00:00', false], ['Nueva', '2099-01-16T00:30', true], ['Otra', '2099-01-20T15:00', true], ['Nueva', '2099-01-23T00:30', true], ['Nueva', '2099-01-30T00:30', true],
    ]);
    expect((await h.call('GET', '/training/live')).body[0]).not.toHaveProperty('seriesId');
    // Sin pedirlo, cambia solo esa
    await h.call('PUT', `/admin/training/live/${second.id}`, { cookie, body: { ...session, title: 'Sola', startsAt: second.startsAt } });
    expect((await all()).filter((s) => s.title === 'Sola')).toHaveLength(1);
    expect((await h.call('DELETE', `/admin/training/live/${second.id}?following=true`, { cookie })).status).toBe(204);
    expect((await all()).map((s) => s.title)).toEqual([session.title, 'Otra']);
    expect((await h.call('PUT', `/admin/training/live/${second.id}`, { cookie, body: session })).status).toBe(404);
  });

  it('lo muy viejo sale de la página pero no del panel, y valida la fecha y el enlace', async () => {
    const { cookie } = await h.admin(), day = 86_400_000, at = (days: number) => new Date(Date.now() + days * day).toISOString();
    for (const [title, days] of [['ayer', -2], ['vieja', -60], ['luego', 9], ['pronto', 1]] as const) await h.call('POST', '/admin/training/live', { cookie, body: { ...session, title, startsAt: at(days) } });
    const names = (rows: { title: string }[]) => rows.map((s) => s.title);
    expect(names((await h.call('GET', '/training/live')).body)).toEqual(['ayer', 'pronto', 'luego']);
    expect(names((await h.call('GET', '/admin/training/live', { cookie })).body)).toEqual(['pronto', 'luego', 'ayer', 'vieja']);
    for (const bad of [{ startsAt: 'mañana' }, { startsAt: '2099-01-07T19:00' }, { joinUrl: 'javascript:alert(1)' }, { minutes: 0 }, { weeks: 99 }]) expect((await h.call('POST', '/admin/training/live', { cookie, body: { ...session, ...bad } })).status).toBe(400);
  });
});

describe('pendientes', () => {
  it('se anotan, se mueven, se marcan y se borran; solo el equipo los ve', async () => {
    const { cookie } = await h.admin(), list = async () => (await h.call('GET', '/admin/tasks', { cookie })).body;
    const task = (await h.call('POST', '/admin/tasks', { cookie, body: { title: ' Preparar diapositivas ', day: '2099-01-07' } })).body;
    expect(task).toMatchObject({ title: 'Preparar diapositivas', day: '2099-01-07', time: null, done: false });
    await h.call('POST', '/admin/tasks', { cookie, body: { title: 'Antes', day: '2020-01-01', time: '09:30' } });
    await h.call('POST', '/admin/tasks', { cookie, body: { title: 'Hecho hace años', day: '2020-01-01', done: true } });
    expect((await list()).map((t: { title: string }) => t.title)).toEqual(['Antes', 'Preparar diapositivas']);
    expect((await h.call('PUT', `/admin/tasks/${task.id}`, { cookie, body: { ...task, day: '2099-01-09', time: '15:00', done: true } })).body).toMatchObject({ day: '2099-01-09', time: '15:00', done: true });
    for (const bad of [{ title: '' }, { day: '2099-02-31' }, { day: 'mañana' }, { time: '25:00' }]) expect((await h.call('POST', '/admin/tasks', { cookie, body: { title: 'x', day: '2099-01-07', ...bad } })).status).toBe(400);
    expect((await h.call('GET', '/admin/tasks')).status).toBe(401);
    expect((await h.call('DELETE', `/admin/tasks/${task.id}`, { cookie })).status).toBe(204);
    expect(await list()).toHaveLength(1);
  });
  it('llega hasta donde se alcanzan a mostrar todos: ninguno queda guardado sin verse', async () => {
    const { cookie } = await h.admin(), add = async (body: object = {}) => (await h.call('POST', '/admin/tasks', { cookie, body: { title: 'x', day: '2099-01-07', ...body } })).status;
    await h.db.task.createMany({ data: Array.from({ length: 499 }, () => ({ title: 'x', day: '2020-01-01' })) });
    // También si llegan a la vez
    expect((await Promise.all([add(), add(), add()])).toSorted()).toEqual([201, 409, 409]);
    expect(await add({ done: true })).toBe(201);
    // Volver a abrir uno hecho también ocupa lugar; cambiar uno que ya estaba abierto, no
    const change = async (was: boolean) => { const { id } = await h.db.task.findFirstOrThrow({ where: { done: was } }); const { status } = await h.call('PUT', `/admin/tasks/${id}`, { cookie, body: { title: 'y', day: '2099-01-08', done: false } }); return [status, (await h.db.task.findUniqueOrThrow({ where: { id } })).done]; };
    expect([await change(true), await change(false)]).toEqual([[409, true], [200, false]]);
  });
});

describe('referidos', () => {
  const referral = { referrerName: 'Ana', referrerPhone: '300 111 2233', name: 'Luis', phone: '+57 310 222 3344', city: 'Cali', consent: true };

  it('se registra sin cuenta, y repetirlo a la vez no crea otro', async () => {
    const sent = await Promise.all(Array.from({ length: 8 }, () => h.call('POST', '/referrals', { body: referral })));
    expect(new Set(sent.map((r) => r.status))).toEqual(new Set([201]));
    expect(new Set(sent.map((r) => r.body.code)).size).toBe(1);
    expect(sent.filter((r) => !r.body.already)).toHaveLength(1);
    expect(sent[0]!.body.message).toBe(`Hola ATHENEA+, soy Ana. Registré a Luis como referido (código ${sent[0]!.body.code}).`);
    expect(await h.db.referral.count()).toBe(1);
    // Con los dos números no se averigua cómo se llaman: el mensaje dice lo que se acaba de escribir
    const again = (await h.call('POST', '/referrals', { body: { ...referral, referrerName: 'X', name: 'Y' } })).body;
    expect(again).toMatchObject({ code: sent[0]!.body.code, already: true });
    expect(JSON.stringify(again)).not.toMatch(/Ana|Luis/);
  });

  it('exige permiso y teléfonos válidos y distintos', async () => {
    for (const bad of [{ consent: false }, { consent: undefined }, { phone: '123' }, { phone: referral.referrerPhone }, { name: ' ' }]) expect((await h.call('POST', '/referrals', { body: { ...referral, ...bad } })).status).toBe(400);
    expect(await h.db.referral.count()).toBe(0);
  });

  it('el dueño ve quién registró primero a la misma persona, la busca, la avanza y la borra', async () => {
    const { cookie } = await h.admin();
    const first = (await h.call('POST', '/referrals', { body: referral })).body;
    const second = (await h.call('POST', '/referrals', { body: { ...referral, referrerName: 'Beto', referrerPhone: '3009998877' } })).body;
    // A quien registra no se le cuenta que ya estaba: es un dato de otra persona
    expect(second.already).toBe(false);
    const list = (await h.call('GET', '/admin/referrals', { cookie })).body;
    expect(list.items.map((r: { code: string; first: { referrerName: string } | null }) => [r.code, r.first?.referrerName ?? null])).toEqual([[second.code, 'Ana'], [first.code, null]]);
    expect((await h.call('GET', `/admin/referrals?q=${encodeURIComponent('310 222')}`, { cookie })).body.total).toBe(2);
    expect((await h.call('GET', '/admin/referrals?q=beto', { cookie })).body.total).toBe(1);
    expect((await h.call('PATCH', `/admin/referrals/${list.items[0].id}`, { cookie, body: { status: 'JOINED' } })).status).toBe(200);
    expect((await h.call('GET', '/admin/referrals?status=JOINED', { cookie })).body).toMatchObject({ total: 1, counts: { NEW: 1, JOINED: 1 } });
    expect((await h.call('GET', '/admin/dashboard', { cookie })).body.referrals.NEW).toBe(1);
    expect((await h.call('DELETE', `/admin/referrals/${list.items[1].id}`, { cookie })).status).toBe(204);
    expect(await h.db.referral.count()).toBe(1);
  });
});

describe('panel', () => {
  it('lo que se guarda deja rastro, y lo que no se pudo guardar no', async () => {
    const { cookie } = await h.admin(), category = { name: 'Feliz 2027' };
    expect((await h.call('POST', '/admin/catalog/categories', { cookie, body: category })).status).toBe(201);
    expect((await h.call('POST', '/admin/catalog/categories', { cookie, body: { name: '' } })).status).toBe(400);
    const items = await h.db.auditLog.findMany();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ method: 'POST', path: '/admin/catalog/categories', fields: ['name'] });
    expect(items[0]).toMatchObject({ action: 'created', kind: 'category', subject: 'Feliz 2027' });
  });
  it('resume el negocio y guarda lo que se sube', async () => {
    const PNG = Buffer.from('\x89PNG\r\n', 'latin1');
    const { admin } = await h.catalog();
    expect((await h.call('GET', '/admin/dashboard', admin)).body).toMatchObject({ products: { ACTIVE: 1, noImage: 1, noPrice: 0 } });
    const up = (type: string, content: Buffer | string = PNG, cookie = admin.cookie) => h.upload('/admin/media/uploads', cookie, '../../foto.html', content, type);
    const { url } = (await up('image/png')).body as { url: string };
    // El nombre lo ponemos nosotros: el del archivo no dice dónde se guarda ni qué es
    expect(url).toMatch(/^https:\/\/web\.test\/media\/media\/[0-9a-f-]{36}\.png$/);
    const kept = await h.app.inject(new URL(url).pathname);
    expect([kept.statusCode, kept.rawPayload, kept.headers['content-type'], kept.headers['x-content-type-options']]).toEqual([200, PNG, 'image/png', 'nosniff']);
    for (const [type, content] of [['text/html', 'x'], ['image/svg+xml', 'x'], ['image/png', ''], ['image/png', Buffer.alloc(10 * 1024 * 1024 + 1)],
      // Lo que dice ser no basta: se mira lo que trae
      ['image/png', '<script>alert(1)</script>'], ['image/jpeg', PNG], ['application/pdf', PNG]] as const) expect((await up(type, content)).status, type).toBe(400);
    // Un AVIF puede decir que lo es en la segunda marca; una foto de iPhone sin convertir (HEIC) no lo dice en ninguna
    expect(await Promise.all(['avifmif1', 'avioavif', 'mif1avif', 'heicmif1'].map(async (marks) => (await up('image/avif', Buffer.from(`\0\0\0\x18ftyp${marks.slice(0, 4)}\0\0\0\0${marks}`, 'latin1'))).status))).toEqual([200, 200, 200, 400]);
    expect((await up('image/png', 'x', '')).status).toBe(401);
    expect((await h.call('POST', '/admin/media/uploads', { ...admin, body: { contentType: 'image/png', size: 5 } })).status).toBe(400);
  });
  it('salud', async () => expect((await h.call('GET', '/health/ready')).body).toEqual({ database: true, redis: true }));
});

describe('aspirantes', () => {
  const answers = { ganancia: 'De lo que cobro de más', pago: 'A fin de mes', credito: 'Nada' };
  const ana = { answers, name: 'Ana Ruiz', phone: '300 111 2233', document: '1.234.567.890', consent: true };
  const join = async (body: object) => (await h.call('POST', '/applicants', { body })).status;
  const initial = async (cookie: string) => {
    const course = (await h.call('POST', '/admin/training/courses', { cookie, body: { title: 'Empieza aquí', published: true, initial: true } })).body;
    const lesson = async (title: string) => (await h.call('POST', `/admin/training/courses/${course.id}/lessons`, { cookie, body: { title, body: 'x' } })).body.id as string;
    return [await lesson('Uno'), await lesson('Dos')] as const;
  };

  it('ve la capacitación y se registra; el dueño ve sus datos, lo que respondió y qué política aceptó', async () => {
    const { cookie } = await h.admin(), visitor = randomUUID();
    for (const id of await initial(cookie)) expect((await h.call('POST', `/training/lessons/${id}/visit`, { body: { visitor, done: true } })).status).toBe(204);
    expect(await join({ ...ana, visitor })).toBe(204);
    expect((await h.call('GET', '/admin/applicants', { cookie })).body).toMatchObject({ total: 1, counts: { NEW: 1 }, items: [{
      name: 'Ana Ruiz', phone: '573001112233', document: '1234567890', trained: true, policy: CONTENT.legal.version, first: null, referredBy: null,
      answers: JOIN_QUESTIONS.map((q) => ({ question: q.text, answer: answers[q.id], right: q.id !== 'pago' })),
    }] });
    expect((await h.call('GET', '/admin/dashboard', { cookie })).body.applicants.NEW).toBe(1);
  });

  it('sin haberla terminado también se registra, y queda anotado', async () => {
    const { cookie } = await h.admin(), [one, two] = await initial(cookie), [half, full] = [randomUUID(), randomUUID()];
    await h.call('POST', `/training/lessons/${one}/visit`, { body: { visitor: half, done: true } });
    // Abrirla sin terminarla no cuenta; el orden da igual
    await h.call('POST', `/training/lessons/${two}/visit`, { body: { visitor: half } });
    for (const id of [two, one]) await h.call('POST', `/training/lessons/${id}/visit`, { body: { visitor: full, done: true } });
    for (const [document, visitor] of [['111111', half], ['222222', full], ['333333', randomUUID()], ['444444', undefined]]) expect(await join({ ...ana, document, visitor })).toBe(204);
    expect(Object.fromEntries((await h.db.applicant.findMany()).map((a) => [a.document, a.trained]))).toEqual({ 111111: false, 222222: true, 333333: false, 444444: false });
  });

  it('quien ya se registró entra desde otro equipo con su cédula: se responde sí o no, y pocas veces por minuto', async () => {
    await join(ana);
    const known = async (document: unknown) => { const r = await h.call('POST', '/applicants/known', { body: { document } }); return r.status === 200 ? r.body : r.status; };
    expect(await known('1234567890')).toEqual({ registered: true });
    expect(await known('1.234.567.890')).toEqual({ registered: true });
    expect(await known('1234567891')).toEqual({ registered: false });
    for (const bad of ['', 'AB12345', '1234', null, 1234567890, ['1234567890'], "1' OR '1'='1"]) expect(await known(bad)).toBe(400);
    // Van diez en este minuto: ni siquiera con la correcta se sigue preguntando
    expect(await known('1234567890')).toBe(429);
  });

  it('repetirlo a la vez no crea otro', async () => {
    expect(new Set(await Promise.all(Array.from({ length: 8 }, () => join(ana))))).toEqual(new Set([204]));
    expect(await h.db.applicant.count()).toBe(1);
  });

  it('exige autorización, las respuestas, y un teléfono y una cédula que lo sean', async () => {
    for (const bad of [{ consent: false }, { consent: undefined }, { answers: undefined }, { answers: { ...answers, pago: 'Otra' } }, { answers: { pago: 'A fin de mes' } }, { phone: '123' }, { document: '1234' }, { document: 'AB123456' }, { document: '1'.repeat(13) }, { document: '' }, { name: ' ' }, { visitor: 'ana' }]) expect(await join({ ...ana, ...bad })).toBe(400);
    expect(await h.db.applicant.count()).toBe(0);
  });

  it('mil registros con el mismo teléfono no tapan el registro anterior de otra persona', async () => {
    const { cookie } = await h.admin(), data = { trained: false, policy: 'x' };
    await h.db.applicant.createMany({ data: Array.from({ length: 1_001 }, (_, i) => ({ ...data, name: 'Repetido', phone: '573000000000', document: String(10_000_000 + i), createdAt: new Date(i) })) });
    await h.db.applicant.createMany({ data: [['Ana', '573111111111', 1], ['Ana otra vez', '573222222222', 3], ['Repetido', '573000000000', 2]].map(([name, phone, at]) => ({ ...data, name: name as string, phone: phone as string, document: name === 'Repetido' ? '99999999' : '88888888', createdAt: new Date(Date.UTC(2026, 0, at as number)) })) });
    expect((await h.call('GET', '/admin/applicants?pageSize=2', { cookie })).body.items.map((a: { name: string; first: object }) => [a.name, a.first])).toEqual([['Ana otra vez', { name: 'Ana', createdAt: '2026-01-01T00:00:00.000Z' }], ['Repetido', { name: 'Repetido', createdAt: '1970-01-01T00:00:00.000Z' }]]);
  });

  it('el dueño lo busca, ve si ya se había registrado y quién lo presentó, lo avanza y lo borra', async () => {
    const { cookie } = await h.admin(), get = async (q = '') => (await h.call('GET', `/admin/applicants${q}`, { cookie })).body;
    await h.call('POST', '/referrals', { body: { referrerName: 'Beto', referrerPhone: '3009998877', name: 'Ana', phone: '3001112233', consent: true } });
    await join(ana); await join({ ...ana, name: 'Ana R', phone: '3105556677' });
    expect((await get()).items.map((a: { name: string; first: { name: string } | null; referredBy: string | null }) => [a.name, a.first?.name ?? null, a.referredBy])).toEqual([['Ana R', 'Ana Ruiz', null], ['Ana Ruiz', null, 'Beto']]);
    expect([(await get('?q=1.234.567')).total, (await get(`?q=${encodeURIComponent('310 555')}`)).total, (await get('?q=ruiz')).total, (await get('?q=nadie')).total]).toEqual([2, 1, 1, 0]);
    const { id } = (await get()).items[0];
    expect((await h.call('PATCH', `/admin/applicants/${id}`, { cookie, body: { status: 'CONTACTED' } })).status).toBe(200);
    expect(await get('?status=CONTACTED')).toMatchObject({ total: 1, counts: { NEW: 1, CONTACTED: 1 } });
    for (const method of ['GET', 'PATCH', 'DELETE'] as const) expect((await h.call(method, `/admin/applicants${method === 'GET' ? '' : `/${id}`}`, { body: method === 'PATCH' ? { status: 'JOINED' } : undefined })).status).toBe(401);
    expect((await h.call('DELETE', `/admin/applicants/${id}`, { cookie })).status).toBe(204);
    expect(await h.db.applicant.count()).toBe(1);
  });
});
