import type { Channel } from '@athenea/contracts';
import { describe, expect, it } from 'vitest';
import { sortOut } from '@/lib/channels';

const channel = (app: Channel['app'], name: string, url: string | null = null) => ({ app, name, url }) as Channel;

describe('otros canales, en el pie', () => {
  it('una app sin ningún enlace se anuncia una sola vez, aunque vaya a tener varias líneas', () => {
    expect(sortOut([channel('telegram', 'Principal'), channel('telegram', 'Secundaria'), channel('discord', 'Comunidad')])).toEqual({ open: [], soon: ['telegram', 'discord'] });
  });
  it('con su primer enlace pasa a las que se pueden abrir y deja de anunciarse', () => {
    expect(sortOut([channel('telegram', 'Principal', 'https://t.me/uno'), channel('telegram', 'Secundaria'), channel('discord', 'Comunidad')]))
      .toEqual({ open: [{ app: 'telegram', url: 'https://t.me/uno', label: 'Telegram' }], soon: ['discord'] });
  });
  it('una app que esta versión no conoce no tumba la página', () => {
    expect(sortOut([channel('whatsapp' as Channel['app'], 'De antes'), channel('discord', 'Comunidad')])).toEqual({ open: [], soon: ['discord'] });
  });
  it('dos de la misma app se distinguen por su nombre', () => {
    expect(sortOut([channel('telegram', 'Principal', 'https://t.me/uno'), channel('telegram', 'Secundaria', 'https://t.me/dos')]).open.map((o) => o.label)).toEqual(['Telegram: Principal', 'Telegram: Secundaria']);
  });
});
