import type { ReactNode } from 'react';

export const Message = ({ title, text, children }: { title: string; text: string; children: ReactNode }) => (
  <div className="grid min-h-[70svh] place-content-center justify-items-center bg-night px-5 py-24 text-center text-white">
    <h1 className="max-w-[18ch] font-display text-[clamp(2rem,1.4rem+2.6vw,3.5rem)] leading-[1.05] font-medium tracking-[-0.03em] text-white">{title}</h1>
    <p className="mt-4 max-w-[44ch] text-pretty text-mist">{text}</p>
    <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
  </div>
);
