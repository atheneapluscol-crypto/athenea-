import { describe, expect, it } from 'vitest';
import { buildAutoReply, businessHoursMessage, detectLicenseDelivery } from '../../src/modules/support/auto-reply.js';

describe('respuesta automática de soporte', () => {
  it('envía el horario real de atención cuando no hay respuesta reciente', () => {
    const reply = buildAutoReply({ activeHuman: false, recentBotReplyAt: null });
    expect(reply?.text).toContain('8 a. m.');
    expect(reply?.text).toContain('10 p. m.');
    expect(reply?.needsHuman).toBe(true);
  });

  it('no interrumpe cuando un asesor ya está atendiendo', () => {
    expect(buildAutoReply({ activeHuman: true, recentBotReplyAt: null })).toBeNull();
  });

  it('no repite el horario antes de 6 horas', () => {
    const now = new Date('2027-01-01T15:00:00Z');
    const recent = new Date('2027-01-01T12:00:00Z');
    expect(buildAutoReply({ activeHuman: false, recentBotReplyAt: recent, now })).toBeNull();
  });

  it('vuelve a enviar el horario después de 6 horas', () => {
    const now = new Date('2027-01-01T20:00:00Z');
    const old = new Date('2027-01-01T12:00:00Z');
    expect(buildAutoReply({ activeHuman: false, recentBotReplyAt: old, now })?.text).toBe(businessHoursMessage());
  });

  it('detecta cuando el asesor entrega una licencia en el chat', () => {
    expect(detectLicenseDelivery('Licencia activada para tu cuenta')).toBe(true);
    expect(detectLicenseDelivery('Usuario: demo@mail.com\nClave: 1234')).toBe(true);
    expect(detectLicenseDelivery('Hola, ya revisamos tu consulta')).toBe(false);
  });
});
