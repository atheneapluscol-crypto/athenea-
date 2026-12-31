import { expect, test, type Page } from '@playwright/test';
import { PANEL, SITIO, afuera, distribuidor, entrar, pdf, quejas } from './comun';

/** Una capacitación de principio a fin: el dueño la arma y la publica; alguien la hace completa y responde; el dueño ve cómo le fue. */
test.describe.configure({ mode: 'serial' });
const mark = Date.now().toString(36).toUpperCase(), title = `Vender desde cero ${mark}`, wish = `Más ejemplos ${mark}`;
/** Tantas frases como un video de verdad: con ellas se prueba después cómo corre la lista (`paginas.spec.ts`). */
const said = Array.from({ length: 40 }, (_, i) => ({ at: `${Math.floor(i / 12)}:${String((i * 5) % 60).padStart(2, '0')}`, text: `Frase número ${i}, tan larga como las de verdad para que en un celular ocupe dos renglones.` }));
let id = '', slug = '';

const saved = (page: Page, text: string) => expect(page.locator('[data-sonner-toast]', { hasText: text }).first()).toBeVisible();
/** La página se entera del cambio por un aviso, unos instantes después. */
const until = (check: () => Promise<void>) => expect(check).toPass({ timeout: 20_000 });

test.beforeEach(async ({ page }) => { await afuera(page); await distribuidor(page); });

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
  await page.getByRole('textbox', { name: 'Transcripción' }).fill(said.map(({ at, text }, i) => `${at}${i ? ' ' : '\n'}${text}`).join('\n'));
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

test('una guía interactiva reemplaza la escrita, y al quitarla vuelve', async ({ page }) => {
  await entrar(page);
  await page.goto(`${PANEL}/panel/capacitaciones/${id}`);
  await page.getByRole('link', { name: /Antes de cerrar/ }).click();
  await expect(page.getByLabel('Título de la guía')).toHaveValue('Antes de cerrar');
  const at = page.url().split('/').at(-1)!, visit = await page.context().newPage(), shown = (interactive: boolean) => until(async () => { await visit.goto(`${SITIO}/capacitaciones/${slug}/${at}`); await expect(visit.getByRole('button', { name: 'Empezar', exact: true })).toHaveCount(interactive ? 1 : 0, { timeout: 1000 }); });
  await visit.addInitScript(() => localStorage.setItem('athenea-registro', '1'));
  const choose = async (to: string) => { await page.getByRole('button', { name: /Guía interactiva/ }).click(); await page.getByRole('option', { name: to }).click(); await page.getByRole('button', { name: 'Guardar cambios' }).click(); await saved(page, 'Cambios guardados'); };
  await choose('Vender viajes y turismo');
  await shown(true);
  await choose('Ninguna');
  await shown(false);
  await expect(visit.getByText('Pregunta el nombre y qué necesita.')).toBeVisible();
  await visit.close();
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
  // Lo que se escribió en el panel, frase por frase
  await expect(page.getByRole('region', { name: 'Transcripción' }).getByRole('button')).toHaveText(said.map(({ at, text }) => `${at}${text}`));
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
  await expect(page.getByText('1 persona ha respondido, de 1 que terminaron')).toBeVisible();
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

test('como capacitación inicial: quien quiere vender la ve, responde, deja sus datos y le llega al dueño', async ({ page, browser }) => {
  await entrar(page);
  await page.goto(`${PANEL}/panel/capacitaciones/${id}`);
  await page.getByRole('switch', { name: 'Es la capacitación inicial' }).click();
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await saved(page, 'Cambios guardados');

  const visit = await (await browser.newContext()).newPage(), bad = quejas(visit), who = `Laura ${mark}`, number = String(Date.now()).slice(-7), cedula = `1${number}`;
  await afuera(visit);
  await until(async () => { await visit.goto(`${SITIO}/unirme`); await expect(visit.getByRole('heading', { name: title })).toBeVisible({ timeout: 1000 }); });
  // Las capacitaciones se abren al registrarse: antes solo está la invitación, y en el menú no hay "Únete"
  await visit.goto(`${SITIO}/capacitaciones`);
  await expect(visit.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Únete' })).toHaveCount(0);
  await expect(visit.getByRole('heading', { name: 'Videos y guías' })).toHaveCount(0);
  await visit.getByRole('link', { name: 'Unirme', exact: true }).click();
  await expect(visit).toHaveURL(`${SITIO}/unirme`);

  await visit.getByRole('link', { name: 'Empezar' }).click();
  await visit.getByRole('link', { name: 'Leer la guía' }).click();
  const reader = visit.getByRole('dialog', { name: 'Primeros pasos' });
  await reader.getByRole('button', { name: 'Página 2' }).click();
  await expect(reader.getByText('2 de 2')).toBeVisible();
  await reader.getByRole('link', { name: 'Continuar' }).click();
  // Al acabar el video pasa solo a lo que sigue
  await visit.getByRole('button', { name: 'Ver el video' }).click();
  await expect(visit.getByRole('heading', { level: 1, name: 'Antes de cerrar' })).toBeVisible();
  await visit.getByRole('heading', { name: 'Confirma' }).scrollIntoViewIfNeeded();
  await visit.getByRole('region', { name: 'Lo que sigue' }).getByRole('link', { name: 'Continuar' }).click();

  // Volver a "Únete" siempre muestra la capacitación, aunque ya la haya visto, y de ahí se sigue al registro
  await expect(visit).toHaveURL(`${SITIO}/unirme#datos`);
  await expect(visit.getByRole('button', { name: 'Registrarme' })).toBeVisible();
  await visit.goto(`${SITIO}/capacitaciones`);
  await visit.getByRole('link', { name: 'Unirme', exact: true }).click();
  await expect(visit.getByRole('heading', { name: title })).toBeVisible();
  await visit.getByRole('button', { name: 'Ir al registro' }).click();

  // Las preguntas y los datos, en una sola hoja; se queja de lo primero que falta
  await visit.getByRole('button', { name: 'Registrarme' }).click();
  await expect(visit.getByRole('group', { name: 'cuenta de streaming' }).getByRole('button').first()).toBeFocused();
  const pick = (question: string, option: string) => visit.getByRole('group', { name: question }).getByRole('button', { name: option }).click();
  await pick('cuenta de streaming', 'De lo que cobro de más'); await pick('plan de internet', 'A fin de mes'); await pick('un crédito', 'Nada');
  // Fallar no detiene a nadie: se le explica, y cuenta lo primero que respondió
  await expect(visit.getByText('Es otra: el viernes de la semana siguiente.')).toBeVisible();
  await visit.getByRole('button', { name: 'El viernes de la semana siguiente' }).click({ force: true });
  await expect(visit.getByRole('button', { name: 'A fin de mes' })).toHaveAttribute('aria-pressed', 'true');
  await visit.getByRole('textbox', { name: 'Nombre completo' }).fill(who);
  await visit.getByRole('textbox', { name: 'WhatsApp' }).fill(`315 ${number}`);
  await visit.getByRole('textbox', { name: 'Cédula' }).fill(cedula);
  // La política se lee ahí mismo, sin perder lo escrito
  await visit.getByRole('link', { name: 'política de privacidad' }).click();
  const policy = visit.getByRole('dialog', { name: 'Política de privacidad' });
  await expect(policy).toBeVisible();
  await policy.getByRole('button', { name: 'Cerrar' }).click();
  await expect(policy).toBeHidden();
  await visit.getByRole('checkbox').check();
  await visit.getByRole('button', { name: 'Registrarme' }).click();
  await expect(visit.getByRole('heading', { name: '¡Felicidades! Ya eres parte de ATHENEA+' })).toBeFocused();
  // Desde el mismo equipo se registra a alguien más, con la hoja en blanco: quien consigue gente en persona lo hace uno detrás de otro
  const friend = `Mario ${mark}`, another = String(Number(number) + 1).padStart(7, '0');
  await visit.goto(SITIO);
  await visit.getByRole('link', { name: 'Unirme', exact: true }).click();
  await expect(visit.getByRole('heading', { name: 'Registra a otra persona' })).toBeVisible();
  await expect(visit.getByRole('textbox', { name: 'Nombre completo' })).toHaveValue('');
  await pick('cuenta de streaming', 'De lo que cobro de más'); await pick('plan de internet', 'El viernes de la semana siguiente'); await pick('un crédito', 'Nada');
  await visit.getByRole('textbox', { name: 'Nombre completo' }).fill(friend);
  await visit.getByRole('textbox', { name: 'WhatsApp' }).fill(`316 ${another}`);
  await visit.getByRole('textbox', { name: 'Cédula' }).fill(`2${another}`);
  await visit.getByRole('checkbox').check();
  await visit.getByRole('button', { name: 'Registrar', exact: true }).click();
  await expect(visit.getByRole('heading', { name: 'Mario ya hace parte de ATHENEA+' })).toBeFocused();
  await visit.getByRole('button', { name: 'Registrar a otra persona' }).click();
  await expect(visit.getByRole('textbox', { name: 'Nombre completo' })).toHaveValue('');
  await expect(visit.getByRole('checkbox')).not.toBeChecked();
  // Y le quedan abiertas, con la que acaba de ver
  await visit.goto(`${SITIO}/capacitaciones`);
  await expect(visit.locator(`a[href="/capacitaciones/${slug}"]`)).toBeVisible();
  expect(bad).toEqual([]);

  // En otro equipo no hay memoria: entra con su cédula, y con una que no está no
  const other = await (await browser.newContext()).newPage();
  await other.goto(`${SITIO}/capacitaciones`);
  await other.getByRole('button', { name: 'Ya me registré en otro equipo' }).click();
  await other.getByLabel('Tu cédula').fill('99.999.999.999');
  await other.getByRole('button', { name: 'Entrar' }).click();
  await expect(other.getByText('No encontramos esa cédula')).toBeVisible();
  await other.getByLabel('Tu cédula').fill(cedula);
  await other.getByRole('button', { name: 'Entrar' }).click();
  await expect(other.locator(`a[href="/capacitaciones/${slug}"]`)).toBeVisible();

  await page.goto(`${PANEL}/panel/aspirantes?q=${encodeURIComponent(who)}`);
  await page.getByRole('button', { name: who }).click();
  await expect(page.getByText(`315 ${number.slice(0, 3)} ${number.slice(3)}, C.C. ${cedula.replace(/^(..)(...)(...)$/, '$1.$2.$3')}`)).toBeVisible();
  await expect(page.getByText('Terminó la capacitación')).toBeVisible();
  await expect(page.getByRole('img', { name: 'No acertó' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Ya lo contacté' }).click();
  await saved(page, 'Estado actualizado');
  // De quien se registró en el equipo de otra persona no se afirma que la haya visto
  await page.goto(`${PANEL}/panel/aspirantes?q=${encodeURIComponent(friend)}`);
  await page.getByRole('button', { name: friend }).click();
  await expect(page.getByText('No la vio completa')).toBeVisible();
});
