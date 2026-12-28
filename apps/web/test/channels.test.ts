import type { Channel } from '@athenea/contracts';
import { describe, expect, it } from 'vitest';
import { appNames, byApp, carries, channelUrl, handle, isSoon } from '@/lib/channels';

const wa: Channel = { app: 'whatsapp', name: 'Soporte principal', phone: '573001234567' };
const tg = (path: string): Channel => ({ app: 'telegram', name: 'Soporte', url: `https://t.me/${path}` });
const dc = (path: string): Channel => ({ app: 'discord', name: 'Comunidad', url: `https://${path}` });

describe('líneas de contacto', () => {
  it('el mensaje va escrito donde la app lo permite', () => {
    expect(channelUrl(wa, 'Hola & chao\n¿sí?')).toBe('https://wa.me/573001234567?text=Hola%20%26%20chao%0A%C2%BFs%C3%AD%3F');
    expect(channelUrl(tg('soporte_uno'), 'Hola & chao')).toBe('https://t.me/soporte_uno?text=Hola%20%26%20chao');
    expect(new URL(channelUrl(wa)).searchParams.get('text')).toBe('Hola ATHENEA+, quiero información para vender.');
  });
  it('y donde no, el enlace queda limpio para copiar y pegar', () => {
    for (const channel of [tg('+AbC1dEf2GhI3'), tg('joinchat/AbC1dEf2'), dc('discord.gg/abc-123')]) {
      expect(carries(channel)).toBe(false);
      expect(channelUrl(channel, 'Hola')).toBe((channel as { url: string }).url);
    }
    expect([wa, tg('soporte_uno'), tg('+573001234567')].every(carries)).toBe(true);
  });
  it('cada una se reconoce por su número, usuario o enlace corto', () => {
    expect([wa, { ...wa, phone: '5215512345678' }, tg('soporte_uno'), tg('+573001234567'), tg('+AbC1dEf2GhI3'), dc('discord.gg/abc-123'), dc('discord.com/channels/1/2')].map(handle))
      .toEqual(['300 123 4567', '+5215512345678', '@soporte_uno', '300 123 4567', '', 'discord.gg/abc-123', '']);
  });
  it('una sin enlace todavía se anuncia, pero no se ofrece para escribir', () => {
    const soon: Channel = { app: 'telegram', name: 'Soporte', url: null };
    expect([isSoon(soon), carries(soon), handle(soon)]).toEqual([true, false, 'Muy pronto']);
    expect([wa, tg('soporte_uno'), dc('discord.gg/abc')].some(isSoon)).toBe(false);
    expect([byApp([wa, soon]).length, appNames([wa, soon])]).toEqual([2, 'WhatsApp']);
  });
  it('se agrupan por app, sin repetir el nombre', () => {
    const all = [wa, tg('soporte_uno'), { ...wa, name: 'Soporte secundario' }, dc('discord.gg/abc')];
    expect(byApp(all).map((g) => [g.name, g.channels.length])).toEqual([['WhatsApp', 2], ['Telegram', 1], ['Discord', 1]]);
    expect([appNames(all), appNames([wa])]).toEqual(['WhatsApp, Telegram o Discord', 'WhatsApp']);
  });
});
