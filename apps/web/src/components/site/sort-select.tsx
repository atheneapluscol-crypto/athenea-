'use client';
import { IconChevronDown } from '@tabler/icons-react';
import { useRouter } from 'next/navigation';

const OPTIONS = { default: 'Recomendados', price_asc: 'Menor precio', price_desc: 'Mayor precio', newest: 'Más nuevos', name: 'Nombre, A a Z' };

export function SortSelect({ value, base, q }: { value: keyof typeof OPTIONS; base: string; q: string }) {
  const router = useRouter();
  const change = (sort: string) => {
    const next = new URLSearchParams({ ...(q ? { q } : {}), ...(sort !== 'default' ? { sort } : {}) });
    router.push(next.size ? `${base}?${next}` : base, { scroll: false });
  };
  return (
    <label className="relative flex items-center gap-2.5 text-muted"><span className="max-sm:sr-only">Ordenar por</span>
      <select value={value} onChange={(e) => change(e.target.value)} className="h-11 appearance-none rounded-full border border-line-strong bg-white pr-10 pl-4.5 text-base text-ink transition-[border-color,box-shadow] duration-200 outline-none hover:border-ink/40 focus-visible:border-brand focus-visible:shadow-[0_0_0_3px_oklch(0.53_0.15_250/0.16)]">
        {Object.entries(OPTIONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <IconChevronDown size={18} aria-hidden className="pointer-events-none absolute right-3.5" />
    </label>
  );
}
