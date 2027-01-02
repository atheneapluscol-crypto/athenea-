import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { Ahead } from '@/components/site/ahead';
import { AppShell } from '@/components/site/app';
import { ChannelsProvider } from '@/components/site/channels';
import { Footer } from '@/components/site/footer';
import { Header } from '@/components/site/header';
import { ImageRetry } from '@/components/site/image-retry';
import { MemberMark } from '@/components/site/members';
import { TabBar } from '@/components/site/tab-bar';
import { EARLY } from '@/lib/app';
import { getSite } from '@/lib/public-api';
import './hero.css';
import './site.css';

const grotesk = localFont({ src: '../../fonts/space-grotesk-latin.woff2', weight: '300 700', variable: '--font-grotesk' });
// `cover`: en un iPhone la página llega hasta los bordes, y `--top` y `--tabs` le dejan su espacio al reloj y a la barra de gestos
export const viewport: Viewport = { themeColor: '#030917', viewportFit: 'cover' };
// Se puede instalar y abre como una app: `public/manifest.webmanifest`, `public/sw.js` y `components/site/app.tsx`
export const metadata: Metadata = { manifest: '/manifest.webmanifest', appleWebApp: { capable: true, title: 'ATHENEA+', statusBarStyle: 'black-translucent' }, other: { 'apple-mobile-web-app-capable': 'yes' } };

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const { contact, channels, faqs, tools } = await getSite();
  const links = [
    { href: '/', label: 'Inicio' },
    { href: '/catalogo', label: 'Catálogo' },
    { href: '/capacitaciones', label: 'Capacitaciones' },
    { href: '/referidos', label: 'Referidos' },
    { href: '/soporte', label: 'Soporte' },
    ...(tools.length ? [{ href: '/#gestiones', label: 'Gestiones' }] : []),
    ...(faqs.length ? [{ href: '/#preguntas', label: 'Preguntas' }] : []),
    { href: '#contacto', label: 'Contacto' },
  ];
  return (
    <div className={`site ${grotesk.variable} flex min-h-dvh flex-col`}>
      <script dangerouslySetInnerHTML={{ __html: EARLY }} />
      <MemberMark />
      <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-ink">Ir al contenido</a>
      <ChannelsProvider channels={channels}>
        <Header links={links} />
        <main id="contenido" className="flex-1">{children}</main>
        <ImageRetry />
        <Ahead />
        <AppShell />
        <Footer contact={contact} channels={channels} links={links.filter((l) => !l.href.startsWith('#'))} />
        <TabBar tools={tools.length > 0} />
      </ChannelsProvider>
    </div>
  );
}
