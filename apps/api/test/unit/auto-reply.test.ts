import { describe, expect, it } from 'vitest';
import { buildAutoReply, closedSince, detectLicenseDelivery, receivedMessage } from '../../src/modules/support/auto-reply.js';

const at = (iso: string) => new Date(iso);
describe('respuesta automática de soporte', () => {
  it('dice cuándo le contestan según el día y la hora de Colombia', () => {
    // 2027-01-01 es viernes; atienden de 8 a 22, y sábado y domingo de 9 a 22
    expect(receivedMessage(at('2027-01-01T15:00:00Z'))).toBe('Recibimos tu mensaje. Un asesor te contesta por aquí.');
    expect(receivedMessage(at('2027-01-01T11:00:00Z'))).toContain('Te atendemos hoy desde las 8 a. m.');
    expect(receivedMessage(at('2027-01-02T03:30:00Z'))).toContain('Te atendemos mañana sábado desde las 9 a. m.');
    expect(receivedMessage(at('2027-01-02T05:30:00Z'))).toContain('Te atendemos hoy desde las 9 a. m.');
    expect(receivedMessage(at('2027-01-04T03:30:00Z'))).toContain('Te atendemos mañana lunes desde las 8 a. m.');
  });

  it('calla si un asesor escribió hace poco o si ya lo dijo, y vuelve a hablar después', () => {
    const now = at('2027-01-01T20:00:00Z'), recent = at('2027-01-01T17:00:00Z'), old = at('2027-01-01T12:00:00Z');
    expect(buildAutoReply({ advisorAt: null, recentBotReplyAt: null, now })).toBe(receivedMessage(now));
    expect(buildAutoReply({ advisorAt: recent, recentBotReplyAt: null, now })).toBeNull();
    expect(buildAutoReply({ advisorAt: null, recentBotReplyAt: recent, now })).toBeNull();
    expect(buildAutoReply({ advisorAt: old, recentBotReplyAt: old, now })).toBe(receivedMessage(now));
  });

  it('fuera de horario siempre lo dice, una vez por noche', () => {
    // Cierran a las 10 p. m., que en UTC son las 3 a. m. del día siguiente
    const night = at('2027-01-05T03:30:00Z'), before = at('2027-01-05T02:30:00Z'), after = at('2027-01-05T03:10:00Z'), dawn = at('2027-01-05T10:30:00Z'), away = 'fuera del horario de atención';
    expect(closedSince(night)).toEqual(at('2027-01-05T03:00:00Z'));
    expect(closedSince(dawn)).toEqual(at('2027-01-05T03:00:00Z'));
    expect(closedSince(before)).toBeNull();
    // Lo que se habló antes de cerrar no cuenta
    expect(buildAutoReply({ advisorAt: before, recentBotReplyAt: before, now: night })).toContain(away);
    // Ya se lo dijeron esta noche, o un asesor sigue contestando
    expect(buildAutoReply({ advisorAt: null, recentBotReplyAt: after, now: dawn })).toBeNull();
    expect(buildAutoReply({ advisorAt: after, recentBotReplyAt: null, now: night })).toBeNull();
    expect(buildAutoReply({ advisorAt: after, recentBotReplyAt: null, now: dawn })).toContain(away);
  });

  it('detecta cuando el asesor entrega una licencia en el chat', () => {
    expect(detectLicenseDelivery('Licencia activada para tu cuenta')).toBe(true);
    expect(detectLicenseDelivery('Usuario: demo@mail.com\nClave: 1234')).toBe(true);
    expect(detectLicenseDelivery('Listo. Tu licencia ya quedó activada.')).toBe(true);
    expect(detectLicenseDelivery('PIN: 4821')).toBe(true);
  });

  it('no da por entregado lo que apenas pregunta o aclara', () => {
    for (const text of ['Hola, ya revisamos tu consulta', '¿Me confirmas tu correo: el de siempre?', 'Te falta enviarme el usuario: el que usas en la TV', '¿Ya tienes la licencia activa?', 'Tu licencia no quedó activada todavía', 'La licencia aún no está lista', 'Clave:']) expect(detectLicenseDelivery(text), text).toBe(false);
  });
});
