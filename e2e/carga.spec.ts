import { expect, test } from '@playwright/test';
import { PANEL, SITIO, entrar, quejas } from './comun';

/** La plantilla de la Tienda, de principio a fin: se revisa cada producto, se le pone foto, se deja uno por fuera, y lo que tienen dos proveedores sale una sola vez, con sus opciones y sin decir de quién es. */
test('la lista de la Tienda se revisa, recibe sus fotos y sale en la página', async ({ page }) => {
  const mark = `PT${Date.now().toString(36).toUpperCase()}`, sku = (n: number) => `${mark}-${String.fromCharCode(64 + n)}`, bad = quejas(page), section = `Prueba ${mark}`;
  const photo = await (await page.request.get(`${SITIO}/icon.png`)).body(), file = (name: string) => ({ name, mimeType: 'image/png', buffer: photo });
  const row = (n: number, name: string, city: string, price: string, who = 'Uno') => `"${sku(n)}";"${section}";"${name}";"${city}";"${price}";"${city === 'Sin bodega' ? city : `Depósito ${mark}`}";"${who} ${mark}"`;
  await entrar(page);
  await page.goto(`${PANEL}/panel/carga`);
  await page.getByLabel('Archivo de productos').setInputFiles({ name: 'tienda.csv', mimeType: 'text/csv', buffer: Buffer.from(`\ufeff"SKU";"CATEGORIA";"NOMBRE";"BODEGA";"PRECIO";"NOMBRE BODEGA";"PROVEEDOR"\n${[
    row(1, `combo caneca ${mark}⚡`, 'BOGOTA', '103000'), row(2, `Linterna ${mark}`, 'Sin bodega', '30000'), row(3, `Únete al grupo ${mark}`, 'BOGOTA', ''), row(4, `Cama gato ${mark}`, 'BOGOTA', '58000'), row(5, `CAMA  gato ${mark}`, 'CALI', '149000', 'Dos')].join('\n')}\n`) });

  // Cada producto, como la tarjeta de la página, y con lo suyo de adentro
  const tile = (name: string) => page.getByRole('listitem').filter({ has: page.getByRole('button', { name: new RegExp(`^Ver ${name}`) }) });
  await expect(page.getByText('todos sin foto')).toBeVisible();
  await expect(tile('combo caneca')).toContainText(`Combo caneca ${mark}`);
  for (const text of ['$ 103.000', sku(1), `Uno ${mark}`]) await expect(tile('combo caneca')).toContainText(text);

  // El que no trae precio se ve, y se deja por fuera
  await page.getByRole('button', { name: /^Sin precio/ }).click();
  await expect(page.getByRole('button', { name: /^Ver / })).toHaveCount(1);
  await tile('Únete al grupo').hover();
  await page.getByRole('button', { name: /^No subir Únete/ }).click();
  await page.getByRole('button', { name: /^Todos/ }).click();
  await expect(page.getByRole('button', { name: 'Subir 3 productos' })).toBeVisible();

  // Lo que tienen dos proveedores es un solo producto. Se puede separar, y volver a juntar
  await page.getByRole('button', { name: /^Precios muy distintos/ }).click();
  await expect(tile('Cama gato')).toContainText('2 opciones');
  await page.getByRole('button', { name: /^Ver Cama gato/ }).click();
  for (const text of [`Uno ${mark} · Depósito ${mark} · BOGOTA · ${sku(4)}`, `Dos ${mark} · Depósito ${mark} · CALI · ${sku(5)}`]) await expect(page.getByRole('dialog')).toContainText(text);
  await page.getByRole('button', { name: 'Separarlos' }).click();
  await expect(page.getByRole('button', { name: 'Subir 4 productos' })).toBeVisible();
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByRole('button', { name: 'Subir 3 productos' })).toBeVisible();
  await page.getByRole('button', { name: /^Todos/ }).click();

  // Una foto desde su ficha, y las demás todas juntas: cada una sabe de quién es por su nombre
  await page.getByRole('button', { name: /^Ver Cama gato/ }).click();
  const card = page.getByRole('dialog', { name: /Cama gato/ });
  await expect(card).toContainText('Producto nuevo');
  await card.getByLabel('Archivo de imagen').setInputFiles(file('cualquiera.png'));
  await expect(card.getByRole('img', { name: 'Foto del producto' })).toBeVisible();
  await card.getByRole('button', { name: 'Cerrar' }).click();
  await page.getByLabel('Fotos de varios productos').setInputFiles([file(`${sku(1)}.png`), file(`${sku(1).toLowerCase()}-2.png`), file(`${sku(2)}.png`), file('IMG_2031.png')]);
  await expect(page.getByText('2 productos quedaron con su foto')).toBeVisible();
  await page.getByText('no coinciden con ningún SKU ni nombre').click();
  await expect(page.getByText('IMG_2031.png')).toBeVisible();
  await expect(page.getByText('sin foto', { exact: false })).toHaveCount(0);

  await page.getByRole('button', { name: 'Subir 3 productos' }).click();
  await expect(page.getByText('3 productos ya están en el catálogo')).toBeVisible({ timeout: 30_000 });

  // En la página: su sección, su foto y su precio. Ni el SKU, ni la bodega, ni el proveedor
  const inside = new RegExp(`${mark}-[A-E]|Sin bodega|BOGOTA|CALI|(Uno|Dos|Depósito) ${mark}`);
  const slug = `prueba-${mark.toLowerCase()}`;
  // La página se entera un instante después: hasta entonces la sección no existe
  await expect.poll(async () => (await page.request.get(`${SITIO}/categoria/${slug}`)).status(), { timeout: 20_000 }).toBe(200);
  await expect(async () => { await page.goto(`${SITIO}/categoria/${slug}`); await expect(page.locator('.card')).toHaveCount(3, { timeout: 1000 }); }).toPass({ timeout: 20_000 });
  await expect(page.locator('.card').first()).toContainText(`Combo caneca ${mark}`);
  await expect(page.locator('.card img')).toHaveCount(3);
  expect(await page.content()).not.toMatch(inside);
  await page.locator('.card').first().click();
  await expect(page.locator('.price')).toHaveText(/103\.000/);
  expect(await page.content()).not.toMatch(inside);
  await page.goto(`${SITIO}/categoria/${slug}`);
  await page.locator('.card').filter({ hasText: 'Cama gato' }).click();
  await page.getByRole('radio', { name: /^Opción 2/ }).check();
  await expect(page.locator('.price')).toHaveText(/149\.000/);
  expect(await page.content()).not.toMatch(inside);
  expect((await (await page.request.get(`${SITIO}/api/catalog/products?q=${sku(1)}`)).json()).total).toBe(0);

  // En el panel sí: se busca por SKU o por proveedor, y la ficha dice de quién es cada opción
  const { items } = await (await page.request.get(`${PANEL}/api/admin/catalog/products?q=${mark.toLowerCase()}`)).json();
  expect(items).toHaveLength(3);
  const cama = (await (await page.request.get(`${PANEL}/api/admin/catalog/products?q=${encodeURIComponent(`dos ${mark}`)}`)).json()).items;
  expect(cama).toHaveLength(1);
  await page.goto(`${PANEL}/panel/productos/${items.find((i: { id: string }) => i.id !== cama[0].id).id}`);
  await expect(page.getByLabel('Proveedor')).toHaveValue(`Uno ${mark}`);
  await page.goto(`${PANEL}/panel/productos/${cama[0].id}`);
  await expect(page.getByLabel('Proveedor de Opción 2')).toHaveValue(`Dos ${mark}`);
  await expect(page.getByLabel('Bodega de Opción 2')).toHaveValue(`Depósito ${mark} · CALI`);
  await page.request.patch(`${PANEL}/api/admin/catalog/products`, { headers: { origin: PANEL }, data: { ids: items.map((i: { id: string }) => i.id), status: 'ARCHIVED' } });
  // La sección de la prueba queda oculta: vacía saldría como «Muy pronto»
  const { id, name, parentId, position } = (await (await page.request.get(`${PANEL}/api/admin/catalog/categories`)).json()).find((c: { slug: string }) => c.slug === slug);
  expect((await page.request.put(`${PANEL}/api/admin/catalog/categories/${id}`, { headers: { origin: PANEL }, data: { name, slug, parentId, position, isActive: false } })).ok()).toBe(true);
  expect(bad).toEqual([]);
});
