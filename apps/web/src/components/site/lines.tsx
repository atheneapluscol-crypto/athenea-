import { IconArrowRight } from '@tabler/icons-react';
import Link from 'next/link';
import { spans } from '@/lib/copy';
import { Glyph } from './glyphs';

export interface Line { slug: string; name: string; detail: string; inside: { slug: string; name: string }[] }

const WIDTH = { 2: 'lg:col-span-2', 3: 'lg:col-span-3', 4: 'lg:col-span-4', 6: 'lg:col-span-6' };

/** Mosaico de líneas de negocio. Las anchas van de noche, las demás en claro; se acomoda a cuantas haya. */
export function Lines({ lines }: { lines: Line[] }) {
  const widths = spans(lines.length);
  return (
    <ul className="grid gap-4 sm:grid-cols-2 md:gap-5 lg:grid-cols-6">
      {lines.map((line, i) => {
        const width = widths[i]!, wide = width > 2;
        const shown = line.inside.slice(0, wide ? 6 : 4), rest = line.inside.length - shown.length;
        return (
          <li key={line.slug} className={`tile group relative isolate flex min-h-52 flex-col overflow-hidden rounded-3xl p-6 lg:min-h-80 lg:p-8 ${WIDTH[width]} ${wide ? 'tile-night bg-night text-white sm:max-lg:col-span-2' : 'bg-ice'}`}>
            <Glyph name={line.name} className={`tile-glyph pointer-events-none absolute -z-1 ${wide ? '-right-8 -bottom-12 w-40 lg:-right-4 lg:-bottom-14 lg:w-80' : '-right-8 -bottom-10 w-44 lg:w-52'}`} />
            <h3 className={`max-w-[12ch] font-display text-[1.75rem] leading-[1.05] font-medium tracking-[-0.025em] lg:text-[2.125rem] ${wide ? 'text-white' : 'text-ink'}`}>
              <Link href={`/categoria/${line.slug}`} className="after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-4 focus-visible:after:outline-current">{line.name}</Link>
            </h3>
            {shown.length > 1 ? (
              <ul className={`mt-4 flex max-w-[min(19rem,72%)] flex-wrap gap-x-3.5 gap-y-1 ${wide ? 'text-mist' : 'text-text'}`}>
                {shown.map((c) => <li key={c.slug}><Link href={`/categoria/${c.slug}`} className={`relative inline-block py-0.5 underline-offset-4 hover:underline ${wide ? 'hover:text-white' : 'hover:text-brand'}`}>{c.name}</Link></li>)}
                {rest > 0 ? <li className="py-0.5">y {rest} más</li> : null}
              </ul>
            ) : null}
            <p className={`tnum mt-auto flex items-center gap-2 pt-6 font-medium ${wide ? 'text-white' : 'text-ink'}`}>{line.detail}<IconArrowRight size={20} aria-hidden className="transition-transform duration-300 ease-out group-hover:translate-x-1" /></p>
          </li>
        );
      })}
    </ul>
  );
}
