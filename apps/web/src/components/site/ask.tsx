'use client';
import type { OrderReceipt, ProductDetail } from '@athenea/contracts';
import { IconChevronDown, IconCircleCheck, IconMessageCircle, IconMinus, IconPlus } from '@tabler/icons-react';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '@/lib/api';
import { sentenceCase } from '@/lib/copy';
import { cop } from '@/lib/format';
import { daysOf, monthly, optionLabel, splitOptions } from '@/lib/product';
import { Contact, useChannels } from './channels';
import { Arrow, siteButton } from './parts';

// randomUUID solo existe en https y localhost; así también funciona al probar desde un celular en la red local
const uuid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0]! & (15 >> (Number(c) / 4)))).toString(16));

const PICK = 'relative flex cursor-pointer rounded-xl border border-line-strong transition-[border-color,background-color] duration-150 hover:border-ink/45 has-checked:border-brand has-checked:bg-brand-wash has-checked:shadow-[inset_0_0_0_1px_var(--color-brand)] has-disabled:cursor-not-allowed has-disabled:border-line has-disabled:text-muted has-disabled:hover:border-line has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand';
const RADIO = 'absolute inset-0 size-full cursor-[inherit] appearance-none rounded-xl outline-none';
const Legend = ({ children }: { children: string }) => <legend className="mb-2.5 font-medium text-ink">{children}</legend>;

type Variant = ProductDetail['variants'][number];

/** Precio según lo elegido, y la consulta: se elige la línea y el chat se abre con el mensaje y el código. `about`: lo que se escribe sin consulta de por medio. */
export function Ask({ variants, optionName, form, about }: { variants: Variant[]; optionName: string | null; form: { url: string; label: string } | null; about: string }) {
  const [chosen, setChosen] = useState(() => (variants.find((v) => v.available) ?? variants[0])?.id);
  const [quantity, setQuantity] = useState(1);
  const [state, setState] = useState<'idle' | 'sending' | { error: string }>('idle');
  const [bar, setBar] = useState(false);
  const { ask } = useChannels();
  const key = useRef<string>(undefined);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const variant = variants.find((v) => v.id === chosen);
  const split = useMemo(() => splitOptions(variants.map((v) => v.label), optionName), [variants, optionName]);
  const pair = split && variant ? split.choices.map((c) => c.values.find((value) => (c === split.choices[0] ? variant.label.startsWith(`${value}, `) : variant.label.endsWith(`, ${value}`)))!) as [string, string] : null;
  const change = (run: () => void) => { key.current = undefined; setState('idle'); run(); };
  const any = variants.some((v) => v.available);

  // En celular, el precio y el botón quedan a mano mientras el botón principal y el pie estén fuera de la vista
  useEffect(() => {
    const seen = new Map<Element, boolean>();
    const watch = new IntersectionObserver((entries) => { for (const e of entries) seen.set(e.target, e.isIntersecting); setBar(![...seen.values()].some(Boolean)); });
    for (const node of [button.current, document.getElementById('contacto')]) if (node) watch.observe(node);
    return () => watch.disconnect();
  }, [any]);

  /** La consulta se registra al elegir la línea, no antes. Repetirla sin cambiar nada conserva el mismo código. */
  async function prepare() {
    setState('sending');
    key.current ??= uuid();
    try {
      const { message } = await api<OrderReceipt>('/orders', { method: 'POST', body: { idempotencyKey: key.current, items: [{ variantId: chosen, quantity }] } });
      setState('idle');
      return message;
    } catch (error) {
      setState({ error: error instanceof ApiError ? error.message : 'No pudimos preparar la consulta.' });
      throw error;
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (state !== 'sending') ask(((e.nativeEvent as SubmitEvent).submitter ?? button.current)!, prepare);
  }

  if (!any || !variant) {
    return <div><p className="font-display text-piece text-ink">Agotado por ahora</p><p className="mt-1 text-muted">Escríbenos y te avisamos cuando vuelva.</p><Contact message={about} className={siteButton('ink', 'mt-5 w-full')}>Preguntar cuándo vuelve</Contact></div>;
  }

  const several = variants.length > 1;
  // Un banco, un viaje o un plan de telefonía no se piden por unidades
  const unpriced = variants.every((v) => v.price === null);
  const label = several ? optionLabel(variant.label) : null;
  const each = monthly(variant.price, variant.label);
  const title = sentenceCase(optionName ?? 'Elige una opción');
  const short = variants.every((v) => optionLabel(v.label).length <= 16);
  const option = (v: Variant) => <input type="radio" name={id} value={v.id} checked={v.id === chosen} disabled={!v.available} onChange={() => change(() => setChosen(v.id))} className={RADIO} />;
  const cost = (v: Variant) => (!v.available ? 'Agotado' : v.price === null ? 'Consultar' : cop(v.price));

  return (
    <form id={id} onSubmit={submit}>
      <div className="flex items-start justify-between gap-4">
        <div aria-live="polite" className="min-w-0">
          <p key={variant.id} className={`price tnum font-display text-ink ${variant.price === null ? 'text-piece' : 'text-part'}`}>{variant.price === null ? 'Precio a consultar' : cop(variant.price)}</p>
          <p className="tnum mt-2 text-muted">{variant.price === null ? 'Te lo confirmamos en el chat.' : each ? `${label}. Sale a ${cop(each)} cada 30 días.` : daysOf(variant.label) ? `Por ${label}.` : label ?? (form ? null : 'Precio por unidad.')}</p>
        </div>
        <p className="flex shrink-0 items-center gap-1.5 pt-1 font-medium text-ok"><IconCircleCheck size={20} aria-hidden />Disponible</p>
      </div>

      {split && pair ? (
        <div className="mt-6 space-y-5">
          {split.choices.map((choice, c) => (
            <fieldset key={c}>
              <Legend>{sentenceCase(choice.name ?? 'Y elige')}</Legend>
              <div className="flex flex-wrap gap-2">
                {choice.values.map((value) => {
                  // Con lo otro que ya se eligió, si lo hay; si esa combinación está agotada, con la primera que sí
                  const others = split.choices[1 - c]!.values, all = [pair[1 - c]!, ...others].map((other) => variants[split.at(c === 0 ? value : other, c === 0 ? other : value)]!), next = all.find((v) => v.available) ?? all[0]!;
                  return <label key={value} className={`${PICK} items-center px-3.5 py-2.5 leading-snug`}><input type="radio" name={`${id}-${c}`} checked={pair[c] === value} disabled={!next.available} onChange={() => change(() => setChosen(next.id))} className={RADIO} />{optionLabel(value)}</label>;
                })}
              </div>
            </fieldset>
          ))}
        </div>
      ) : several ? (
        <fieldset className="mt-6">
          <Legend>{title}</Legend>
          {short ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {variants.map((v) => <label key={v.id} className={`${PICK} flex-col px-3.5 py-2.5`}>{option(v)}<span className="text-ink">{optionLabel(v.label)}</span><span className="tnum font-semibold text-ink">{cost(v)}</span></label>)}
            </div>
          ) : (
            <div className="grid max-h-96 gap-2 overflow-y-auto p-0.5 [scrollbar-width:thin]">
              {variants.map((v) => <label key={v.id} className={`${PICK} items-baseline justify-between gap-4 px-3.5 py-3`}>{option(v)}<span className="min-w-0 leading-snug [overflow-wrap:anywhere] text-ink">{optionLabel(v.label)}</span><span className="tnum shrink-0 font-semibold text-ink">{cost(v)}</span></label>)}
            </div>
          )}
        </fieldset>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {form ? <a href={form.url} target="_blank" rel="noopener" className={siteButton('outline', 'flex-1')}>{form.label}<Arrow out /></a> : unpriced ? null : (
          <div role="group" aria-label="Cantidad" className="flex h-12 items-center rounded-full border border-line-strong px-1">
            <button type="button" aria-label="Una menos" disabled={quantity === 1} onClick={() => change(() => setQuantity((n) => n - 1))} className="grid size-11 place-items-center rounded-full text-ink disabled:text-line-strong"><IconMinus size={20} aria-hidden /></button>
            <output className="tnum w-6 text-center font-medium text-ink">{quantity}</output>
            <button type="button" aria-label="Una más" disabled={quantity === 99} onClick={() => change(() => setQuantity((n) => n + 1))} className="grid size-11 place-items-center rounded-full text-ink disabled:text-line-strong"><IconPlus size={20} aria-hidden /></button>
          </div>
        )}
        <button ref={button} type="submit" aria-haspopup="dialog" aria-busy={state === 'sending'} className={siteButton('ink', 'flex-1')}><IconMessageCircle size={20} aria-hidden />Consultar por chat<IconChevronDown size={20} aria-hidden className="-mr-1" /></button>
      </div>
      {variant.price && quantity > 1 ? <p className="tnum mt-3 text-text">Total por {quantity}: <span className="font-semibold text-ink">{cop(variant.price * quantity)}</span></p> : null}
      <p role="status" className="mt-3 text-sm text-muted">
        {typeof state === 'object' ? <span className="text-bad">{state.error.replace(/\.?$/, '.')} También puedes <Contact bare message={about} className="underline underline-offset-3">escribirnos directo</Contact>.</span> : 'El mensaje sale con un código para ubicar tu consulta. Aún no estás comprando.'}
      </p>

      <div data-on={bar} inert={!bar} className="ask-bar fixed inset-x-0 bottom-(--tabs) z-20 flex items-center gap-4 border-t border-line bg-white px-5 py-2 lg:hidden">
        <p className="min-w-0 flex-1 leading-tight"><span className="tnum block font-display text-item text-ink">{variant.price === null ? 'A consultar' : cop(variant.price * quantity)}</span>{label ? <span className="block truncate text-sm text-muted">{quantity > 1 ? `${quantity} x ` : ''}{label}</span> : null}</p>
        <button type="submit" aria-haspopup="dialog" aria-busy={state === 'sending'} className={siteButton('ink')}><IconMessageCircle size={20} aria-hidden />Consultar</button>
      </div>
    </form>
  );
}
