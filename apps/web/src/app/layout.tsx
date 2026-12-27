import type { Metadata, Viewport } from 'next';
import { GeistSans } from 'geist/font/sans';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = { title: { default: 'ATHENEA+', template: '%s · ATHENEA+' } };
export const viewport: Viewport = { themeColor: '#eef1f5' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="es-CO" className={GeistSans.variable}><body>{children}</body></html>;
}
