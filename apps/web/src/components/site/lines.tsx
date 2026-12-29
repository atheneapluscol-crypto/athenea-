import type { SiteValue } from '@athenea/contracts';
import Link from 'next/link';
import { spans } from '@/lib/copy';
import { Glyph } from './glyphs';
import { Foot } from './parts';

export interface Line { slug: string; name: string; detail: string; inside: { slug: string; name: string }[] }
/** Lo que está por llegar. */
export type Coming = SiteValue<'soon'>;

const WIDTH = { 2: 'lg:col-span-2', 3: 'lg:col-span-3', 4: 'lg:col-span-4', 6: 'lg:col-span-6' };

const PART = '/figuras/coming.svg#';
/** La figura de lo que viene. Se asoma como las demás y, de paso, las tres piedras trazadas se encienden una por una. */
const ComingPiece = ({ className }: { className: string }) => (
  <svg viewBox="0 0 200 200" aria-hidden="true" className={`tile-glyph overflow-visible ${className}`}>
    {[1, 2, 3].map((i) => <g key={i} className="ahead-gem"><use href={`${PART}gem-${i}`} /><use href={`${PART}lit-${i}`} className="ahead-lit" /></g>)}
    <use href={`${PART}bolt`} className="ahead-bolt" /><use href={`${PART}flame`} />
  </svg>
);

/** Mosaico de líneas de negocio. Las anchas van de noche, las demás en claro; se acomoda a cuantas haya. Lo que está por llegar cierra, sobre papel cuadriculado: no se abre porque todavía no se vende. */
export function Lines({ lines, soon }: { lines: Line[]; soon: Coming }) {
  const widths = spans(lines.length + (soon ? 1 : 0)), last = widths.at(-1)!;
  return (
    <ul className="grid gap-4 sm:grid-cols-2 md:gap-5 lg:grid-cols-6">
      {lines.map((line, i) => {
        const width = widths[i]!, wide = width > 2;
        const shown = line.inside.slice(0, wide ? 6 : 4), rest = line.inside.length - shown.length;
        return (
          <li key={line.slug} className={`tile group relative isolate flex min-h-52 flex-col overflow-hidden rounded-3xl p-6 lg:min-h-80 lg:p-8 ${WIDTH[width]} ${wide ? 'tile-night bg-night text-white sm:max-lg:col-span-2' : 'bg-ice'}`}>
            <Glyph name={line.name} className={`tile-glyph pointer-events-none absolute -z-1 ${wide ? '-right-8 -bottom-12 w-40 lg:-right-4 lg:-bottom-14 lg:w-80' : '-right-8 -bottom-10 w-[min(11rem,48%)] lg:w-52'}`} />
            <h3 className={`max-w-[12ch] font-display text-piece ${wide ? 'text-white' : 'text-ink'}`}>
              <Link href={`/categoria/${line.slug}`} className="after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-4 focus-visible:after:outline-current">{line.name}</Link>
            </h3>
            {shown.length > 1 ? (
              <ul className={`mt-3 flex max-w-[min(19rem,72%)] flex-wrap gap-x-3.5 gap-y-1 ${wide ? 'text-mist' : 'text-text'}`}>
                {shown.map((c) => <li key={c.name}><Link href={`/categoria/${c.slug}`} className={`relative inline-block py-0.5 underline-offset-4 hover:underline ${wide ? 'hover:text-white' : 'hover:text-brand'}`}>{c.name}</Link></li>)}
                {rest > 0 ? <li className="py-0.5">y {rest} más</li> : null}
              </ul>
            ) : null}
            <Foot className={wide ? 'text-white' : 'text-ink'}>{line.detail}</Foot>
          </li>
        );
      })}
      {soon ? (
        <li className={`tile tile-soon relative isolate flex min-h-52 flex-col overflow-hidden rounded-3xl p-6 lg:min-h-80 lg:p-8 ${WIDTH[last]} ${last > 2 ? 'sm:max-lg:col-span-2' : ''}`}>
          <ComingPiece className={`pointer-events-none absolute -z-1 -right-4 -bottom-5 w-36 ${last > 2 ? 'lg:-bottom-14 lg:w-80' : 'lg:-right-8 lg:-bottom-10 lg:w-52'}`} />
          <h3 className="max-w-[16ch] font-display text-piece text-balance text-ink">{soon.title}</h3>
          <p className="mt-3 max-w-[30ch] text-pretty text-text">{soon.text}</p>
          {last > 2 ? <dl className="mt-auto grid max-w-md gap-x-8 gap-y-3 pt-6 max-lg:mr-24 sm:max-lg:grid-cols-2 lg:grid-cols-2">{soon.stores.map((s) => <div key={s.name}><dt className="font-medium text-ink">{s.name}</dt><dd className="mt-0.5 text-sm text-pretty text-muted">{s.text}</dd></div>)}</dl> : null}
        </li>
      ) : null}
    </ul>
  );
}
