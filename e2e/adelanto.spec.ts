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
    const products = page.locator('#contenido li a[href^="/producto/"]'), photos = products.locator('img:not([src^="/figuras/"])');
    await expect(products.first()).toBeVisible();
    for (let i = 0; i < Math.min(4, await photos.count()); i++) {
      await expect(photos.nth(i)).toHaveAttribute('style', /data:image\/webp/);
      // En celular, las de una categoría se piden al abrirla: gastar datos por si acaso no
      if (!isMobile || to === '/catalogo') await expect.poll(() => photos.nth(i).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    }
    await page.context().setOffline(false);
  }
});
