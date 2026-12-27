import { Suspense, type ReactNode } from 'react';
import { Brand } from '@/components/shell';

export default function AccessLayout({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-[23rem]"><div className="mb-8 flex justify-center"><Brand /></div><Suspense>{children}</Suspense></div>
    </main>
  );
}
