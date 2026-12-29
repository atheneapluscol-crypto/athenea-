import { expect, test } from '@playwright/test';
import { PANEL, entrar } from './comun';

/** Si falla «lo que sigue» al bajar por los productos, lo que ya estaba no se mueve, no se insiste solo y se puede reintentar. */
test('una carga que falla al bajar no deshace la lista ni insiste sin parar', async ({ page }) => {
  await entrar(page);
  const headers = { origin: PANEL }, [category] = await (await page.request.get(`${PANEL}/api/admin/catalog/categories`)).json();
  const made = await (await page.request.post(`${PANEL}/api/admin/catalog/products`, { headers, data: { name: `LISTA ${Date.now()}`, categoryId: category.id, description: 'Para probar', status: 'DRAFT', imageUrls: [], position: 0, variants: [{ label: '30 días', price: 10_000, available: true }] } })).json();
  let asked = 0, broken = true;
  await page.route(/\/api\/admin\/catalog\/products\?/, async (route) => {
    if (new URL(route.request().url()).searchParams.get('page') !== '1') {
      asked++;
      return broken ? route.fulfill({ status: 429, json: { message: 'Demasiadas peticiones' } }) : route.continue();
    }
    // La base de prueba tiene pocos: se anuncia que hay más para que la página los pida
    const response = await route.fetch(), body = await response.json();
    return route.fulfill({ response, json: { ...body, total: Math.max(body.total, body.pageSize + 1) } });
  });
  try {
    for (const [path, list] of [['/panel/productos', page.locator('#contenido')], [`/panel/productos/${made.id}`, page.getByRole('complementary', { name: 'Lista de productos' })]] as const) {
      asked = 0; broken = true;
      await page.goto(PANEL + path);
      const cards = list.getByRole('listitem').filter({ has: page.locator('a[href^="/panel/productos/"]') }), retry = list.getByRole('button', { name: 'Reintentar' });
      await expect(cards.first()).toBeVisible();
      const before = await cards.count();
      await expect(async () => { await cards.last().scrollIntoViewIfNeeded(); await expect(retry).toBeVisible({ timeout: 500 }); }).toPass();
      const at = await cards.last().boundingBox();
      await page.waitForTimeout(1_500);
      expect(asked).toBe(1);
      expect(await cards.count()).toBe(before);
      expect(await cards.last().boundingBox()).toEqual(at);
      broken = false;
      await retry.click();
      await expect(retry).toBeHidden();
      expect(await cards.count()).toBeGreaterThanOrEqual(before);
    }
  } finally { await page.request.delete(`${PANEL}/api/admin/catalog/products/${made.id}`, { headers }); }
});
