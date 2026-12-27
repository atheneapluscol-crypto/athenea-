import { IconArrowRight, IconArrowUpRight, IconChevronRight, IconSearch } from '@tabler/icons-react';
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
/** El título de una sección de la portada. `inner`, el de una parte dentro de otra página: un escalón abajo. */
export const H2 = ({ className = '', inner = false, ...props }: ComponentProps<'h2'> & { inner?: boolean }) => <h2 className={`font-display ${inner ? 'text-part' : 'text-title'} ${className}`} {...props} />;
/** El título de la página. Uno largo baja un escalón, y uno larguísimo dos, para que no se coma la pantalla. */
export const headline = (title: string, limit = 48) => `font-display ${title.length > 72 ? 'text-piece' : title.length > limit ? 'text-part' : 'text-title'} text-balance [overflow-wrap:anywhere] text-white`;

/** La flecha de lo que lleva a otro lado: siempre después del texto. `out`, si sale del sitio. */
export const Arrow = ({ out = false, className = '' }: { out?: boolean; className?: string }) => {
  const Icon = out ? IconArrowUpRight : IconArrowRight;
  return <Icon size={20} aria-hidden className={`shrink-0 transition-transform duration-300 ease-out group-hover:translate-x-1 ${out ? 'group-hover:-translate-y-1' : ''} ${className}`} />;
};
/** El renglón de abajo de toda ficha: un dato y la flecha, pegados aunque el texto se parta. */
export const Foot = ({ children, out, className = '' }: { children: string; out?: boolean; className?: string }) => (
  <p className={`tnum mt-auto pt-6 font-medium ${className}`}>{children.replace(/(\d) /g, '$1\u00a0')}{'\u00a0'}<Arrow out={out} className="ml-1 inline-block align-[-0.25em]" /></p>
);

/** Dónde se está, para volver un paso atrás. */
export const Trail = ({ items, className = '' }: { items: { href: string; label: string }[]; className?: string }) => (
  <nav aria-label="Ruta" className={className}><ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-mist">
    {items.map((t, i) => <li key={t.href} className="flex items-center gap-1.5">{i ? <IconChevronRight size={16} aria-hidden /> : null}<Link href={t.href} className="hover:text-white hover:underline">{t.label}</Link></li>)}
  </ol></nav>
);

const SEARCH = { light: ['text-muted', 'border-line-strong bg-white text-ink hover:border-ink/40 focus-visible:border-brand'], dark: ['text-mist', 'border-white/20 bg-white/8 text-white outline-none placeholder:text-mist hover:border-white/45 focus-visible:border-cyan focus-visible:bg-white/12 [&::-webkit-search-cancel-button]:invert'] };
/** El buscador, igual en la portada y en el catálogo. */
export function Search({ action, look, label, className = '', children, ...input }: { action: string; look: keyof typeof SEARCH; label: string; children?: ReactNode } & ComponentProps<'input'>) {
  const [icon, field] = SEARCH[look];
  return (
    <form action={action} role="search" className={`relative w-full ${className}`}>
      <IconSearch size={20} aria-hidden className={`pointer-events-none absolute top-1/2 left-4.5 -translate-y-1/2 ${icon}`} />
      <input type="search" name="q" maxLength={80} enterKeyHint="search" aria-label={label} className={`h-12 w-full rounded-full border pr-5 pl-12 text-base transition-colors duration-200 ${field}`} {...input} />
      {children}
    </form>
  );
}

const HOSTS = new Set((process.env.IMAGE_HOSTS ?? '').split(','));
/** Optimiza las imágenes de nuestro almacenamiento. El dueño puede pegar enlaces de otros sitios: esas van directas. */
export function Photo({ src, alt, sizes, className = '', eager }: { src: string; alt: string; sizes: string; className?: string; eager?: boolean }) {
  const look = `absolute inset-0 size-full object-cover ${className}`;
  if (HOSTS.has(new URL(src).hostname)) return <Image src={src} alt={alt} fill sizes={sizes} preload={eager} className={look} />;
  return <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer" className={look} />;
}

/** Producto sin foto: la pieza de su categoría sobre la noche, en vez de un hueco. */
export const NoPhoto = ({ category }: { category: string }) => <span className="tile-night absolute inset-0 grid place-items-center bg-night"><Glyph name={category} className="w-1/2" /></span>;

/** Encabezado de las páginas internas: la misma noche de la portada, en una franja. */
export function PageHead({ title, description, trail = [], aside, children }: { title: string; description?: string | null; trail?: { href: string; label: string }[]; aside?: ReactNode; children?: ReactNode }) {
  return (
    <div className="tile-night bg-night text-white">
      <Wrap className="flex items-center justify-between gap-12 pt-8 pb-9 md:pt-12 md:pb-12">
        <div className="min-w-0 flex-1">
        {trail.length ? <Trail items={trail} className="mb-5" /> : null}
        <h1 className={`max-w-[22ch] ${headline(title)}`}>{title}</h1>
        {description ? <p className="mt-4 max-w-[52ch] whitespace-pre-line text-lead text-pretty text-mist md:mt-5">{plain(description)}</p> : null}
        {children}
        </div>
        {aside ? <div className="hidden shrink-0 pr-6 md:block">{aside}</div> : null}
      </Wrap>
    </div>
  );
}
