import { IconChevronRight } from '@tabler/icons-react';
import Image from 'next/image';
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { plain } from '@/lib/copy';
import { Glyph } from './glyphs';

const BUTTON = 'inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full px-6 text-base font-medium whitespace-nowrap transition-[background-color,border-color,transform] duration-200 active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100';
const LOOKS = {
  cyan: 'bg-cyan text-night hover:bg-white',
  ink: 'bg-ink text-white hover:bg-ink-soft',
  white: 'bg-white text-ink hover:bg-ice',
  'outline-dark': 'border border-white/25 text-white hover:border-white/60 hover:bg-white/8',
  outline: 'border border-line-strong text-ink hover:border-ink hover:bg-ice',
};
export const siteButton = (look: keyof typeof LOOKS, extra = '') => `${BUTTON} ${LOOKS[look]} ${extra}`;

export const Wrap = ({ className = '', ...props }: ComponentProps<'div'>) => <div className={`mx-auto w-full max-w-[78rem] px-5 md:px-10 ${className}`} {...props} />;
export const H2 = ({ className = '', ...props }: ComponentProps<'h2'>) => <h2 className={`font-display text-[clamp(1.75rem,1.2rem+2.2vw,3rem)] leading-[1.08] font-medium tracking-[-0.03em] ${className}`} {...props} />;

const HOSTS = new Set((process.env.IMAGE_HOSTS ?? '').split(','));
/** Optimiza las imágenes de nuestro almacenamiento. El dueño puede pegar enlaces de otros sitios: esas van directas. */
export function Photo({ src, alt, sizes, className = '', eager }: { src: string; alt: string; sizes: string; className?: string; eager?: boolean }) {
  const look = `absolute inset-0 size-full object-cover ${className}`;
  if (HOSTS.has(new URL(src).hostname)) return <Image src={src} alt={alt} fill sizes={sizes} preload={eager} className={look} />;
  return <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer" className={look} />;
}

/** Producto sin foto: la pieza de su categoría sobre la noche, en vez de un hueco. */
export const NoPhoto = ({ category }: { category: string }) => <span className="tile-night absolute inset-0 grid place-items-center bg-night"><Glyph name={category} className="w-1/2 transition-transform duration-500 ease-out group-hover:scale-[1.05]" /></span>;

/** Encabezado de las páginas internas: la misma noche de la portada, en una franja. */
export function PageHead({ title, description, trail = [], aside, children }: { title: string; description?: string | null; trail?: { href: string; label: string }[]; aside?: ReactNode; children?: ReactNode }) {
  return (
    <div className="tile-night bg-night text-white">
      <Wrap className="flex items-center justify-between gap-12 pt-8 pb-9 md:pt-12 md:pb-12">
        <div className="min-w-0 flex-1">
        {trail.length ? (
          <nav aria-label="Ruta" className="mb-5"><ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-mist">
            {trail.map((t, i) => <li key={t.href} className="flex items-center gap-1.5">{i ? <IconChevronRight size={14} aria-hidden /> : null}<Link href={t.href} className="hover:text-white hover:underline">{t.label}</Link></li>)}
          </ol></nav>
        ) : null}
        <h1 className="max-w-[22ch] font-display text-[clamp(2rem,1.4rem+2.6vw,3.5rem)] leading-[1.05] font-medium tracking-[-0.03em] text-balance text-white">{title}</h1>
        {description ? <p className="mt-5 max-w-[62ch] whitespace-pre-line text-pretty text-mist">{plain(description)}</p> : null}
        {children}
        </div>
        {aside ? <div className="hidden shrink-0 pr-6 md:block">{aside}</div> : null}
      </Wrap>
    </div>
  );
}
