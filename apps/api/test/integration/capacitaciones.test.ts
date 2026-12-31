import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startApp, type Harness } from './harness.js';

let h: Harness;
beforeAll(async () => { h = await startApp(); });
afterAll(() => h.app.close());
beforeEach(() => h.reset());

describe('capacitaciones', () => {
  it('se ven completas sin cuenta; lo no publicado, no', async () => {
    const admin = await h.admin();
    const as = { cookie: admin.cookie };
    const course = (await h.call('POST', '/admin/training/courses', { ...as, body: { title: 'Cómo vender más', published: true } })).body;
    const add = async (title: string) => (await h.call('POST', `/admin/training/courses/${course.id}/lessons`, { ...as, body: { title, body: 'CONTENIDO', videoId: randomUUID(), durationSeconds: 60 } })).body;
    const [one, two] = [await add('Uno'), await add('Dos')];
    const outline = await h.call('GET', '/training/courses/como-vender-mas');
    expect(outline.body.lessons.map((l: { title: string }) => l.title)).toEqual(['Uno', 'Dos']);
    expect(JSON.stringify(outline.body)).not.toMatch(/CONTENIDO|videoId|videoUrl|token/);
    expect((await h.call('GET', '/training/courses')).body[0].lessons).toMatchObject([{ title: 'Uno', kind: 'video', durationSeconds: 60 }, { title: 'Dos', kind: 'video', durationSeconds: 60 }]);

    const lesson = await h.call('GET', `/training/lessons/${one.id}`);
    expect(lesson.body).toMatchObject({ body: 'CONTENIDO', videoUrl: expect.stringContaining('token=') });
    expect(lesson.headers['cache-control']).toBe('private, no-store');
    await h.call('PUT', `/admin/training/courses/${course.id}/lessons/order`, { ...as, body: { ids: [two.id, one.id] } });
    expect((await h.call('GET', '/training/courses/como-vender-mas')).body.lessons[0].title).toBe('Dos');
    await h.call('PUT', `/admin/training/courses/${course.id}`, { ...as, body: { title: 'x', published: false } });
    expect((await h.call('GET', `/training/lessons/${one.id}`)).status).toBe(404);
  });
  it('una lección es un video, de Bunny o YouTube, o una guía en PDF', async () => {
    const as = await h.admin();
    const course = (await h.call('POST', '/admin/training/courses', { ...as, body: { title: 'Biblioteca', published: true } })).body;
    const add = (body: object) => h.call('POST', `/admin/training/courses/${course.id}/lessons`, { ...as, body });
    const guide = (await add({ title: 'Guía de garantías', documentUrl: 'https://cdn.test/media/guia.pdf' })).body;
    const video = (await add({ title: 'Video', videoId: 'aqz-KE-bpKQ' })).body;
    expect((await add({ title: 'Malo', videoId: 'no es un video' })).status).toBe(400);
    expect((await add({ title: 'Malo', documentUrl: 'javascript:alert(1)' })).status).toBe(400);
    expect((await h.call('GET', '/training/courses/biblioteca')).body.lessons).toMatchObject([
      { title: 'Guía de garantías', kind: 'guide', thumbUrl: null, hasDocument: true }, { title: 'Video', kind: 'video', thumbUrl: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg' },
    ]);
    expect((await h.call('GET', `/training/lessons/${guide.id}`)).body).toMatchObject({ videoUrl: null, documentUrl: 'https://cdn.test/media/guia.pdf' });
    expect((await h.call('GET', `/training/lessons/${video.id}`)).body.videoUrl).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/aqz-KE-bpKQ/);
  });
  it('una guía interactiva se pone y se quita sin perder el PDF ni el texto', async () => {
    const as = await h.admin(), course = (await h.call('POST', '/admin/training/courses', { ...as, body: { title: 'Guías', published: true } })).body;
    const kept = { title: 'Viajes', documentUrl: 'https://cdn.test/media/viajes.pdf', body: 'PARA COTIZAR' };
    const { id } = (await h.call('POST', `/admin/training/courses/${course.id}/lessons`, { ...as, body: { ...kept, guide: 'viajes' } })).body;
    const save = (body: object) => h.call('PUT', `/admin/training/lessons/${id}`, { ...as, body: { ...kept, ...body } }), seen = async () => (await h.call('GET', '/training/courses/guias')).body.lessons[0].guide;
    expect([await seen(), (await save({})).status, await seen()]).toEqual(['viajes', 200, 'viajes']);
    expect([(await save({ guide: '../otra' })).status, (await save({ guide: null })).status, await seen()]).toEqual([400, 200, null]);
    expect((await h.call('GET', `/training/lessons/${id}`)).body).toMatchObject({ documentUrl: kept.documentUrl, body: kept.body });
  });
  it('la transcripción llega con el video, frase por frase, y no se borra al guardar otra cosa', async () => {
    const as = await h.admin(), course = (await h.call('POST', '/admin/training/courses', { ...as, body: { title: 'Vender', published: true } })).body;
    const video = { title: 'Video', videoId: randomUUID() }, said = async (id: string) => (await h.call('GET', `/training/lessons/${id}`)).body.transcript;
    const { id } = (await h.call('POST', `/admin/training/courses/${course.id}/lessons`, { ...as, body: { ...video, transcript: '0:00\nHola\n0:22\nBusca' } })).body;
    const save = (body: object) => h.call('PUT', `/admin/training/lessons/${id}`, { ...as, body: { ...video, ...body } });
    expect(await said(id)).toEqual([{ at: 0, text: 'Hola' }, { at: 22, text: 'Busca' }]);
    expect((await save({ title: 'Otro nombre' })).body).toMatchObject({ title: 'Otro nombre', transcript: '0:00 Hola\n0:22 Busca' });
    expect(await said(id)).toHaveLength(2);
    // En la lista no va: solo la pide quien abre el video
    const list = await h.call('GET', '/training/courses/vender');
    expect([list.status, list.body.lessons.length, JSON.stringify(list.body).includes('Busca')]).toEqual([200, 1, false]);
    expect([(await save({ transcript: 'sin tiempos' })).status, (await save({ transcript: '' })).status, await said(id)]).toEqual([400, 200, []]);
  });
});

describe('quién ve las capacitaciones y qué opina', () => {
  const setup = async (published = true) => {
    const as = await h.admin();
    const course = (await h.call('POST', '/admin/training/courses', { ...as, body: { title: 'Vender', published } })).body;
    const add = async (title: string) => (await h.call('POST', `/admin/training/courses/${course.id}/lessons`, { ...as, body: { title, body: 'x' } })).body.id as string;
    return { as, course, lessons: [await add('Uno'), await add('Dos')] as const, stats: async () => (await h.call('GET', '/admin/training/stats', as)).body };
  };
  const visit = (lesson: string, visitor: string, done = false) => h.call('POST', `/training/lessons/${lesson}/visit`, { body: { visitor, done } });

  it('cada persona cuenta una vez por pieza, y termina la capacitación cuando termina todas', async () => {
    const { course, lessons: [one, two], stats } = await setup(), [ana, luis] = [randomUUID(), randomUUID()];
    expect((await stats()).courses[course.id]).toMatchObject({ people: 0, finished: 0, answers: 0, score: null });
    // Terminar primero y volver a abrir después no borra que terminó
    for (const [lesson, who, done] of [[one, ana, false], [one, ana, true], [one, ana, false], [two, ana, true], [one, luis, false]] as const) expect((await visit(lesson, who, done)).status).toBe(204);
    expect(await stats()).toMatchObject({ people: 2, courses: { [course.id]: { people: 2, finished: 1, recent: 2, lessons: { [one]: { people: 2, finished: 1 }, [two]: { people: 1, finished: 1 } } } } });
    // Las llegadas simultáneas de la misma persona tampoco se duplican
    await Promise.all(Array.from({ length: 10 }, (_, i) => visit(two, luis, i % 2 === 0)));
    expect((await stats()).courses[course.id]).toMatchObject({ people: 2, lessons: { [two]: { people: 2, finished: 2 } } });
  });
  it('de algo sin publicar, borrado o mal pedido no cuenta nada', async () => {
    const { course, lessons: [one], stats } = await setup(false);
    expect((await visit(one, randomUUID())).status).toBe(204);
    expect((await visit(randomUUID(), randomUUID())).status).toBe(204);
    expect((await visit(one, 'ana')).status).toBe(400);
    expect((await stats()).courses[course.id].people).toBe(0);
    expect((await h.call('POST', `/training/courses/${course.id}/survey`, { body: { visitor: randomUUID(), answers: { sirvio: 5 } } })).status).toBe(404);
    for (const path of ['stats', `courses/${course.id}/survey`]) expect((await h.call('GET', `/admin/training/${path}`)).status).toBe(401);
  });
  it('la encuesta nace lista, se responde una vez por persona y el dueño ve los resultados', async () => {
    const { as, course, stats } = await setup(), ana = randomUUID();
    const answer = (visitor: string, answers: object) => h.call('POST', `/training/courses/${course.id}/survey`, { body: { visitor, answers } });
    expect((await h.call('GET', '/training/courses/vender')).body.survey.map((q: { id: string }) => q.id)).toEqual(['sirvio', 'listo', 'falto']);
    expect((await answer(ana, { sirvio: 2 })).status).toBe(204);
    expect((await answer(ana, { sirvio: 5, listo: 'Todavía no', falto: '  Los precios ', otra: 'x' })).status).toBe(204);
    expect((await answer(randomUUID(), { sirvio: 4, listo: 'Una opción inventada' })).status).toBe(204);
    for (const bad of [{}, { otra: 'x' }, { sirvio: 9 }, { listo: 5 }, { constructor: 'x' }, { falto: '' }]) expect((await answer(randomUUID(), bad)).status).toBe(400);
    const { body } = await h.call('GET', `/admin/training/courses/${course.id}/survey`, as);
    expect(body).toMatchObject({ total: 2, questions: { sirvio: { counts: { 4: 1, 5: 1 } }, listo: { counts: { 'Todavía no': 1 } }, falto: { written: 1, texts: [{ text: 'Los precios' }] } } });
    expect((await stats()).courses[course.id]).toMatchObject({ answers: 2, score: 4.5 });
  });
  it('las preguntas no se cambian desde el panel', async () => {
    const { as, course } = await setup();
    expect((await h.call('PUT', `/admin/training/courses/${course.id}`, { ...as, body: { title: 'Vender', published: true, survey: [] } })).status).toBe(200);
    expect((await h.call('GET', '/training/courses/vender')).body.survey).toHaveLength(3);
  });
  it('el panel puede ver un video antes de guardarlo; de afuera, no', async () => {
    const as = await h.admin();
    expect((await h.call('GET', '/admin/media/videos/aqz-KE-bpKQ', as)).body).toMatchObject({ url: expect.stringContaining('/embed/aqz-KE-bpKQ'), thumbUrl: expect.stringContaining('aqz-KE-bpKQ') });
    expect((await h.call('GET', '/admin/media/videos/esto-no-es-un-video', as)).status).toBe(400);
    expect((await h.call('GET', '/admin/media/videos/aqz-KE-bpKQ')).status).toBe(401);
  });
  it('las capacitaciones se ordenan y guardar una no la mueve', async () => {
    const as = await h.admin(), ids: string[] = [];
    for (const title of ['A', 'B', 'C']) ids.push((await h.call('POST', '/admin/training/courses', { ...as, body: { title, published: true } })).body.id);
    const names = async () => (await h.call('GET', '/training/courses')).body.map((c: { title: string }) => c.title).join('');
    expect(await names()).toBe('ABC');
    expect((await h.call('PUT', '/admin/training/courses/order', { ...as, body: { ids: [ids[2], ids[0], ids[1]] } })).status).toBe(204);
    expect(await names()).toBe('CAB');
    await h.call('PUT', `/admin/training/courses/${ids[1]}`, { ...as, body: { title: 'D', published: true } });
    expect(await names()).toBe('CAD');
    for (const wrong of [[ids[0]], [ids[0], ids[0], ids[1]]]) expect((await h.call('PUT', '/admin/training/courses/order', { ...as, body: { ids: wrong } })).status).toBe(400);
  });
});

it('la capacitación inicial es una sola: marcar otra le quita el puesto a la anterior, también a la vez', async () => {
  const as = await h.admin();
  const add = async (title: string, initial?: boolean) => (await h.call('POST', '/admin/training/courses', { ...as, body: { title, published: true, initial } })).body;
  const set = (id: string, body: object) => h.call('PUT', `/admin/training/courses/${id}`, { ...as, body: { title: 'T', published: true, ...body } });
  const now = async () => (await h.call('GET', '/training/courses')).body.filter((c: { initial: boolean }) => c.initial).map((c: { id: string }) => c.id);
  const [one, two] = [await add('Uno', true), await add('Dos')];
  expect(await now()).toEqual([one.id]);
  await set(two.id, { initial: true });
  expect(await now()).toEqual([two.id]);
  // Guardar sin decirlo la deja como estaba
  await set(two.id, {});
  expect(await now()).toEqual([two.id]);
  for (let round = 0; round < 15; round++) {
    const both = await Promise.all([one, two, one, two].map((c) => set(c.id, { initial: true })));
    expect(both.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    expect(await h.db.course.count({ where: { initial: true } })).toBe(1);
  }
  await set((await now())[0], { initial: false });
  expect(await now()).toEqual([]);
});
