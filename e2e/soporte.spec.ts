import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { PANEL, SITIO, entrar } from './comun';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

/** La conversación de punta a punta: la persona en el sitio y el asesor en el panel, cada uno en su navegador. */
const digits = String(Date.now()).slice(-9), person = { name: `Persona ${digits}`, document: `1${digits}`, phone: `3${digits}` };

test('se entra con los datos del registro, se conversa con el asesor y la respuesta avisa con el chat cerrado', async ({ page, browser }) => {
  const joined = await page.request.post(`${SITIO}/api/applicants`, { data: { ...person, answers: { ganancia: 'De un sueldo fijo', pago: 'El viernes de la semana siguiente', credito: 'Nada' }, visitor: randomUUID(), consent: true } });
  expect(joined.ok()).toBe(true);

  await page.goto(SITIO);
  await page.getByRole('button', { name: 'Escríbenos' }).first().click();
  const chat = page.getByRole('dialog', { name: 'Soporte ATHENEA+' });
  // Lo que falta se señala en su casilla
  await chat.getByRole('button', { name: 'Entrar' }).click();
  await expect(chat.getByLabel('Tu cédula')).toBeFocused();
  // Una cédula sin registro no abre nada, y ofrece registrarse
  await chat.getByLabel('Tu cédula').fill(`9${digits}`);
  await chat.getByRole('button', { name: 'Entrar' }).click();
  await expect(chat.getByText('No encontramos un registro con esa cédula.')).toBeVisible();
  await expect(chat.getByRole('link', { name: 'Registrarme' })).toBeVisible();
  await expect(chat.getByRole('textbox')).toHaveCount(1);
  await chat.getByLabel('Tu cédula').fill(person.document);
  await chat.getByRole('button', { name: 'Entrar' }).click();

  await chat.getByRole('textbox', { name: 'Tu mensaje' }).fill('¿Cuándo pagan la comisión?');
  await page.keyboard.press('Enter');
  await expect(chat.getByText('¿Cuándo pagan la comisión?')).toBeVisible();
  await expect(chat.getByText(/Recibimos tu mensaje/)).toBeVisible();
  // Sin conexión no se pierde: queda ahí, y sale al reintentar
  await page.route('**/api/support/messages', (route) => route.abort());
  await chat.getByRole('textbox', { name: 'Tu mensaje' }).fill('Otra cosa más');
  await chat.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(chat.getByText(/^Sin conexión con el servidor/)).toBeVisible();
  await page.unroute('**/api/support/messages');
  await chat.getByRole('button', { name: 'Reintentar' }).click();
  await expect(chat.getByText(/^Sin conexión con el servidor/)).toBeHidden();
  // La foto se ve en grande, y Escape la cierra a ella y no al chat
  await chat.locator('input[type=file]').setInputFiles({ name: 'comprobante.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
  await chat.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(chat.getByText('Enviando…')).toBeHidden();
  await chat.getByRole('button', { name: 'Ver en grande: comprobante.png' }).click();
  await expect(page.getByRole('dialog', { name: 'comprobante.png' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'comprobante.png' })).toBeHidden();
  await expect(chat).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(chat).toBeHidden();

  const team = await (await browser.newContext()).newPage();
  await entrar(team);
  await team.goto(`${PANEL}/panel/soporte?q=${person.document}`);
  await team.getByRole('button', { name: new RegExp(person.name) }).click();
  await expect(team.getByText('¿Cuándo pagan la comisión?').last()).toBeVisible();
  // Abre en lo último, también cuando la foto termina de cargar o al volver de los pedidos
  const log = team.getByRole('log'), fromEnd = () => log.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight);
  await expect.poll(fromEnd).toBeLessThan(5);
  await team.getByRole('button', { name: /^Pedidos/ }).click();
  await expect(log).toBeHidden();
  await team.getByRole('button', { name: /^Pedidos/ }).click();
  await expect.poll(fromEnd).toBeLessThan(5);
  await team.getByRole('textbox', { name: 'Respuesta' }).fill('El viernes de la semana siguiente.');
  await team.keyboard.press('Enter');
  await expect(team.getByText('El viernes de la semana siguiente.').last()).toBeVisible();

  await expect(team.getByText('Enviando…')).toBeHidden();

  await team.getByRole('button', { name: 'Resolver' }).click();
  await expect(team.getByRole('button', { name: 'Reabrir' })).toBeVisible();

  await page.reload();
  await expect(page.getByText('Tienes una respuesta nueva').first()).toBeAttached();
  await page.goto(`${SITIO}/soporte`);
  await expect(page.getByText('El viernes de la semana siguiente.')).toBeVisible();

  // Una licencia agregada en el panel sale en el chat de la persona, y suspendida deja de salir
  await team.getByRole('button', { name: /^Licencias/ }).click();
  await team.getByRole('button', { name: 'Agregar licencia' }).click();
  await team.getByRole('textbox', { name: 'Qué licencia es' }).fill('Game Pass Ultimate');
  await team.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(team.getByText('Quedan 30 días')).toBeVisible();
  const mine = page.getByRole('region', { name: 'Tus licencias' });
  await expect(mine.getByText('Quedan 30 días')).toBeVisible();
  await team.getByRole('button', { name: /^Estado/ }).click();
  await team.getByRole('option', { name: 'Suspendida' }).click();
  await team.getByRole('button', { name: 'Guardar' }).click();
  await expect(mine).toBeHidden({ timeout: 15_000 });
  await expect(page.getByText('Tu licencia Game Pass Ultimate está suspendida.')).toBeVisible();
  await team.context().close();
});
