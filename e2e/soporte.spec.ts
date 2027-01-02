import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { PANEL, SITIO, entrar } from './comun';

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
  // La cédula de otra persona no abre nada
  await chat.getByLabel('Tu cédula').fill(person.document);
  await chat.getByLabel('Tu WhatsApp').fill('3000000000');
  await chat.getByRole('button', { name: 'Entrar' }).click();
  await expect(chat.getByText('No encontramos un registro con esa cédula y ese número.')).toBeVisible();
  await chat.getByLabel('Tu WhatsApp').fill(person.phone);
  await chat.getByRole('button', { name: 'Entrar' }).click();

  await chat.getByRole('textbox', { name: 'Tu mensaje' }).fill('¿Cuándo pagan la comisión?');
  await page.keyboard.press('Enter');
  await expect(chat.getByText('¿Cuándo pagan la comisión?')).toBeVisible();
  await expect(chat.getByText(/Horario de atención/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(chat).toBeHidden();

  const team = await (await browser.newContext()).newPage();
  await entrar(team);
  await team.goto(`${PANEL}/panel/soporte?q=${person.document}`);
  await team.getByRole('button', { name: new RegExp(person.name) }).click();
  await expect(team.getByText('¿Cuándo pagan la comisión?').last()).toBeVisible();
  await team.getByRole('textbox', { name: 'Respuesta' }).fill('El viernes de la semana siguiente.');
  await team.keyboard.press('Enter');
  await expect(team.getByText('El viernes de la semana siguiente.').last()).toBeVisible();

  await page.reload();
  await expect(page.getByText('Tienes una respuesta nueva').first()).toBeAttached();
  await page.goto(`${SITIO}/soporte`);
  await expect(page.getByText('El viernes de la semana siguiente.')).toBeVisible();
  await team.context().close();
});
