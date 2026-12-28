import { expect, test, type Page } from '@playwright/test';
import { PANEL, SITIO, afuera, entrar, quejas } from './comun';

/** Cada pantalla, en computador y en celular: abre, tiene título, nada se sale por los lados, ninguna foto está rota y el navegador no se queja. */
async function sana(page: Page, url: string) {
  const bad = quejas(page);
  expect((await page.goto(url, { waitUntil: 'networkidle' }))!.status(), url).toBe(200);
  await expect(page.locator('h1').first(), url).toBeAttached();
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } });
  const seen = await page.evaluate(() => ({
    sobra: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    rotas: [...document.images].filter((i) => i.getAttribute('src') && i.complete && !i.naturalWidth).map((i) => i.src),
  }));
  expect({ url, ...seen, quejas: bad }).toEqual({ url, sobra: 0, rotas: [], quejas: [] });
}

test.beforeEach(({ page }) => afuera(page));

const PUBLICAS = ['/', '/catalogo', '/catalogo/menor-precio/1', '/buscar?q=prueba', '/capacitaciones', '/unirme', '/referidos', '/terminos', '/politica-privacidad'];
for (const path of PUBLICAS) test(`página ${path}`, async ({ page }) => sana(page, SITIO + path));

test('una categoría y un producto', async ({ page }) => {
  const { items } = await (await page.request.get(`${SITIO}/api/catalog/products?pageSize=1`)).json();
  for (const path of [`/producto/${items[0].slug}`, `/categoria/${items[0].category.slug}`]) await sana(page, SITIO + path);
});

test('el producto que alguien está mirando ya llegó: abre aunque se corte internet', async ({ page, isMobile }) => {
  await page.goto(`${SITIO}/catalogo`);
  const link = page.locator('#contenido a[href^="/producto/"]').first(), name = (await link.locator('.font-medium').first().innerText()).trim();
  const came = page.waitForResponse((r) => r.url().includes('/producto/') && !r.request().headers()['next-router-prefetch']);
  await link.scrollIntoViewIfNeeded();
  if (!isMobile) await link.hover();
  await (await came).finished();
  await page.waitForLoadState('networkidle');
  await page.context().setOffline(true);
  await link.click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(name, { timeout: 2_000 });
  await page.context().setOffline(false);
});

test('una capacitación con su video y sus guías', async ({ page }) => {
  const [course] = await (await page.request.get(`${SITIO}/api/training/courses`)).json();
  for (const path of ['', ...course.lessons.map((l: { id: string }) => `/${l.id}`)]) await sana(page, `${SITIO}/capacitaciones/${course.slug}${path}`);
});

test('el mapa del sitio y robots hablan del dominio de la página, y del panel no dicen nada', async ({ request }) => {
  const map = await (await request.get(`${SITIO}/sitemap.xml`)).text(), robots = await (await request.get(`${SITIO}/robots.txt`)).text();
  expect([...map.matchAll(/<loc>([^<]+)/g)].filter(([, url]) => !url!.startsWith(SITIO))).toEqual([]);
  expect(robots).toContain(`${SITIO}/sitemap.xml`);
  expect(map + robots).not.toMatch(/panel/i);
});

const DEL_PANEL = ['', '/consultas', '/aspirantes', '/referidos', '/productos', '/productos/nuevo', '/productos/revisar', '/categorias', '/categorias/nueva', '/carga', '/capacitaciones', '/sesiones', '/perfil', '/personalizacion'];
test('todas las pantallas del panel', async ({ page }) => {
  test.setTimeout(120_000);
  await entrar(page);
  const [course] = await (await page.request.get(`${PANEL}/api/admin/training/courses`)).json();
  const editors = ['', '/nuevo-video', '/nueva-guia', ...course.lessons.map((l: { id: string }) => `/${l.id}`)].map((path) => `/capacitaciones/${course.id}${path}`);
  for (const path of [...DEL_PANEL, ...editors]) await sana(page, `${PANEL}/panel${path}`);
});
