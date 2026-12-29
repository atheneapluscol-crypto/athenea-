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
  await expect(page.getByRole('heading', { level: 1 })).toContainText(name);
  await page.context().setOffline(false);
});

test('una capacitación con su video y sus guías', async ({ page }) => {
  const [course] = await (await page.request.get(`${SITIO}/api/training/courses`)).json();
  for (const path of ['', ...course.lessons.map((l: { id: string }) => `/${l.id}`)]) await sana(page, `${SITIO}/capacitaciones/${course.slug}${path}`);
});

test('una guía en PDF se lee completa y se puede cerrar', async ({ page }) => {
  const courses: { slug: string; lessons: { id: string; title: string; kind: string; hasDocument: boolean }[] }[] = await (await page.request.get(`${SITIO}/api/training/courses`)).json();
  // La del título más largo, que es la que se podría salir de la pantalla
  const [guide] = courses.flatMap((c) => c.lessons.filter((l) => l.kind === 'guide' && l.hasDocument).map((l) => ({ ...l, slug: c.slug }))).sort((a, b) => b.title.length - a.title.length);
  test.skip(!guide, 'No hay guías en PDF publicadas');
  await page.addInitScript(() => localStorage.setItem('athenea-registro', '1'));
  await page.goto(`${SITIO}/capacitaciones/${guide!.slug}/${guide!.id}`);
  await page.getByRole('link', { name: 'Leer la guía' }).click();
  const reader = page.getByRole('dialog', { name: guide!.title }), close = reader.getByRole('button', { name: 'Cerrar la guía' }).first();
  await expect(close).toBeInViewport({ ratio: 1 });
  await close.click();
  await expect(reader).toHaveCount(0);
});

test('el mapa del sitio y robots hablan del dominio de la página, y del panel no dicen nada', async ({ request }) => {
  const map = await (await request.get(`${SITIO}/sitemap.xml`)).text(), robots = await (await request.get(`${SITIO}/robots.txt`)).text();
  expect([...map.matchAll(/<loc>([^<]+)/g)].filter(([, url]) => !url!.startsWith(SITIO))).toEqual([]);
  expect(robots).toContain(`${SITIO}/sitemap.xml`);
  expect(map + robots).not.toMatch(/panel/i);
});

const DEL_PANEL = ['', '/consultas', '/aspirantes', '/referidos', '/productos', '/productos/nuevo', '/productos/revisar', '/categorias', '/categorias/nueva', '/carga', '/capacitaciones', '/sesiones', '/perfil', '/personas', '/personalizacion'];
test('todas las pantallas del panel', async ({ page }) => {
  test.setTimeout(120_000);
  await entrar(page);
  const [course] = await (await page.request.get(`${PANEL}/api/admin/training/courses`)).json();
  const editors = ['', '/nuevo-video', '/nueva-guia', ...course.lessons.map((l: { id: string }) => `/${l.id}`)].map((path) => `/capacitaciones/${course.id}${path}`);
  for (const path of [...DEL_PANEL, ...editors]) await sana(page, `${PANEL}/panel${path}`);
});

test('por dónde escribirnos: se abre encima, y tocar por fuera, Escape o seguir de largo solo la cierran', async ({ page, isMobile }) => {
  await page.goto(`${SITIO}/catalogo`);
  const sheet = page.locator('dialog.channels'), menu = page.getByRole('dialog', { name: 'Menú' });
  const open = async () => {
    if (isMobile) { await page.getByRole('button', { name: 'Abrir menú' }).click(); await expect(menu).toBeVisible(); await menu.getByRole('button', { name: 'Escríbenos' }).click(); } else await page.getByRole('banner').getByRole('button', { name: 'Escríbenos' }).click();
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('li').first()).toBeVisible();
  };
  const channels = await page.locator('#contacto a[href*="wa.me"], #contacto a[href*="t.me"], #contacto a[href*="discord"]').count();
  // Con una sola línea no hay hoja: el botón ya es el enlace
  test.skip(channels < 2, 'una sola línea');
  await open();
  // Quien usa teclado ya está adentro
  await expect.poll(() => sheet.evaluate((box) => box.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await open();
  // Debajo del toque hay una ficha: no se abre
  const card = (await page.locator('#contenido li a[href^="/producto/"]').first().boundingBox())!;
  const at = isMobile ? { x: 200, y: 90 } : { x: card.x + 20, y: card.y + 20 };
  await (isMobile ? page.touchscreen.tap(at.x, at.y) : page.mouse.click(at.x, at.y));
  await expect(sheet).toBeHidden();
  await page.waitForTimeout(400);
  await expect(page).toHaveURL(`${SITIO}/catalogo`);
  // Y la página quedó como antes: se puede tocar
  await page.locator('#contenido li a[href^="/producto/"]').first().click();
  await expect(page).toHaveURL(/\/producto\//);
});
