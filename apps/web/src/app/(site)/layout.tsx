import type { Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { Footer } from '@/components/site/footer';
import { Header } from '@/components/site/header';
import { ImageRetry } from '@/components/site/image-retry';
import { whatsappLink } from '@/lib/copy';
import { getCourses, getLive, getSite } from '@/lib/public-api';
import './hero.css';
import './site.css';

const grotesk = localFont({ src: '../../fonts/space-grotesk-latin.woff2', weight: '300 700', variable: '--font-grotesk' });
export const viewport: Viewport = { themeColor: '#030917' };

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const [{ announcement, contact, hero, faqs, tools }, courses, sessions] = await Promise.all([getSite(), getCourses(), getLive()]);
  const links = [
    { href: '/catalogo', label: 'Catálogo' },
    ...(courses.length || sessions.length ? [{ href: '/capacitaciones', label: 'Capacitaciones' }] : []),
    { href: '/referidos', label: 'Referidos' },
    ...(tools.length ? [{ href: '/#gestiones', label: 'Gestiones' }] : []),
    ...(faqs.length ? [{ href: '/#preguntas', label: 'Preguntas' }] : []),
    { href: '#contacto', label: 'Contacto' },
  ];
  return (
    <div className={`site ${grotesk.variable} flex min-h-dvh flex-col`}>
      <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-ink">Ir al contenido</a>
      {announcement.enabled ? <p className="px-5 py-2 text-center text-sm text-balance [overflow-wrap:anywhere]" style={{ background: announcement.background, color: announcement.color }}>{announcement.text}</p> : null}
      <Header links={links} logo={hero.logoUrl} whatsapp={whatsappLink(contact.whatsapp)} />
      <main id="contenido" className="flex-1">{children}</main>
      <ImageRetry />
      <Footer contact={contact} links={links.filter((l) => !l.href.startsWith('#'))} />
    </div>
  );
}
