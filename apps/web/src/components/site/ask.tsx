'use client';
import type { ProductDetail } from '@athenea/contracts';
import { IconBrandWhatsapp, IconMinus, IconPlus } from '@tabler/icons-react';
import { useId, useRef, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { cop, price } from '@/lib/format';
import { siteButton } from './parts';

// randomUUID solo existe en https y localhost; así también funciona al probar desde un celular en la red local
const uuid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0]! & (15 >> (Number(c) / 4)))).toString(16));

/** Registra la consulta y abre WhatsApp con el mensaje y el código ya escritos. */
export function Ask({ variants, optionName, fallback }: { variants: ProductDetail['variants']; optionName: string | null; fallback: string }) {
  const [chosen, setChosen] = useState(() => variants.find((v) => v.available)?.id);
  const [quantity, setQuantity] = useState(1);
  const [state, setState] = useState<'idle' | 'sending' | { error: string }>('idle');
  const key = useRef<string>(undefined);
  const name = useId();
  const variant = variants.find((v) => v.id === chosen);
  const single = variants.length === 1;
  const change = (run: () => void) => { key.current = undefined; setState('idle'); run(); };

  async function send() {
    if (!variant) return;
    setState('sending');
    key.current ??= uuid();
    try {
      const { whatsappUrl } = await api<{ whatsappUrl: string }>('/orders', { method: 'POST', body: { idempotencyKey: key.current, items: [{ variantId: variant.id, quantity }] } });
      window.location.assign(whatsappUrl);
      setTimeout(() => setState('idle'), 1500);
    } catch (error) {
      setState({ error: error instanceof ApiError ? error.message : 'No pudimos preparar la consulta.' });
    }
  }

  if (!variants.some((v) => v.available)) {
    return <div><p className="text-lg font-medium text-ink">Agotado por ahora</p><a href={fallback} target="_blank" rel="noopener" className={siteButton('outline', 'mt-5')}><IconBrandWhatsapp size={20} aria-hidden />Preguntar cuándo vuelve</a></div>;
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void send(); }}>
      {single ? <p className="tnum font-display text-3xl font-medium tracking-[-0.02em] text-ink">{price(variant?.price ?? null)}</p> : (
        <fieldset>
          <legend className="mb-3 font-medium text-ink">{optionName ? optionName.charAt(0).toUpperCase() + optionName.slice(1).toLowerCase() : 'Elige una opción'}</legend>
          <div className="overflow-hidden rounded-2xl border border-line-strong">
            {variants.map((v) => (
              <label key={v.id} className="flex cursor-pointer items-center gap-3 border-t border-line px-4 py-3.5 transition-colors duration-150 first:border-0 hover:bg-ice has-checked:bg-brand-wash has-disabled:cursor-not-allowed has-disabled:text-muted has-disabled:hover:bg-transparent has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-brand">
                <input type="radio" name={name} value={v.id} checked={v.id === chosen} disabled={!v.available} onChange={() => change(() => setChosen(v.id))} className="size-4 shrink-0 outline-none" />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{v.label}</span>
                <span className="tnum shrink-0 font-medium">{v.available ? price(v.price) : 'Agotado'}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Cantidad" className="flex h-12 items-center rounded-full border border-line-strong">
          <button type="button" aria-label="Una menos" disabled={quantity === 1} onClick={() => change(() => setQuantity((n) => n - 1))} className="grid size-11 place-items-center rounded-full text-ink disabled:text-line-strong"><IconMinus size={18} aria-hidden /></button>
          <output className="tnum w-6 text-center font-medium text-ink">{quantity}</output>
          <button type="button" aria-label="Una más" disabled={quantity === 99} onClick={() => change(() => setQuantity((n) => n + 1))} className="grid size-11 place-items-center rounded-full text-ink disabled:text-line-strong"><IconPlus size={18} aria-hidden /></button>
        </div>
        <button type="submit" disabled={state === 'sending'} aria-busy={state === 'sending'} className={siteButton('ink', 'flex-1')}><IconBrandWhatsapp size={20} aria-hidden />{state === 'sending' ? 'Abriendo WhatsApp…' : 'Consultar por WhatsApp'}</button>
      </div>
      {variant?.price && quantity > 1 ? <p className="tnum mt-3 text-muted">Total: <span className="font-medium text-ink">{cop(variant.price * quantity)}</span></p> : null}
      <p role="status" className="mt-3 text-sm text-pretty text-muted">
        {typeof state === 'object' ? <span className="text-bad">{state.error} También puedes <a href={fallback} target="_blank" rel="noopener" className="underline underline-offset-3">escribirnos directo</a>.</span> : 'El mensaje sale con un código para ubicar tu consulta. Aún no estás comprando.'}
      </p>
    </form>
  );
}
