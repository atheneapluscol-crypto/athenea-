import type { SupportOrder } from '@athenea/contracts';
import { expect, it } from 'vitest';
import { buildAutoReply } from '../../src/modules/support/auto-reply.js';

const sampleOrder: SupportOrder = {
  id: '0192f0a0-1111-7222-8333-944455556666',
  code: 'K7M2XQ4P',
  total: 37000,
  status: 'IN_PROGRESS',
  statusNote: 'En validación',
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T12:00:00.000Z',
  items: [{ id: '0192f0a0-1111-7222-8333-944455556667', productName: 'Game Pass', variantLabel: '30 días', unitPrice: 37000, quantity: 1 }],
};

it('responde con el estado exacto cuando el usuario pregunta por un código de pedido propio', () => {
  const reply = buildAutoReply('Como va mi pedido k7m2xq4p?', { registered: true, orders: [sampleOrder], activeHuman: true });
  expect(reply?.text).toContain('K7M2XQ4P');
  expect(reply?.text).toContain('En proceso');
  expect(reply?.text).toContain('En validación');
  expect(reply?.needsHuman).toBe(false);
});

it('lista los pedidos recientes al tocar Mis pedidos para un usuario registrado', () => {
  const reply = buildAutoReply('Mis pedidos', { registered: true, orders: [sampleOrder], activeHuman: false });
  expect(reply?.text).toContain('K7M2XQ4P');
  expect(reply?.meta.quickReplies).toContain('Hablar con un asesor');
});

it('pide registrarse en /unirme cuando un usuario sin registro pide sus pedidos', () => {
  const reply = buildAutoReply('Mis pedidos', { registered: false, orders: [], activeHuman: false });
  expect(reply?.meta.link?.href).toBe('/unirme');
});

it('responde comisiones y pagos sin escalar innecesariamente', () => {
  const reply = buildAutoReply('¿Cuándo pagan las comisiones?', { registered: true, orders: [], activeHuman: false });
  expect(reply?.text).toContain('viernes');
  expect(reply?.needsHuman).toBe(false);
});

it('escala a asesor humano cuando el usuario lo solicita', () => {
  const reply = buildAutoReply('Hablar con un asesor', { registered: true, orders: [], activeHuman: false });
  expect(reply?.needsHuman).toBe(true);
});

it('no interrumpe con fallback cuando un asesor ya atiende el chat', () => {
  const reply = buildAutoReply('Ya te adjunto los datos en un momento', { registered: true, orders: [], activeHuman: true });
  expect(reply).toBeNull();
});

it('deja la consulta en espera de asesor ante un mensaje libre sin asesor activo', () => {
  const reply = buildAutoReply('Necesito un caso muy especial fuera de lista', { registered: true, orders: [], activeHuman: false });
  expect(reply?.needsHuman).toBe(true);
});
