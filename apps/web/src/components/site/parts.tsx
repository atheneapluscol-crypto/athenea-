import { IconChevronRight } from '@tabler/icons-react';
import Image from 'next/image';
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { plain } from '@/lib/copy';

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

/** Producto sin foto: el logo sobre la noche, en vez de un hueco. */
export const NoPhoto = () => <span className="absolute inset-0 grid place-items-center bg-night"><img src="/brand/wordmark.svg" alt="" className="w-3/5 opacity-70" /></span>;

/** Encabezado de las páginas internas: la misma noche de la portada, en una franja. */
export function PageHead({ title, description, trail = [], children }: { title: string; description?: string | null; trail?: { href: string; label: string }[]; children?: ReactNode }) {
  return (
    <div className="bg-night text-white">
      <Wrap className="pt-10 pb-12 md:pt-14 md:pb-16">
        {trail.length ? (
          <nav aria-label="Ruta" className="mb-5"><ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-mist">
            {trail.map((t, i) => <li key={t.href} className="flex items-center gap-1.5">{i ? <IconChevronRight size={14} aria-hidden /> : null}<Link href={t.href} className="hover:text-white hover:underline">{t.label}</Link></li>)}
          </ol></nav>
        ) : null}
        <h1 className="max-w-[22ch] font-display text-[clamp(2rem,1.4rem+2.6vw,3.5rem)] leading-[1.05] font-medium tracking-[-0.03em] text-balance text-white">{title}</h1>
        {description ? <p className="mt-5 max-w-[62ch] whitespace-pre-line text-pretty text-mist">{plain(description)}</p> : null}
        {children}
      </Wrap>
    </div>
  );
}

/** Texto que escribió el dueño: respeta los saltos de línea y las *negritas* al estilo WhatsApp. */
export function OwnerText({ text, className = '' }: { text: string; className?: string }) {
  return <div className={`max-w-[68ch] whitespace-pre-line text-pretty [overflow-wrap:anywhere] ${className}`}>{text.split(/(\*[^*\n]+\*)/g).map((part, i) => (/^\*[^*\n]+\*$/.test(part) ? <strong key={i} className="font-semibold text-ink">{part.slice(1, -1).trim()} </strong> : part))}</div>;
}
