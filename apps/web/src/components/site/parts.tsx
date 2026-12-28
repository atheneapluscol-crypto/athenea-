import { IconArrowRight, IconArrowUpRight, IconChevronRight, IconSearch } from '@tabler/icons-react';
import Form from 'next/form';
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { avifSet, picture } from '@/lib/picture';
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
export const headline = (title: string, limit = 48, color = 'text-white') => `font-display ${title.length > 72 ? 'text-piece' : title.length > limit ? 'text-part' : 'text-title'} text-balance [overflow-wrap:anywhere] ${color}`;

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
export const Trail = ({ items, look = 'dark', className = '' }: { items: { href: string; label: string }[]; look?: 'light' | 'dark'; className?: string }) => (
  <nav aria-label="Ruta" className={className}><ol className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm ${look === 'dark' ? 'text-mist' : 'text-muted'}`}>
    {items.map((t, i) => <li key={t.href} className="flex items-center gap-1.5">{i ? <IconChevronRight size={16} aria-hidden /> : null}<Link href={t.href} className={`hover:underline ${look === 'dark' ? 'hover:text-white' : 'hover:text-ink'}`}>{t.label}</Link></li>)}
  </ol></nav>
);

/** El buscador, igual en la portada y en el catálogo. */
export function Search({ action, label, className = '', children, ...input }: { action: string; label: string; children?: ReactNode } & ComponentProps<'input'>) {
  return (
    <Form action={action} role="search" className={`relative w-full ${className}`}>
      <IconSearch size={20} aria-hidden className="pointer-events-none absolute top-1/2 left-4.5 -translate-y-1/2 text-muted" />
      <input type="search" name="q" maxLength={80} enterKeyHint="search" aria-label={label} className="h-12 w-full rounded-full border border-line-strong bg-white pr-5 pl-12 text-base text-ink transition-colors duration-200 hover:border-ink/40 focus-visible:border-brand" {...input} />
      {children}
    </Form>
  );
}

/**
 * Una foto que llena su espacio. `eager`: a la vista al llegar; `soon`: todavía no, pero enseguida. `upTo`: el ancho más grande que hace falta ahí.
 * `under`: la misma, más pequeña y ya descargada: se ve mientras llega la buena.
 * Siempre en un <picture>: además de ofrecer AVIF, sin él React descarga las fotos de cada página que apenas se adelanta, aunque nadie la abra.
 */
export function Photo({ src, alt, sizes, upTo, className = '', eager, under }: { src: string; alt: string; sizes: string; upTo?: number; className?: string; eager?: boolean | 'soon'; under?: string }) {
  const img = picture(src, sizes, upTo), avif = avifSet(src, upTo), style = under ? { ...img.style, backgroundImage: `url("${under}")`, backgroundSize: 'cover' } : img.style;
  return (
    <picture className="contents">
      {avif ? <source type="image/avif" srcSet={avif} sizes={sizes} /> : null}
      <img {...img} style={style} alt={alt} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager === true ? 'high' : undefined} decoding="async" className={`absolute inset-0 size-full object-cover ${className}`} />
    </picture>
  );
}

/** Producto sin foto: la pieza de su categoría sobre la noche, en vez de un hueco. */
export const NoPhoto = ({ category }: { category: string }) => <span className="tile-night absolute inset-0 grid place-items-center bg-night"><Glyph name={category} className="w-1/2" /></span>;

/** Cómo empieza una página: su nombre, sin franja ni adornos, y enseguida el contenido. `children` va a la derecha. */
export function PageHead({ title, description, trail = [], figure, children }: { title: string; description?: string | null; trail?: { href: string; label: string }[]; figure?: ReactNode; children?: ReactNode }) {
  return (
    <Wrap className="pt-7 md:pt-12">
      {trail.length ? <Trail items={trail} look="light" className="mb-3 md:mb-4" /> : null}
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5">
        <div className="min-w-0">
          <div className="flex items-center gap-4 md:gap-5">{figure}<h1 className={`max-w-[22ch] ${headline(title, 48, 'text-ink')}`}>{title}</h1></div>
          {description ? <p className="mt-3 max-w-[60ch] whitespace-pre-line text-lead text-pretty text-text md:mt-4">{plain(description)}</p> : null}
        </div>
        {children}
      </div>
    </Wrap>
  );
}
