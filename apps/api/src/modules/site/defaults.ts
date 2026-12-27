import type { SiteKey, SiteValue } from '@athenea/contracts';

const weekday = { open: true, from: '08:00', to: '22:00' };
const weekend = { open: true, from: '09:00', to: '22:00' };

/** Lo que se muestra mientras el administrador no guarde su propio contenido. */
export const SITE_DEFAULTS: { [K in SiteKey]: SiteValue<K> } = {
  announcement: { enabled: true, text: '🚀 ¡MÁS VENTAS, MÁS OPORTUNIDADES, MÁS GANANCIAS! 💎', background: '#111827', color: '#ffffff' },
  hero: { title: 'ATHENEA+', subtitle: 'Conectamos, escuchamos y vendemos', bannerUrl: null, bannerMobileUrl: null, logoUrl: null },
  contact: {
    whatsapp: '573028219763', instagram: 'https://instagram.com/atheneaplusco',
    facebook: 'https://www.facebook.com/share/1Kc39qyPh3/', tiktok: 'https://tiktok.com/@atheneaplusco',
    hours: { monday: weekday, tuesday: weekday, wednesday: weekday, thursday: weekday, friday: weekday, saturday: weekend, sunday: weekend },
  },
  faqs: [],
  legal: { version: 'sin-publicar', terms: 'Pendiente de publicar.', privacy: 'Pendiente de publicar.' },
  tools: [],
  catalogAccess: { mode: 'public' },
};
