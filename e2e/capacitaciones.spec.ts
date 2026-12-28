import { expect, test, type Page } from '@playwright/test';
import { PANEL, SITIO, afuera, entrar, pdf, quejas } from './comun';

/** Una capacitación de principio a fin: el dueño la arma y la publica; alguien la hace completa y responde; el dueño ve cómo le fue. */
test.describe.configure({ mode: 'serial' });
const mark = Date.now().toString(36).toUpperCase(), title = `Vender desde cero ${mark}`, wish = `Más ejemplos ${mark}`;
let id = '', slug = '';

const saved = (page: Page, text: string) => expect(page.locator('[data-sonner-toast]', { hasText: text }).first()).toBeVisible();
/** La página se entera del cambio por un aviso, unos instantes después. */
const until = (check: () => Promise<void>) => expect(check).toPass({ timeout: 20_000 });

test.beforeEach(({ page }) => afuera(page));

test('el dueño la crea con una guía en PDF, un video y una guía escrita', async ({ page }) => {
  await entrar(page);
  await page.goto(`${PANEL}/panel/capacitaciones`);
  await page.getByRole('button', { name: 'Nueva capacitación' }).first().click();
  await page.getByRole('dialog').getByLabel('Título').fill(title);
  await page.getByRole('button', { name: 'Crear', exact: true }).click();
  await expect(page).toHaveURL(/\/panel\/capacitaciones\/[\da-f-]{36}$/);
  id = page.url().split('/').at(-1)!;

  await page.getByRole('link', { name: 'Agregar guía' }).click();
  await page.getByRole('button', { name: 'Agregar guía' }).click();
  await expect(page.getByRole('textbox', { name: 'Título de la guía' })).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Archivo PDF').setInputFiles({ name: 'primeros_pasos.pdf', mimeType: 'application/pdf', buffer: pdf() });
  // El nombre y el tiempo de lectura salen solos del archivo
  await expect(page.getByLabel('Título de la guía')).toHaveValue('Primeros pasos');
  await expect(page.getByLabel('Tiempo de lectura')).toHaveValue('3');
  await expect(page.getByText('2 páginas')).toBeVisible();
  await page.getByRole('button', { name: 'Agregar guía' }).click();
  await saved(page, 'Guía agregada');

  await page.getByRole('link', { name: 'Agregar video' }).click();
  await page.getByLabel('Enlace del video').fill('https://example.com/no-es-un-video');
  await expect(page.getByText('No se reconoce el video.')).toBeVisible();
  await page.getByLabel('Enlace del video').fill('https://youtu.be/jNQXAC9IVRw');
  await expect(page.getByLabel('Título del video')).toHaveValue('Título que trae YouTube');
  await page.getByLabel('Título del video').fill('Tu primera venta');
  await page.getByRole('button', { name: 'Agregar video' }).click();
  await saved(page, 'Video agregado');

  await page.getByRole('link', { name: 'Agregar guía' }).click();
  await page.getByLabel('Título de la guía').fill('Antes de cerrar');
  await page.getByLabel('Guía escrita').fill('SALUDA\nPregunta el nombre y qué necesita.\nCONFIRMA\n- El plazo\n- El precio');
  await page.getByRole('button', { name: 'Agregar guía' }).click();
  await expect(page.locator('ol [data-drag]')).toHaveCount(3);
});

test('en borrador nadie la ve; al publicarla aparece', async ({ page }) => {
  await entrar(page);
  const { slug: made } = (await (await page.request.get(`${PANEL}/api/admin/training/courses`)).json()).find((c: { id: string }) => c.id === id);
  slug = made;
  expect((await page.goto(`${SITIO}/capacitaciones/${slug}`))!.status()).toBe(404);
  await page.goto(`${PANEL}/panel/capacitaciones/${id}`);
  await page.getByLabel('Qué se aprende').fill('De la consulta al cierre, paso a paso.');
  await page.getByRole('switch', { name: 'Publicada en la página' }).click();
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await saved(page, 'Cambios guardados');
  await until(async () => { expect((await page.goto(`${SITIO}/capacitaciones/${slug}`))!.status()).toBe(200); });
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await until(async () => { await page.goto(`${SITIO}/capacitaciones`); await expect(page.locator(`a[href^="/capacitaciones/${slug}"]`).first()).toBeVisible({ timeout: 1000 }); });
});

test('alguien lee la guía, ve el video, termina y responde la encuesta', async ({ page }) => {
  const bad = quejas(page);
  await page.goto(`${SITIO}/capacitaciones/${slug}`);
  await page.getByRole('link', { name: 'Empezar' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Primeros pasos' })).toBeVisible();
  await page.getByRole('link', { name: 'Leer la guía' }).click();
  const reader = page.getByRole('dialog', { name: 'Primeros pasos' });
  await expect(reader.getByText('Hoja uno')).toBeAttached();
  await reader.getByRole('button', { name: 'Página 2' }).click();
  await expect(reader.getByText('2 de 2')).toBeVisible();
  await reader.getByRole('link', { name: 'Continuar' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Tu primera venta' })).toBeVisible();
  const watched = page.waitForRequest((r) => r.url().endsWith('/visit') && r.postDataJSON().done === true);
  await page.getByRole('button', { name: 'Ver el video' }).click();
  await watched;
  await expect(page.getByRole('region', { name: 'Encuesta' })).toHaveCount(0);

  // Se baja y después se hace clic, como una persona: en el mismo instante, el navegador todavía cree que ahí está el video
  await page.getByRole('link', { name: /Antes de cerrar/ }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await page.getByRole('link', { name: /Antes de cerrar/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Antes de cerrar' })).toBeVisible();
  await page.getByRole('heading', { name: 'Confirma' }).scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 600);
  const survey = page.getByRole('region', { name: 'Encuesta' });
  await expect(survey).toBeVisible();
  await survey.getByRole('radio', { name: '5 de 5' }).click();
  await survey.getByRole('radio', { name: 'Sí, ya mismo' }).click();
  await survey.getByRole('textbox').fill(wish);
  await survey.getByRole('button', { name: 'Enviar' }).click();
  await expect(survey.getByText('Gracias.')).toBeVisible();
  // Ya respondió: no se le vuelve a preguntar
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Antes de cerrar' })).toBeVisible();
  await expect(survey).toHaveCount(0);
  expect(bad).toEqual([]);
});

test('el dueño ve que la terminaron y qué respondieron; al despublicarla, deja de verse', async ({ page }) => {
  await entrar(page);
  const stats = (await (await page.request.get(`${PANEL}/api/admin/training/stats`)).json()).courses[id];
  expect(stats).toMatchObject({ people: 1, finished: 1, answers: 1, score: 5 });
  await page.goto(`${PANEL}/panel/capacitaciones/${id}`);
  await expect(page.getByText('1 persona la ha respondido, de 1 que terminaron')).toBeVisible();
  await expect(page.getByText(wish)).toBeVisible();
  const show = async (status: number) => {
    await page.goto(`${PANEL}/panel/capacitaciones/${id}`);
    await page.getByRole('switch', { name: 'Publicada en la página' }).click();
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await saved(page, 'Cambios guardados');
    await until(async () => { expect((await page.request.get(`${SITIO}/capacitaciones/${slug}`)).status()).toBe(status); });
  };
  await show(404);
  await show(200);
});
