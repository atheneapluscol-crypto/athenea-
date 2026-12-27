import Link from 'next/link';
import { count } from '@/lib/format';
import type { Top } from '@/lib/types';

/** Los productos por los que más preguntan. Cada uno lleva a sus consultas. */
export function TopProducts({ items, href }: { items: Top[]; href: (name: string) => string }) {
  const max = items[0]?.count ?? 1;
  return (
    <ol className="space-y-1">
      {items.map((t) => (
        <li key={t.name}>
          <Link href={href(t.name)} className="group -mx-2 block rounded-lg px-2 py-1.5 transition-colors duration-150 hover:bg-ink/4">
            <span className="flex justify-between gap-3"><span className="truncate group-hover:text-brand">{t.name}</span><span className="tnum text-ink">{count(t.count)}</span></span>
            <span aria-hidden className="mt-1 block h-1 rounded-full bg-ink/6"><span className="block h-full rounded-full bg-brand" style={{ width: `${(t.count / max) * 100}%` }} /></span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
