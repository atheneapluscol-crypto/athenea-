import { expect, test } from '@playwright/test';
import { SITIO } from './comun';

// Aparte de paginas.spec: allá se interceptan direcciones, y entonces el navegador de prueba no guarda nada
test('las listas que alguien tiene a la vista ya llegaron: abren aunque se corte internet, y ninguna foto es un hueco', async ({ page, isMobile }) => {
  for (const [from, to] of [['/', '/catalogo'], ['/catalogo', '/categoria/'], ['/catalogo', '/catalogo/recomendados/2']] as const) {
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
    await expect(page).toHaveURL(`${SITIO}${href}`, { timeout: 2_000 });
    const photos = page.locator('#contenido li a[href^="/producto/"] img');
    for (let i = 0; i < Math.min(4, await photos.count()); i++) {
      await expect(photos.nth(i)).toHaveAttribute('style', /data:image\/webp/);
      // En celular, las de una categoría se piden al abrirla: gastar datos por si acaso no
      if (!isMobile || to === '/catalogo') await expect.poll(() => photos.nth(i).evaluate((img: HTMLImageElement) => img.naturalWidth), { timeout: 2_000 }).toBeGreaterThan(0);
    }
    await page.context().setOffline(false);
  }
});
