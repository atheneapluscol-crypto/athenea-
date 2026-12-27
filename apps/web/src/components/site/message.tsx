import type { ReactNode } from 'react';
import { headline } from './parts';

export const Message = ({ title, text, children }: { title: string; text: string; children: ReactNode }) => (
  <div className="grid min-h-[70svh] place-content-center justify-items-center bg-night px-5 py-24 text-center text-white">
    <h1 className={`max-w-[18ch] ${headline(title)}`}>{title}</h1>
    <p className="mt-4 max-w-[40ch] text-lead text-pretty text-mist md:mt-5">{text}</p>
    <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
  </div>
);
