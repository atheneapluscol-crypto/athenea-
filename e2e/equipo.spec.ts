import { expect, test, type Page } from '@playwright/test';
import { PANEL, entrar } from './comun';

/** Un equipo trabajando a la vez: cada quien en lo suyo y todos en un mismo producto. No se pierde nada, y queda dicho quién hizo qué. */
const mark = Date.now().toString(36).toUpperCase(), TEAM = ['Bruno', 'Carla', 'Diego', 'Elisa'].map((n) => `${n} ${mark}`), H = { origin: PANEL };
/** El plazo que agrega cada quien al producto de todos. */
const TERMS = ['60 días', '90 días', '120 días', '180 días'];

test('cuatro personas trabajan a la vez y en Personas se ve qué cambió cada una', async ({ browser, page: boss }) => {
  test.setTimeout(150_000);
  await entrar(boss);
  const [category] = await (await boss.request.get(`${PANEL}/api/admin/catalog/categories`)).json(), made: string[] = [], people: string[] = [], pages: Page[] = [];
  const product = async (name: string) => { const r = await boss.request.post(`${PANEL}/api/admin/catalog/products`, { headers: H, data: { name, categoryId: category.id, description: 'Para probar', status: 'DRAFT', imageUrls: [], position: 0, variants: [{ label: '30 días', price: 10_000, available: true }] } }); made.push((await r.json()).id); return made.at(-1)!; };
  try {
    const common = await product(`DE TODOS ${mark}`), own = await Promise.all(TEAM.map((n) => product(`DE ${n}`)));
    for (const name of TEAM) {
      const { code, person } = await (await boss.request.post(`${PANEL}/api/admin/people`, { headers: H, data: { name } })).json(); people.push(person.id);
      const page = await (await browser.newContext({ viewport: { width: 1300, height: 850 } })).newPage(); pages.push(page);
      // Entrar tiene un tope por minuto y por dirección: aquí todos salen de la misma
      await expect(async () => expect((await page.request.post(`${PANEL}/api/auth/login`, { headers: H, data: { code } })).status()).toBe(200)).toPass({ intervals: [0, 5_000], timeout: 70_000 });
    }

    // Cada quien en lo suyo, todos a la vez
    await Promise.all(pages.map(async (page, i) => {
      await page.goto(`${PANEL}/panel/productos/${own[i]}`);
      await page.getByLabel('Precio de 30 días').fill(String(20_000 + i * 1_000));
      await page.getByRole('button', { name: /^Guardar/ }).click();
      await expect(page.getByText('Cambios guardados')).toBeVisible();
    }));

    // Y todos en el mismo, guardando en el mismo momento: quien llega segundo recibe lo del otro y guarda encima
    await Promise.all(pages.map((page) => page.goto(`${PANEL}/panel/productos/${common}`)));
    await expect(boss.getByRole('button', { name: '4 personas más en el panel' })).toBeVisible();
    await Promise.all(pages.map(async (page, i) => {
      await page.getByRole('button', { name: TERMS[i]!, exact: true }).click();
      await page.getByLabel(`Precio de ${TERMS[i]}`).fill(String(30_000 + i * 1_000));
      const save = page.getByRole('button', { name: /^Guardar/ }), pending = page.getByText('Cambios sin guardar', { exact: true });
      await expect(async () => { if (await pending.isVisible()) await save.click({ timeout: 1_000 }); await expect(pending).toBeHidden({ timeout: 1_500 }); }).toPass({ timeout: 30_000 });
    }));
    const { variants } = await (await boss.request.get(`${PANEL}/api/admin/catalog/products/${common}`)).json();
    expect(variants.map((v: { label: string; price: number }) => `${v.label} ${v.price}`).toSorted()).toEqual(['30 días 10000', ...TERMS.map((t, i) => `${t} ${30_000 + i * 1_000}`)].toSorted());
    // Lo que se ve en cada pantalla es lo mismo que quedó guardado
    for (const page of pages) for (const [i, term] of TERMS.entries()) await expect(page.getByLabel(`Precio de ${term}`)).toHaveValue(new RegExp(`3${i}\\.?000`));

    await boss.goto(`${PANEL}/panel/personas`);
    const changes = boss.getByRole('region', { name: 'Cambios' }).first();
    for (const [i, name] of TEAM.entries()) {
      await boss.getByRole('button', { name: `Ver los cambios de ${name}` }).click();
      const rows = changes.getByRole('listitem').filter({ has: boss.locator('time') });
      await expect(rows).toHaveCount(2);
      await expect(rows.nth(0)).toContainText(new RegExp(`^.*${name} cambió De todos ${mark}`, 'i'));
      await expect(rows.nth(0)).toContainText(`Precio de ${TERMS[i]}`);
      await expect(rows.nth(1)).toContainText(new RegExp(`Precio de 30 días.*\\$ 10\\.000.*\\$ 2${i}\\.000`));
    }
  } finally {
    for (const id of made) await boss.request.delete(`${PANEL}/api/admin/catalog/products/${id}`, { headers: H });
    for (const id of people) await boss.request.delete(`${PANEL}/api/admin/people/${id}`, { headers: H });
    for (const page of pages) await page.context().close();
  }
});
