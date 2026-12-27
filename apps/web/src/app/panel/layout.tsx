import type { ReactNode } from 'react';
import { Look } from '@/components/look';
import { Providers } from '@/components/shell';

export const metadata = { title: 'Panel', robots: { index: false, follow: false } };
export default function PanelLayout({ children }: { children: ReactNode }) { return <Providers><Look />{children}</Providers>; }
