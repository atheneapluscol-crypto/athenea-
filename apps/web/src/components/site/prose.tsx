import { IconPlus } from '@tabler/icons-react';
import { readText, splitLinks, type Block, type Passage } from '@/lib/product';

const Line = ({ lead, text }: { lead: string | null; text: string }) => (
  <>
    {lead ? <strong className="font-semibold text-ink">{lead}: </strong> : null}
    {splitLinks(text).map((part, i) => (part.href ? <a key={i} href={part.href} target="_blank" rel="noopener" className="font-medium text-brand underline underline-offset-3 hover:text-ink">{part.text}</a> : part.text))}
  </>
);

const Blocks = ({ blocks }: { blocks: Block[] }) => (
  <div className="space-y-4">
    {blocks.map((b, i) => (b.type === 'text' ? <p key={i} className="whitespace-pre-line text-pretty"><Line {...b} /></p> : (
      <ul key={i} className="space-y-2.5">{b.items.map((item, n) => <li key={n} className="relative pl-5 text-pretty before:absolute before:top-[0.62em] before:left-0.5 before:size-1.5 before:rotate-45 before:bg-brand"><Line {...item} /></li>)}</ul>
    )))}
  </div>
);

const hasLink = (p: Passage) => p.blocks.some((b) => (b.type === 'text' ? [b] : b.items).some((line) => splitLinks(line.text).some((part) => part.href)));

const HEAD = 'font-display text-xl leading-snug font-medium tracking-[-0.015em] text-balance text-ink';

/**
 * Texto que escribió el dueño, ordenado en títulos, listas y párrafos. Con muchos títulos se pliega,
 * para encontrar lo que se busca sin recorrerlo entero.
 */
export function Prose({ text, fold = false, className = '' }: { text: string; fold?: boolean; className?: string }) {
  const passages = readText(text);
  const folded = fold && passages.filter((p) => p.title && p.blocks.length).length > 3;
  // Abiertos: el primero y los que llevan a un formulario u otro enlace, que es lo que se viene a buscar
  const isOpen = (p: Passage) => p === passages.find((x) => x.title && x.blocks.length) || hasLink(p);
  return (
    <div className={`max-w-[68ch] [overflow-wrap:anywhere] ${className}`}>
      {passages.map((p, i) => (folded && p.title && p.blocks.length ? (
        <details key={i} open={isOpen(p)} className="border-t border-line last:border-b">
          <summary className="flex items-start justify-between gap-6 py-4.5 text-lg leading-snug font-medium text-ink transition-colors duration-200 hover:text-brand">{p.title}<IconPlus size={22} aria-hidden className="mt-0.5 shrink-0 text-muted" /></summary>
          <div className="pb-6"><Blocks blocks={p.blocks} /></div>
        </details>
      ) : (
        <section key={i} className={folded ? 'pb-5 not-first:pt-8' : 'not-first:mt-10'}>
          {p.title ? <h3 className={`${HEAD} ${p.blocks.length ? 'mb-3' : ''}`}>{p.title}</h3> : null}
          {p.blocks.length ? <Blocks blocks={p.blocks} /> : null}
        </section>
      )))}
    </div>
  );
}
