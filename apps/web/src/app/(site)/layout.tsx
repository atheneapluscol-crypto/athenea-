import type { Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { ChannelsProvider } from '@/components/site/channels';
import { Footer } from '@/components/site/footer';
import { Header } from '@/components/site/header';
import { ImageRetry } from '@/components/site/image-retry';
import { getCourses, getLive, getSite } from '@/lib/public-api';
import { joining, optional } from '@/lib/training';
import './hero.css';
import './site.css';

const grotesk = localFont({ src: '../../fonts/space-grotesk-latin.woff2', weight: '300 700', variable: '--font-grotesk' });
export const viewport: Viewport = { themeColor: '#030917' };

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const [{ contact, channels, hero, faqs, tools }, courses, sessions] = await Promise.all([getSite(), getCourses(), getLive()]);
  const join = joining(courses), links = [
    { href: '/catalogo', label: 'Catálogo' },
    ...(join ? [{ href: '/unirme', label: 'Únete', under: `/capacitaciones/${join.slug}/` }] : []),
    ...(optional(courses).length || sessions.length ? [{ href: '/capacitaciones', label: 'Capacitaciones' }] : []),
    { href: '/referidos', label: 'Referidos' },
    ...(tools.length ? [{ href: '/#gestiones', label: 'Gestiones' }] : []),
    ...(faqs.length ? [{ href: '/#preguntas', label: 'Preguntas' }] : []),
    { href: '#contacto', label: 'Contacto' },
  ];
  return (
    <div className={`site ${grotesk.variable} flex min-h-dvh flex-col`}>
      <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-ink">Ir al contenido</a>
      <ChannelsProvider channels={channels}>
        <Header links={links} logo={hero.logoUrl} />
        <main id="contenido" className="flex-1">{children}</main>
        <ImageRetry />
        <Footer contact={contact} channels={channels} links={links.filter((l) => !l.href.startsWith('#'))} />
      </ChannelsProvider>
    </div>
  );
}
