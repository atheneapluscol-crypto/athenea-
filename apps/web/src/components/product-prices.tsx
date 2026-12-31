'use client';
import { IconPlus, IconX } from '@tabler/icons-react';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { sentenceCase } from '@/lib/copy';
import { cop, count, parseCop } from '@/lib/format';
import { addTerm, inTiles, isSingle, missingTerms, newVariant, perMonth, without, type Variant } from '@/lib/variants';
import { Picker } from './picker';
import { Button, Switch, cx } from './ui';

const REASONS = ['Duración', 'Modalidad', 'Cuenta', 'Cantidad', 'Velocidad', 'Plataforma'].map((value) => ({ value, label: value }));
const BARE = 'w-full min-w-0 rounded-md bg-transparent text-ink outline-none transition-shadow duration-150 aria-invalid:shadow-[0_0_0_2px_var(--color-bad)] pointer-coarse:text-[1rem]';

/** Una casilla por opción, como las que ve el cliente: el precio se escribe ahí mismo. */
export function ProductPrices({ variants, reason, errors, onReason, onChange }: {
  variants: Variant[]; reason: string; errors: Record<string, string>; onReason: (value: string) => void; onChange: Dispatch<SetStateAction<Variant[]>>;
}) {
  const single = isSingle(variants), tiles = inTiles(variants), terms = missingTerms(variants);
  const patch = (key: string, change: Partial<Variant>) => onChange((all) => all.map((v) => (v.key === key ? { ...v, ...change } : v)));
  const term = (days: number) => { onChange((all) => addTerm(all, days)); if (single && !reason) onReason('Duración'); };
  const drop = (v: Variant, name: string) => <button type="button" aria-label={`Quitar ${name}`} title="Quitar" disabled={single} onClick={() => onChange((all) => without(all, v.key))} className="relative shrink-0 rounded text-muted before:absolute before:-inset-2 hover:text-bad"><IconX size={15} /></button>;
  return (
    <section aria-label="Precios">
      <div className="mb-2 flex min-h-9 flex-wrap items-center gap-x-1">
        <h2 className="text-base">{single ? 'Precio' : 'Precios'}</h2>
        {single ? null : <><span className="ml-1 text-muted">según</span><Picker quiet custom label="Qué cambia entre las opciones" placeholder="qué cambia" value={sentenceCase(reason)} options={REASONS} onChange={onReason} className="max-w-56" /></>}
        {!terms.length && variants.length > 3 && !variants.some((v) => perMonth(variants, v)) ? <ForAll apply={(price) => onChange((all) => all.map((v) => ({ ...v, price })))} /> : null}
      </div>
      <ul className={single ? 'grid max-w-60' : tiles ? 'grid grid-cols-2 gap-2 @md:grid-cols-3' : 'divide-y divide-line rounded-xl border border-line-strong'}>
        {variants.map((v, i) => {
          const each = perMonth(variants, v), name = v.label.trim() || `la opción ${i + 1}`;
          const wrong = errors[`variants.${i}.label`] ?? errors[`variants.${i}.price`];
          return (
            <li key={v.key} className={cx('flex transition-[border-color,box-shadow,background-color] duration-150', tiles ? 'flex-col rounded-xl border border-line-strong p-3 focus-within:border-brand focus-within:shadow-[0_0_0_3px_oklch(0.53_0.15_250/0.14)] hover:border-ink/35 focus-within:hover:border-brand' : 'flex-wrap items-center gap-x-4 px-3 py-1 focus-within:bg-brand-wash first:rounded-t-xl last:rounded-b-xl @lg:flex-nowrap', !v.available && (tiles ? 'border-dashed bg-wash' : 'bg-wash'))}>
              {single ? null : (
                <div className={cx('flex min-w-0 items-center gap-1', !tiles && 'grow max-@lg:basis-full')}>
                  <textarea rows={1} aria-label={`Opción ${i + 1}`} aria-invalid={errors[`variants.${i}.label`] ? true : undefined} value={v.label} maxLength={160} placeholder="Nombre" onChange={(e) => patch(v.key, { label: e.target.value.replace(/\n/g, ' ') })} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} className={cx(BARE, 'field-sizing-content resize-none font-medium placeholder:font-normal')} />
                  {tiles ? drop(v, name) : null}
                </div>
              )}
              <label className={cx('flex items-baseline gap-1.5', !tiles && 'w-28 shrink-0')}>
                <span aria-hidden className={v.price === null ? 'text-muted' : 'text-ink'}>$</span>
                <input aria-label={`Precio de ${name}`} aria-invalid={errors[`variants.${i}.price`] ? true : undefined} inputMode="numeric" placeholder="Consultar" value={v.price === null ? '' : count(v.price)} onChange={(e) => patch(v.key, { price: parseCop(e.target.value.slice(0, 13)) })}
                  className={cx(BARE, 'tnum py-1 font-semibold placeholder:font-normal', tiles ? 'text-lg!' : 'text-base!', !v.available && 'text-muted')} />
              </label>
              {!single && v.supplier ? <p title={[v.supplier, v.warehouse].filter(Boolean).join(' · ')} className={cx('truncate text-xs text-muted', !tiles && 'max-w-40')}>{v.supplier}</p> : null}
              {tiles && variants.some((x) => perMonth(variants, x)) ? <p className={cx('tnum min-h-[1.1rem] text-xs', each?.dear ? 'text-warn' : 'text-muted')}>{each ? each.dear ? `${cop(each.each)} al mes: más caro que de a 30` : `${cop(each.each)} cada 30 días` : null}</p> : null}
              <span className={cx('flex items-center gap-2', tiles ? 'mt-2' : 'ml-auto shrink-0')}><Switch checked={v.available} onChange={(available) => patch(v.key, { available })} label={`${v.label.trim() || `Opción ${i + 1}`} disponible`} /><span className={cx('text-xs', !tiles && 'w-12', v.available ? 'text-text' : 'text-muted')}>{v.available ? tiles ? 'Disponible' : null : 'Agotado'}</span></span>
              {tiles ? null : drop(v, name)}
              {wrong ? <p className="mt-1.5 w-full text-xs text-bad">{wrong}</p> : null}
            </li>
          );
        })}
      </ul>
      {errors.variants ? <p className="mt-2 text-xs text-bad" role="alert">{errors.variants}</p> : null}
      {variants.length < 100 ? (
        <div role="group" aria-label="Agregar opciones" className="mt-3 flex flex-wrap items-center gap-1.5">
          {terms.length ? <span className="mr-1 text-muted">{single ? 'Cobrar por duración' : 'Agregar'}</span> : null}
          {terms.map((days) => <button key={days} type="button" onClick={() => term(days)} className="tnum h-8 rounded-full border border-line-strong px-3 text-ink transition-colors duration-150 hover:border-brand hover:text-brand pointer-coarse:h-10">{days} días</button>)}
          <button type="button" onClick={() => onChange((all) => [...all, newVariant()])} className="inline-flex h-8 items-center gap-1 rounded-full px-2.5 font-medium text-brand transition-colors duration-150 hover:bg-brand-wash pointer-coarse:h-10"><IconPlus size={15} aria-hidden />Otra opción</button>
        </div>
      ) : null}
    </section>
  );
}

/** Un plan con muchas combinaciones suele costar igual en todas: se escribe una vez. */
function ForAll({ apply }: { apply: (price: number) => void }) {
  const [price, setPrice] = useState<number | null>(null);
  const run = () => { if (price !== null) { apply(price); setPrice(null); } };
  return (
    <span className="ml-auto flex items-center gap-2">
      <label className="flex items-center gap-2 text-muted">El mismo para todas <input inputMode="numeric" placeholder="$" value={price === null ? '' : count(price)} onChange={(e) => setPrice(parseCop(e.target.value.slice(0, 13)))} onKeyDown={(e) => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); run(); } }} className="field tnum h-8 w-24 text-right" /></label>
      <Button size="sm" disabled={price === null} onClick={run}>Poner</Button>
    </span>
  );
}
