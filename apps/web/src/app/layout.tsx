import type { Metadata, Viewport } from 'next';
import { GeistSans } from 'geist/font/sans';
import type { ReactNode } from 'react';
import { Fresh } from '@/components/fresh';
import { SITE_URL } from '@/lib/env';
import './globals.css';

export const metadata: Metadata = { metadataBase: new URL(SITE_URL), title: { default: 'ATHENEA+', template: '%s · ATHENEA+' } };
export const viewport: Viewport = { themeColor: '#eef1f5' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="es-CO" suppressHydrationWarning data-scroll-behavior="smooth" className={GeistSans.variable}><body>{children}<Fresh /></body></html>;
}
