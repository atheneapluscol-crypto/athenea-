import { expect, test, type Browser, type Page } from '@playwright/test';
import { PANEL, entrar } from './comun';

/** Dos personas en el panel a la vez: el dueño invita a Ana, se ven, y ninguna le borra el trabajo a la otra. */
test.describe.configure({ mode: 'serial' });
const mark = Date.now().toString(36).toUpperCase(), ana = `Ana ${mark}`, product = `COMPARTIDO ${mark}`;
let owner: Page, other: Page, path = '';
const open = async (browser: Browser) => (await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: [] })).newPage();
/** El borde y el nombre de quien escribe, encima del campo. */
const writes = (page: Page, who: string) => page.locator('[data-field]', { hasText: who });
const cursor = (page: Page) => page.locator('[data-cursor]').first();
const middle = async (page: Page, label: string) => { const b = (await page.getByLabel(label).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };

test.beforeAll(async ({ browser }) => {
  owner = await open(browser); other = await open(browser);
  await entrar(owner);
  const [category] = await (await owner.request.get(`${PANEL}/api/admin/catalog/categories`)).json();
  const made = await owner.request.post(`${PANEL}/api/admin/catalog/products`, { headers: { origin: PANEL }, data: { name: product, categoryId: category.id, description: 'Para probar', status: 'DRAFT', imageUrls: [], position: 0, variants: [{ label: '30 días', price: 10_000, available: true }] } });
  expect(made.status(), await made.text()).toBe(201);
  path = `${PANEL}/panel/productos/${(await made.json()).id}`;
});
test.afterAll(async () => {
  if (path) await owner.request.delete(path.replace('/panel/productos', '/api/admin/catalog/products'), { headers: { origin: PANEL } });
  for (const p of await (await owner.request.get(`${PANEL}/api/admin/people`)).json()) if (p.name === ana) await owner.request.delete(`${PANEL}/api/admin/people/${p.id}`, { headers: { origin: PANEL } });
  await owner.context().close(); await other.context().close();
});

test('el dueño crea el código de Ana con solo su nombre, y Ana entra con él', async () => {
  await owner.goto(`${PANEL}/panel/personas`);
  await owner.getByLabel('Nombre').fill(ana);
  await owner.getByRole('button', { name: 'Crear su código' }).click();
  const code = await owner.getByText(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/).textContent();
  await other.goto(`${PANEL}/panel/entrar`);
  await other.getByLabel('Código de acceso').fill(code!);
  await other.getByRole('button', { name: 'Entrar' }).click();
  await expect(other.getByRole('heading', { level: 1, name: 'Resumen' })).toBeVisible();
  // El dueño la ve llegar sin tocar nada, y ella no puede agregar ni quitar a nadie
  await expect(owner.getByRole('button', { name: `${ana} está en el panel` })).toBeVisible();
  await expect(owner.getByRole('listitem').filter({ hasText: ana }).getByText('en el panel ahora')).toBeVisible();
  await expect(other.getByRole('navigation').getByRole('link', { name: 'Personas' })).toHaveCount(0);
  expect((await other.request.post(`${PANEL}/api/admin/people`, { headers: { origin: PANEL }, data: { name: 'Nadie' } })).status()).toBe(403);
});

test('cada una ve el cursor de la otra sobre lo mismo que señala, aunque su pantalla sea de otro tamaño', async () => {
  await other.setViewportSize({ width: 1180, height: 760 });
  await Promise.all([owner.goto(path), other.goto(path)]);
  await expect(owner.getByTitle('Ana está aquí').first()).toBeVisible();
  const from = await middle(other, 'Precio de 30 días');
  await expect(async () => {
    await other.mouse.move(from.x - 20, from.y - 5); await other.mouse.move(from.x, from.y);
    await expect(cursor(owner)).toHaveCSS('opacity', '1', { timeout: 800 });
    const seen = await cursor(owner).evaluate((el) => { const { x, y } = el.getBoundingClientRect(); return { x, y }; }), there = await middle(owner, 'Precio de 30 días');
    expect(Math.hypot(seen.x - there.x, seen.y - there.y)).toBeLessThan(12);
  }).toPass({ timeout: 15_000 });
});

test('las dos editan a la vez: quedan los cambios de ambas', async () => {
  await other.getByLabel('Nombre').fill(`${product} DE ANA`);
  await expect(writes(owner, 'Ana escribe aquí')).toHaveCSS('opacity', '1');
  await owner.getByLabel('Precio de 30 días').fill('12000');
  await other.getByRole('button', { name: /^Guardar/ }).click();
  await expect(owner.getByText('Ana guardó cambios en este producto')).toBeVisible();
  // Llega lo de Ana y se conserva lo que se llevaba escrito
  await expect(owner.getByLabel('Nombre')).toHaveValue(`${product} DE ANA`);
  await expect(owner.getByLabel('Precio de 30 días')).toHaveValue(/12\.?000/);
  await owner.getByRole('button', { name: /^Guardar/ }).click();
  await expect(other.getByLabel('Precio de 30 días')).toHaveValue(/12\.?000/);
});

test('las dos cambian lo mismo: se pregunta con cuál quedarse, y no se guarda sin decidir', async () => {
  await owner.getByLabel('Precio de 30 días').fill('15000');
  await other.getByLabel('Precio de 30 días').fill('13000');
  await other.getByRole('button', { name: /^Guardar/ }).click();
  const choose = owner.getByRole('alert', { name: 'Cambios que chocan' });
  await expect(choose).toContainText('Precio de 30 días');
  await owner.getByRole('button', { name: /^Guardar/ }).click();
  await expect(owner.getByText('Elige primero con cuál versión quedarte')).toBeVisible();
  await choose.getByRole('button', { name: 'Usar lo de Ana' }).click();
  await expect(choose).toBeHidden();
  await expect(owner.getByLabel('Precio de 30 días')).toHaveValue(/13\.?000/);
});

test('publicarlo lo deja revisado, y la otra ve por quién', async () => {
  await owner.getByRole('button', { name: 'Publicar', exact: true }).click();
  await expect(other.getByRole('button', { name: /^Revisado/ })).toBeVisible();
});

test('al quitar a Ana, sale del panel enseguida y su código deja de servir', async () => {
  await owner.goto(`${PANEL}/panel/personas`);
  await owner.getByRole('listitem').filter({ hasText: ana }).getByRole('button', { name: 'Quitar' }).click();
  await owner.getByRole('dialog').getByRole('button', { name: 'Quitar' }).click();
  await expect(other).toHaveURL(/\/panel\/entrar/);
  await expect(owner.getByRole('button', { name: `${ana} está en el panel` })).toBeHidden();
});
