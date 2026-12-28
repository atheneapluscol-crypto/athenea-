import { expect, type Page } from '@playwright/test';

export const SITIO = process.env.SITIO ?? 'http://localhost:4800', PANEL = process.env.PANEL ?? 'http://panel.localhost:4800';
export const CORREO = process.env.CORREO ?? 'dueno@athenea.test', CLAVE = process.env.CLAVE ?? 'clave-de-prueba-e2e';

export async function entrar(page: Page) {
  await page.goto(`${PANEL}/panel/entrar`);
  await page.getByLabel('Correo').fill(CORREO);
  await page.getByLabel('Contraseña', { exact: true }).fill(CLAVE);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Resumen' })).toBeVisible();
}

/** Todo lo que el navegador se queja mientras se usa la página. */
export function quejas(page: Page) {
  const found: string[] = [];
  page.on('pageerror', (e) => found.push(`error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') found.push(`consola: ${m.text()} ${m.location().url}`); });
  page.on('response', (r) => { if (r.status() >= 500) found.push(`${r.status()} ${r.url()}`); });
  return found;
}
