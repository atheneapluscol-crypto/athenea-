import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { PANEL, entrar } from './comun';

/** El bot deja su lista, el panel avisa, y el catálogo cambia solo cuando alguien lo aprueba. Necesita la llave del bot de esa API. */
const KEY = process.env.BOT_KEY ?? '', mark = Date.now().toString(36).toUpperCase(), name = `Olla de prueba ${mark}`, supplier = `Proveedor ${mark}`;
test.skip(!KEY, 'Falta BOT_KEY');
test.describe.configure({ mode: 'serial' });
let id = '';

const list = (page: Page, price: number) => page.request.post(`${PANEL}/api/bot/lista`, { headers: { 'x-bot-key': KEY }, multipart: { retirados: '[]', visto: new Date().toISOString(), file: { name: 'dropi.csv', mimeType: 'text/csv', buffer: Buffer.from(
  `SKU;CATEGORIA;NOMBRE;BODEGA;PRECIO;NOMBRE BODEGA;PROVEEDOR;EXISTENCIAS\n${mark};Hogar;${name};CALI;${price};;${supplier};9\n`) } } });
const priceNow = async (page: Page) => (await (await page.request.get(`${PANEL}/api/admin/catalog/products/${id}`)).json()).variants[0].price;

test('un cambio de precio avisa en la burbuja, se aprueba, se deshace y queda en el historial', async ({ page }) => {
  await entrar(page);
  const categories = await (await page.request.get(`${PANEL}/api/admin/catalog/categories`)).json();
  id = (await (await page.request.post(`${PANEL}/api/admin/catalog/products`, { data: { name, sku: mark, categoryId: categories[0].id, status: 'ACTIVE', variants: [{ label: 'Único', price: 50_000, available: true, supplier, warehouse: 'CALI' }] } })).json()).id;
  const sent = await (await list(page, 54_000)).json();
  expect(sent.message).toContain('Responde *sí* o *no*');

  await page.goto(`${PANEL}/panel/productos`);
  await page.getByRole('button', { name: /^Asistente: .+ por aprobar$/ }).click();
  const chat = page.getByRole('dialog', { name: 'Asistente' });
  // Si quedó una conversación sin leer, se abre ahí
  await expect(chat).toBeVisible();
  const back = chat.getByRole('button', { name: 'Volver' });
  if (await back.isVisible()) await back.click();
  await chat.getByRole('button', { name: /de precio/ }).click();
  const card = chat.getByRole('region', { name: /de precio/ });
  // Otras pruebas pueden tener lo suyo pendiente: aquí se decide solo sobre este proveedor
  const pick = card.getByRole('button', { name: /^Proveedor/ });
  if (await pick.isVisible()) { await pick.click(); await page.getByRole('option', { name: supplier }).click(); }
  await expect(card.getByText(name)).toBeVisible();
  await expect(card.getByText('54.000')).toBeVisible();
  expect(await priceNow(page)).toBe(50_000);
  await card.getByRole('button', { name: 'Aprobar', exact: true }).click();
  await expect(chat.getByText('Listo, quedó 1 al día.')).toBeVisible();
  expect(await priceNow(page)).toBe(54_000);
  await chat.getByRole('status').getByRole('button', { name: 'Deshacer' }).click();
  await expect(chat.getByText('Deshecho')).toBeVisible();
  expect(await priceNow(page)).toBe(50_000);

  await page.keyboard.press('Escape');
  await expect(chat).toBeHidden();
  await expect(page.getByRole('button', { name: /^Asistente/ })).toBeFocused();
});

test('lo que contesta el bot avisa en la burbuja, se lee en la conversación y sus botones se pueden tocar', async ({ page }) => {
  await entrar(page);
  const me = (await (await page.request.get(`${PANEL}/api/auth/me`)).json()).id, says = `Encontré la ${mark}`;
  const hear = (body: object) => page.request.post(`${PANEL}/api/bot/mensaje`, { headers: { 'x-bot-key': KEY }, data: { id: randomUUID(), a: `panel-${me}`, ...body } });
  await page.goto(`${PANEL}/panel/productos`);
  const bubble = page.getByRole('button', { name: /^Asistente/ });
  await expect(bubble).toBeVisible();
  const sent = await hear({ tipo: 'buttons', payload: { type: 'button', body: { text: `*${says}*\n2 productos` }, action: { buttons: [{ type: 'reply', reply: { id: 'exp_search', title: 'Exportar a Excel' } }] } } });
  expect(sent.status(), await sent.text()).toBe(200);
  await expect(page.getByText('Ya te contesté')).toBeVisible();
  await bubble.click();
  const chat = page.getByRole('dialog', { name: 'Asistente' });
  await expect(chat.getByText(says)).toBeVisible();
  await expect(chat.getByRole('button', { name: 'Exportar a Excel' })).toBeEnabled();
  // Una hoja que no viene de la dirección del bot no se baja, y se dice
  await hear({ tipo: 'document', payload: { link: 'http://127.0.0.1:9/otra.csv', filename: `hoja-${mark}.csv`, caption: 'Aquí está' }, doc: { fmt: 'empresa', total: 2 } });
  await expect(chat.getByText(`hoja-${mark}.csv`)).toBeVisible();
  await expect(chat.getByRole('button', { name: 'Comparar con el catálogo' }).last()).toBeHidden();
});

test('el búho mira hacia donde está el cursor', async ({ page }) => {
  await entrar(page);
  await page.goto(`${PANEL}/panel/perfil`);
  const face = page.locator('button[aria-label^=Asistente] [data-part=face]'), side = async () => Number(/translate\((-?[\d.]+)/.exec((await face.getAttribute('transform')) ?? '')?.[1]);
  const box = (await page.getByRole('button', { name: /^Asistente/ }).boundingBox())!;
  await page.mouse.move(box.x - 300, box.y);
  await expect.poll(side).toBeLessThan(-3);
  await page.mouse.move(box.x + box.width + 10, box.y + 30);
  await expect.poll(side).toBeGreaterThan(2);
});

test('sin la llave, la puerta del bot no existe', async ({ page }) => {
  for (const headers of [{}, { 'x-bot-key': 'otra' }] as Record<string, string>[]) expect((await page.request.get(`${PANEL}/api/bot/catalogo`, { headers })).status()).toBe(404);
});
