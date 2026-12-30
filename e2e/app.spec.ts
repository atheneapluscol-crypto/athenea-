import { expect, test, type Page } from '@playwright/test';
import { SITIO, afuera } from './comun';

/** La página instalada en el celular: su ficha, su botón y lo que abre sin internet. */
test.use({ serviceWorkers: 'allow' });
test.beforeEach(({ page }) => afuera(page));

/** Como la abre un iPhone desde su ícono. */
const installed = (page: Page) => page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
/** Espera a que `sw.js` esté atendiendo y haya guardado `paths`. */
const ready = async (page: Page, paths: string[]) => {
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await expect.poll(() => page.evaluate(async (all) => (await Promise.all(all.map((p) => caches.match(location.origin + p, { ignoreVary: true })))).every(Boolean), paths)).toBe(true);
};

test('el manifiesto tiene todo lo que pide un celular para instalarla', async ({ page, request }) => {
  await page.goto(SITIO);
  const href = await page.locator('link[rel=manifest]').getAttribute('href'), answer = await request.get(SITIO + href);
  expect(answer.headers()['content-type']).toContain('application/manifest+json');
  const app = await answer.json();
  expect({ id: app.id, start: app.start_url, look: app.display, name: app.short_name }).toEqual({ id: '/', start: '/', look: 'standalone', name: 'ATHENEA+' });
  // Cada imagen existe y mide lo que dice: si no, el navegador la descarta sin avisar
  for (const { src, sizes } of [...app.icons, ...app.screenshots, ...app.shortcuts.flatMap((s: { icons: object[] }) => s.icons)]) {
    expect(await page.evaluate(async (url) => { const { width, height } = await createImageBitmap(await (await fetch(url)).blob()); return `${width}x${height}`; }, src), src).toBe(sizes);
  }
  for (const { url } of app.shortcuts) expect((await request.get(SITIO + url)).status(), url).toBe(200);
  await expect(page.locator('link[rel=apple-touch-icon]')).toHaveCount(1);
});

test('sin internet abre lo que ya se vio, y lo demás lo explica', async ({ page, context }) => {
  await page.goto(`${SITIO}/catalogo`);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.reload();
  const images = page.locator('#contenido nav img');
  await expect.poll(() => images.evaluateAll((all) => all.every((i) => (i as HTMLImageElement).naturalWidth > 0))).toBe(true);
  await ready(page, ['/catalogo', ...await images.evaluateAll((all) => all.map((i) => (i as HTMLImageElement).currentSrc.replace(location.origin, '')))]);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Todas las líneas' })).toBeVisible();
  await expect(page.getByText('Sin internet: ves lo último guardado')).toBeVisible();
  // Con su letra y sus figuras, no a medio vestir
  await expect.poll(() => images.evaluateAll((all) => all.every((i) => (i as HTMLImageElement).naturalWidth > 0))).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.tab-bar')!).position)).toBe('fixed');
  await page.goto(`${SITIO}/terminos`);
  await expect(page.getByRole('heading', { name: 'No hay internet' })).toBeVisible();
  await page.getByRole('link', { name: 'Ver el catálogo guardado' }).click();
  await expect(page).toHaveURL(`${SITIO}/catalogo`);
  await expect(page.getByRole('navigation', { name: 'Todas las líneas' })).toBeVisible();
  // Al volver internet, la página que faltaba se abre sola
  await page.goto(`${SITIO}/terminos`);
  await expect(page.getByRole('heading', { name: 'No hay internet' })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole('heading', { level: 1, name: /T[ée]rminos/ })).toBeVisible();
  await expect(page.getByText('Sin internet: ves lo último guardado')).toBeHidden();
});

test('instalada, guarda lo que se visita al navegar y tiene una sola barra arriba', async ({ page, context }) => {
  await installed(page);
  await page.goto(SITIO);
  await expect(page.locator('footer')).toBeVisible();
  await ready(page, ['/', '/catalogo', '/capacitaciones', '/referidos']);
  const bar = page.getByRole('navigation', { name: 'Navegación' });
  await bar.getByRole('link', { name: 'Catálogo' }).click();
  await expect(page).toHaveURL(`${SITIO}/catalogo`);
  await page.locator('#contenido a[href^="/categoria/"]:visible').first().click();
  await expect(page).toHaveURL(/\/categoria\//);
  await expect(page.locator('.site-header')).toBeHidden();
  await expect(page.locator('footer')).toBeHidden();
  await expect(page.getByRole('link', { name: /^Volver a / })).toBeInViewport({ ratio: 1 });
  const { pathname } = new URL(page.url());
  await ready(page, [pathname]);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('link', { name: /^Volver a / })).toBeVisible();
});

test('el panel y la API nunca quedan guardados en el teléfono', async ({ page }) => {
  await page.goto(`${SITIO}/catalogo`);
  await ready(page, []);
  await page.evaluate(() => Promise.all(['/api/catalog/categories', '/version', '/panel'].map((u) => fetch(u).catch(() => null))));
  await page.waitForTimeout(500);
  const kept = await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (n) => (await (await caches.open(n)).keys()).map((r) => new URL(r.url).pathname)))).flat());
  expect(kept.filter((p) => /^\/(api|panel|version)/.test(p))).toEqual([]);
});

test('el botón de instalar sale donde se puede, y en iPhone explica cómo', async ({ page, browser }) => {
  const button = page.getByRole('button', { name: 'Instalar app' });
  await page.goto(SITIO);
  await page.evaluate(() => { const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: async () => { document.title = 'preguntó'; return { outcome: 'accepted' }; } }); dispatchEvent(e); });
  await button.click();
  await expect(page).toHaveTitle('preguntó');
  await expect(button).toBeHidden();
  const iphone = await (await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' })).newPage();
  await iphone.goto(`${SITIO}/catalogo`);
  await iphone.getByRole('button', { name: 'Instalar app' }).click();
  await expect(iphone.getByText('Agregar a inicio')).toBeInViewport();
  await iphone.getByRole('button', { name: 'Cerrar' }).click();
  await expect(iphone.getByText('Agregar a inicio')).toBeHidden();
  // Su pantalla de arranque se dibuja del tamaño exacto del teléfono
  const size = await iphone.waitForFunction(async () => { const link = document.querySelector<HTMLLinkElement>('link[rel=apple-touch-startup-image]'); if (!link) return null; const i = new Image(); i.src = link.href; await i.decode(); return [i.naturalWidth, i.naturalHeight]; });
  expect(await size.jsonValue()).toEqual(await iphone.evaluate(() => [screen.width, screen.height].sort((a, b) => a - b).map((side) => side * devicePixelRatio)));
  await iphone.context().close();
});
