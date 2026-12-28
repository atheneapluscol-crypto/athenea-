import { expect, test, type Page } from '@playwright/test';
import { PANEL, SITIO, entrar, quejas } from './comun';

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

const PUBLICAS = ['/', '/catalogo', '/catalogo/menor-precio/1', '/buscar?q=prueba', '/capacitaciones', '/referidos', '/terminos', '/politica-privacidad'];
for (const path of PUBLICAS) test(`página ${path}`, async ({ page }) => sana(page, SITIO + path));

test('una categoría y un producto', async ({ page }) => {
  const { items } = await (await page.request.get(`${SITIO}/api/catalog/products?pageSize=1`)).json();
  for (const path of [`/producto/${items[0].slug}`, `/categoria/${items[0].category.slug}`]) await sana(page, SITIO + path);
});

test('el mapa del sitio y robots hablan del dominio de la página, y del panel no dicen nada', async ({ request }) => {
  const map = await (await request.get(`${SITIO}/sitemap.xml`)).text(), robots = await (await request.get(`${SITIO}/robots.txt`)).text();
  expect([...map.matchAll(/<loc>([^<]+)/g)].filter(([, url]) => !url!.startsWith(SITIO))).toEqual([]);
  expect(robots).toContain(`${SITIO}/sitemap.xml`);
  expect(map + robots).not.toMatch(/panel/i);
});

const DEL_PANEL = ['', '/consultas', '/referidos', '/productos', '/productos/nuevo', '/productos/revisar', '/categorias', '/categorias/nueva', '/carga', '/capacitaciones', '/sesiones', '/perfil', '/personalizacion'];
test('todas las pantallas del panel', async ({ page }) => {
  test.setTimeout(120_000);
  await entrar(page);
  for (const path of DEL_PANEL) await sana(page, `${PANEL}/panel${path}`);
});
