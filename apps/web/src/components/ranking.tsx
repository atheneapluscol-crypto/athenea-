import type { Top } from '@athenea/contracts';
import Link from 'next/link';
import { count } from '@/lib/format';

/** De más a menos preguntado. Con `href`, cada renglón lleva a sus consultas. */
export function Ranking({ items, href }: { items: Top[]; href?: (name: string) => string }) {
  const max = items[0]?.count ?? 1, ROW = '-mx-2 block rounded-lg px-2 py-1.5';
  return (
    <ol className="space-y-1">
      {items.map((t) => {
        const row = (
          <>
            <span className="flex justify-between gap-3"><span className="truncate group-hover:text-brand">{t.name}</span><span className="tnum text-ink">{count(t.count)}</span></span>
            <span aria-hidden className="mt-1 block h-1 rounded-full bg-ink/6"><span className="block h-full rounded-full bg-brand" style={{ width: `${(t.count / max) * 100}%` }} /></span>
          </>
        );
        return <li key={t.name}>{href ? <Link href={href(t.name)} className={`${ROW} group transition-colors duration-150 hover:bg-ink/4`}>{row}</Link> : <div className={ROW}>{row}</div>}</li>;
      })}
    </ol>
  );
}
