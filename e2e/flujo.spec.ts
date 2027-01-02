import { expect, test } from '@playwright/test';
import { CODIGO, PANEL, SITIO, entrar, quejas } from './comun';

/** Un día de trabajo: el dueño sube el catálogo y lo corrige; un visitante lo ve, consulta y presenta a alguien; el dueño se entera. */
test.describe.configure({ mode: 'serial' });
const mark = Date.now().toString(36).toUpperCase(), name = `SERVICIO DE PRUEBA ${mark}`, shown = new RegExp(`servicio de prueba ${mark}`, 'i');
let slug = '', code = '';

test('la página no deja ver el panel', async ({ page }) => {
  expect((await page.goto(`${SITIO}/panel`))!.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1, name: 'Esta página ya no está' })).toBeVisible();
  expect((await page.request.post(`${SITIO}/api/auth/login`, { data: { code: CODIGO } })).status()).toBe(404);
});

test('sin sesión, el panel solo muestra la entrada; con un código equivocado, tampoco se entra', async ({ page }) => {
  await page.goto(`${PANEL}/panel/productos`);
  await expect(page).toHaveURL(/\/panel\/entrar/);
  await page.getByLabel('Código de acceso').fill('PRBA-2345-WXYA');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.locator('[aria-invalid=true]')).toBeVisible();
  await expect(page).toHaveURL(/\/panel\/entrar/);
});

test('el dueño sube un archivo con errores, lo corrige y lo aplica', async ({ page }) => {
  await entrar(page);
  await page.goto(`${PANEL}/panel/carga`);
  const send = (price: string) => page.getByLabel('Archivo de productos').setInputFiles({ name: 'catalogo.csv', mimeType: 'text/csv', buffer: Buffer.from(
    `sku,nombre,categoria,descripcion,opcion,variante,precio,estado\n${mark},${name},STREAMING,Para probar,Duración,30 DIAS,${price},ACTIVO\n${mark},${name},STREAMING,Para probar,Duración,60 DIAS,18000,ACTIVO\n`) });
  await send('caro');
  await expect(page.getByText('Hay filas por corregir')).toBeVisible();
  await page.getByRole('link', { name: 'Carga masiva' }).last().click();
  await send('10000');
  await expect(page.getByRole('button', { name: `Ver ${name}` })).toContainText('10.000');
  await page.getByRole('button', { name: 'Subir 1 producto' }).click();
  // Lo aplica el proceso de tareas: si no estuviera andando, se quedaría en cola
  await expect(page.getByText('1 producto ya está en el catálogo')).toBeVisible({ timeout: 30_000 });
});

test('cambia un precio y la página lo muestra', async ({ page }) => {
  await entrar(page);
  const { items } = await (await page.request.get(`${PANEL}/api/admin/catalog/products?q=${mark}`)).json();
  slug = items[0].slug;
  await page.goto(`${SITIO}/producto/${slug}`);
  await expect(page.locator('.price')).toHaveText(/10\.000/);
  await page.goto(`${PANEL}/panel/productos/${items[0].id}`);
  await page.getByLabel('Precio de 30 días').fill('12500');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.locator('[data-sonner-toast]').first()).toBeVisible();
  await expect(async () => {
    await page.goto(`${SITIO}/producto/${slug}`);
    await expect(page.locator('.price')).toHaveText(/12\.500/, { timeout: 500 });
  }).toPass({ timeout: 20_000 });
});

test('la portada muestra todas sus secciones, haya o no una capacitación publicada', async ({ page }) => {
  await page.goto(SITIO);
  for (const name of ['¿Qué quieres vender?', 'La venta se cierra por chat', 'Empieza a vender con ATHENEA+', 'Centro de gestiones', 'Preguntas frecuentes', 'Una visión que se convierte en oportunidades', 'Pregunta antes de vender']) await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  for (const name of ['Catálogo', 'Capacitaciones', 'Referidos', 'Gestiones', 'Preguntas', 'Contacto']) await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name, exact: true })).toBeVisible();
  for (const name of ['Instagram', 'Facebook', 'TikTok']) await expect(page.locator('#contacto').getByRole('link', { name })).toBeVisible();
  await page.getByRole('link', { name: 'Unirme', exact: true }).click();
  await expect(page).toHaveURL(`${SITIO}/unirme`);
  await expect(page.getByRole('heading', { level: 1, name: 'Únete a ATHENEA+' })).toBeVisible();
});

test('un visitante lo encuentra, elige el plazo y consulta por chat', async ({ page }) => {
  const bad = quejas(page);
  await page.goto(`${SITIO}/buscar?q=${mark}`);
  await page.locator('.card').filter({ hasText: shown }).click();
  await expect(page).toHaveURL(new RegExp(`/producto/${slug}`));
  await page.locator('form label', { hasText: '60' }).first().click();
  await expect(page.locator('.price')).toHaveText(/18\.000/);
  await expect(page.getByRole('group', { name: 'Cantidad' })).toBeVisible();
  await page.getByRole('button', { name: 'Consultar por chat' }).click();
  // El chat de la página recibe la consulta con su código, también de quien todavía no se ha registrado
  const chat = page.getByRole('dialog', { name: 'Soporte ATHENEA+' }), digits = String(Date.now()).slice(-9);
  await expect(chat.getByRole('heading', { name: 'Tu consulta está lista' })).toBeVisible();
  code = /por aquí: ([A-Z0-9]+)/.exec(await chat.innerText())?.[1] ?? '';
  expect(code).not.toBe('');
  await chat.getByLabel('Tu cédula').fill(`1${digits}`);
  await chat.getByLabel('Tu WhatsApp').fill(`3${digits}`);
  await chat.getByRole('button', { name: 'Entrar' }).click();
  await chat.getByRole('button', { name: 'Escribir sin registro' }).click();
  await expect(chat.getByRole('textbox', { name: 'Tu mensaje' })).toBeVisible();
  await expect(chat.getByText(shown).first()).toBeVisible();
  await expect(chat.getByText(code).first()).toBeVisible();
  expect(bad).toEqual([]);
});

test('un producto que se pide por formulario lleva a él, y no pregunta cantidades', async ({ page }) => {
  await entrar(page);
  const { items } = await (await page.request.get(`${PANEL}/api/admin/catalog/products?q=${mark}`)).json(), url = 'https://docs.google.com/forms/d/e/prueba/viewform';
  await page.goto(`${PANEL}/panel/productos/${items[0].id}`);
  await page.getByLabel('Formulario').fill(url);
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.locator('[data-sonner-toast]').first()).toBeVisible();
  await expect(async () => {
    await page.goto(`${SITIO}/producto/${slug}`);
    await expect(page.getByRole('link', { name: 'Abrir el formulario' })).toHaveAttribute('href', url, { timeout: 500 });
  }).toPass({ timeout: 20_000 });
  await expect(page.getByRole('group', { name: 'Cantidad' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Consultar por chat' })).toBeVisible();
});

test('presenta a alguien: al panel abierto le llega solo, y repetirlo no lo duplica', async ({ page, context }) => {
  const desk = await context.newPage();
  await entrar(desk);
  await desk.goto(`${PANEL}/panel/referidos`);
  await page.goto(`${SITIO}/referidos`);
  const phone = (n: number) => `3${n}${String(Date.now()).slice(-8)}`;
  const mine = phone(0), theirs = phone(1);
  await page.getByLabel('Tu nombre').fill('Distribuidor de prueba');
  await page.getByLabel('Tu WhatsApp').fill(mine);
  const fill = async () => {
    await page.getByLabel('Su nombre').fill(`Referido ${mark}`);
    await page.getByLabel('Su WhatsApp').fill(theirs);
    await page.getByLabel('Ciudad').fill('Cali');
    await page.getByLabel('Qué le interesa vender').fill('Internet y cuentas');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Registrar referido' }).click();
  };
  await fill();
  await expect(page.getByRole('heading', { name: `Referido ${mark} quedó en la lista` })).toBeVisible();
  await expect(desk.getByText(`Referido ${mark}`).first()).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Registrar a otra persona' }).click();
  await fill();
  await expect(page.getByRole('heading', { name: /Ya habías registrado/ })).toBeVisible();
});

test('el dueño ve la consulta y el referido, y al salir ya no puede volver', async ({ page }) => {
  await entrar(page, { aparte: true });
  await page.goto(`${PANEL}/panel/consultas?q=${code}`);
  await expect(page.locator('li', { hasText: shown }).first()).toBeVisible();
  await page.goto(`${PANEL}/panel/referidos`);
  await expect(page.getByText(`Referido ${mark}`).first()).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/panel\/entrar/);
  expect((await page.request.get(`${PANEL}/api/admin/dashboard`)).status()).toBe(401);
});
