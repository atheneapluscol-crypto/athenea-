import { expect, test } from '@playwright/test';
import { SITIO, lista } from './comun';

// Aparte de paginas.spec: allá se interceptan direcciones, y entonces el navegador de prueba no guarda nada
test('lo que se escribe en el buscador ya llegó al enviarlo: abre aunque se corte internet', async ({ page }) => {
  await page.goto(SITIO + await lista(page));
  // El nombre de algo que existe: su primera palabra
  const word = (await page.locator('#contenido li a[href^="/producto/"] span.font-medium').first().innerText()).split(/\s/)[0]!;
  const box = page.getByRole('searchbox').first();
  await box.pressSequentially(word, { delay: 60 });
  await page.waitForTimeout(1_000);
  await page.waitForLoadState('networkidle');
  await page.context().setOffline(true);
  await box.press('Enter');
  await expect(page).toHaveURL(/\/buscar\?q=/);
  await expect(page.getByRole('status').first()).toHaveText(/^\d+ productos?/);
  await expect(page.getByRole('searchbox').first()).toHaveValue(word);
  await page.context().setOffline(false);
});

test('las listas que alguien tiene a la vista ya llegaron: abren aunque se corte internet, y ninguna foto es un hueco', async ({ page, isMobile }) => {
  const big = await lista(page);
  for (const [from, to] of [['/', '/catalogo'], ['/catalogo', '/categoria/'], ['/catalogo', '/catalogo/recomendados/2'], [big, `${big}/recomendados/2`]] as const) {
    await page.goto(`${SITIO}${from}`);
    const link = page.locator(`#contenido a[href^="${to}"]:visible`).first();
    // Con pocos productos no hay página 2
    if (!await link.count()) continue;
    const href = (await link.getAttribute('href'))!;
    await link.scrollIntoViewIfNeeded();
    // Un instante para que se note que alguien lo está mirando, y para que llegue
    await page.waitForTimeout(1_500);
    await page.waitForLoadState('networkidle');
    await page.context().setOffline(true);
    await link.click();
    await expect(page).toHaveURL(`${SITIO}${href}`);
    const products = page.locator('#contenido li a[href^="/producto/"]');
    await expect(products.first()).toBeVisible();
    // Se adelantan las de los primeros productos, y alguno puede no tener foto
    for (let i = 0; i < Math.min(4, await products.count()); i++) {
      const photo = products.nth(i).locator('img:not([src^="/figuras/"])');
      if (!await photo.count()) continue;
      await expect(photo).toHaveAttribute('style', /data:image\/webp/);
      // En celular, las de una categoría se piden al abrirla: gastar datos por si acaso no
      if (!isMobile || to === '/catalogo') await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    }
    await page.context().setOffline(false);
  }
});

test('en computador se pasa de página sin fotos de la transición, que demoran el cambio; en celular sí se anima', async ({ page, isMobile }) => {
  await page.addInitScript(() => {
    const real = document.startViewTransition?.bind(document), seen = window as unknown as { moves: number };
    seen.moves = 0;
    if (real) document.startViewTransition = ((...args: Parameters<typeof real>) => { seen.moves++; return real(...args); }) as typeof document.startViewTransition;
  });
  await page.goto(`${SITIO}/referidos`);
  await page.waitForLoadState('networkidle');
  for (const [to, path] of [['/catalogo', /\/catalogo$/], ['/capacitaciones', /\/capacitaciones$/]] as const) {
    await page.locator(`a[href="${to}"]:visible`).first().click();
    await expect(page).toHaveURL(path);
  }
  const moves = await page.evaluate(() => (window as unknown as { moves: number }).moves);
  expect(isMobile ? moves > 0 : moves === 0, `${moves} transiciones`).toBe(true);
});

test('adelantar páginas no llena la consola de avisos, y una lista larga se recorre por números', async ({ page }) => {
  const said: string[] = [];
  page.on('console', (m) => { if (['warning', 'error'].includes(m.type()) && !m.text().includes('Playwright')) said.push(m.text()); });
  await page.goto(`${SITIO}/referidos`);
  await page.waitForLoadState('load');
  await page.locator('a[href="/catalogo"]:visible').first().click();
  await expect(page).toHaveURL(/\/catalogo$/);
  const pages = page.getByRole('navigation', { name: 'Páginas' });
  if (await pages.count()) {
    await pages.getByRole('link', { name: /^Página / }).last().click();
    await expect(page).toHaveURL(/\/catalogo\/recomendados\/\d+$/);
    await expect(pages.getByRole('link', { name: 'Siguiente' })).toHaveCount(0);
    await pages.getByRole('link', { name: 'Página 1', exact: true }).click();
    await expect(page).toHaveURL(/\/catalogo$/);
  }
  // Lo que adelantó y nadie abrió: el navegador se queja a los pocos segundos
  await page.waitForTimeout(6_000);
  expect(said).toEqual([]);
});
