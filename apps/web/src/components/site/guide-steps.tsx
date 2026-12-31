'use client';
import { IconCheck, IconCopy, IconRotate, IconX } from '@tabler/icons-react';
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Option, Step } from '@/guides';
import SHOTS from '@/guides/shots.json';
import { cop, count } from '@/lib/format';
import { dayName, fill, missing, PAY_AT, priceRange, twoWeeks } from '@/lib/guide';
import type { Piece } from '../../../figures/figures';
import { Contact } from './channels';
import { Field } from './form';
import { Glyph } from './glyphs';
import { Arrow, siteButton } from './parts';
import { Img } from './img';

type Of<K extends Step['kind']> = Extract<Step, { kind: K }>;
const PILL = 'min-h-12 rounded-full border border-line-strong bg-white px-5 py-2.5 text-left font-medium text-ink transition-colors duration-200 hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white';
/** Lo que cambia al tocar algo: entra de nuevo, y quien no ve la pantalla lo oye. */
const Answer = ({ on, className = '', children }: { on: string | number; className?: string; children: ReactNode }) => <div aria-live="polite" className={className}><div key={on} className="guide-answer">{children}</div></div>;

/** Un mensaje como se ve en el chat, y el botón para llevárselo. */
export function Copyable({ text, children }: { text: string; children?: ReactNode }) {
  const [state, setState] = useState<'idle' | 'done' | 'byHand'>('idle');
  useEffect(() => { if (state !== 'done') return; const timer = setTimeout(() => setState('idle'), 2_000); return () => clearTimeout(timer); }, [state]);
  return (
    <div>
      <p className="guide-bubble ml-auto w-fit rounded-3xl rounded-br-md bg-ink px-5 py-3.5 text-lead whitespace-pre-line text-white select-text [overflow-wrap:anywhere]">{children ?? text}</p>
      <div className="mt-4 flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
        {state === 'byHand' ? <p role="status" className="text-sm">Tu navegador no dejó copiarlo. Mantén presionado el mensaje.</p> : null}
        <button type="button" onClick={() => void (navigator.clipboard?.writeText(text) ?? Promise.reject(new Error())).then(() => setState('done'), () => setState('byHand'))} className={siteButton('outline')}>{state === 'done' ? <IconCheck size={20} aria-hidden /> : <IconCopy size={20} aria-hidden />}<span role="status">{state === 'done' ? 'Copiado' : 'Copiar'}</span></button>
      </div>
    </div>
  );
}

function Choose({ step: { options } }: { step: Of<'choose'> }) {
  const [at, setAt] = useState(0), now = options[at]!, drawn = options.some((o) => o.figure);
  return (
    <>
      <div role="group" aria-label="Opciones" className={drawn ? 'grid grid-cols-3 gap-2 sm:gap-3' : `flex gap-2.5 sm:flex-wrap ${options.length > 4 ? 'rail max-sm:-mx-5 max-sm:overflow-x-auto max-sm:px-5 max-sm:py-1 max-sm:*:shrink-0' : 'flex-wrap'}`}>
        {options.map((o: Option, i) => (drawn
          ? <button key={o.name} type="button" aria-pressed={i === at} onClick={() => setAt(i)} className="flex flex-col items-center gap-2 rounded-2xl bg-ice px-1.5 pt-4 pb-3.5 text-center text-sm font-medium text-ink outline-offset-2 transition-shadow duration-200 aria-pressed:shadow-[inset_0_0_0_2px_var(--color-ink)]"><Glyph piece={o.figure as Piece} eager className="size-14 sm:size-18" />{o.name}</button>
          : <button key={o.name} type="button" aria-pressed={i === at} onClick={() => setAt(i)} className={PILL}>{o.name}</button>))}
      </div>
      <Answer on={at} className="mt-8">
        {now.text ? <p className="max-w-[30ch] font-display text-piece text-balance text-ink">{now.text}</p> : null}
        {now.facts ? <dl className="mt-5 flex flex-wrap gap-x-12 gap-y-4">{now.facts.map(([name, value]) => <div key={name}><dt className="text-sm text-muted">{name}</dt><dd className="max-w-[34ch] font-medium text-ink">{value}</dd></div>)}</dl> : null}
        {now.message ? <div className={now.text ? 'mt-6' : ''}><Copyable text={now.message} /></div> : null}
      </Answer>
    </>
  );
}

/** El control que se arrastra. Lleva su propio valor pintado: el del navegador es distinto en cada uno. */
function Slider({ label, shown, value, min, max, step, onChange }: { label: string; shown: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6"><label htmlFor={id} className="text-lead">{label}</label><output htmlFor={id} className="tnum font-display text-part text-ink">{shown}</output></div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={shown} onChange={(e) => onChange(Number(e.target.value))} className="guide-range mt-4" style={{ '--at': (value - min) / (max - min || 1) } as CSSProperties} />
    </>
  );
}
const Gain = ({ value }: { value: number }) => <p className="flex flex-wrap items-baseline justify-between gap-x-6"><span className="text-lead">Ganas</span><span className="tnum font-display text-title text-brand">{cop(value)}</span></p>;
const Note = ({ children }: { children: ReactNode }) => <p className="mt-7 max-w-[56ch] text-sm text-pretty text-muted">{children}</p>;

function Price({ step: { costs, terms, note } }: { step: Of<'price'> }) {
  const [term, setTerm] = useState(0);
  const parts = terms ? [['Valor base', terms[term]![1]] as [string, number]] : costs, cost = parts.reduce((sum, [, n]) => sum + n, 0), range = priceRange(cost);
  const [asked, setAsked] = useState(range.start), price = Math.min(range.max, Math.max(range.min, asked));
  return (
    <>
      {terms ? <div role="group" aria-label="Plazo" className="mb-8 grid grid-cols-3 gap-2">{terms.map(([name, n], i) => <button key={name} type="button" aria-pressed={i === term} onClick={() => { setTerm(i); setAsked(priceRange(n).start); }} className={`${PILL} tnum px-2! text-center!`}>{name}</button>)}</div> : null}
      <Slider label="Le cobras" shown={cop(price)} value={price} {...range} onChange={setAsked} />
      <div aria-hidden className="mt-9 flex h-14 gap-0.5 overflow-hidden rounded-2xl">{parts.map(([name, n], i) => <span key={name} className={`guide-part ${i ? 'bg-line-strong' : 'bg-line'}`} style={{ flexGrow: n }} />)}<span className="guide-part bg-brand" style={{ flexGrow: price - cost }} /></div>
      <dl className="mt-5 border-b border-line pb-5">{parts.map(([name, n]) => <div key={name} className="flex justify-between gap-6 py-1"><dt>{name}</dt><dd className="tnum font-medium text-ink">{cop(n)}</dd></div>)}</dl>
      <div className="pt-5"><Gain value={price - cost} /></div>
      <Note>{note}</Note>
    </>
  );
}

function Earn({ step: { label, unit, rate, min, max, step, start, note } }: { step: Of<'earn'> }) {
  const [value, setValue] = useState(start);
  return (
    <>
      <Slider label={label} shown={unit === 'money' ? cop(value) : count(value)} {...{ value, min, max, step }} onChange={setValue} />
      <div className="mt-10 border-t border-line pt-7"><Gain value={value * rate} /></div>
      <Note>{note}</Note>
    </>
  );
}

const WEEK = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
function Payday({ step: { note } }: { step: Of<'payday'> }) {
  const [{ days, today }] = useState(() => twoWeeks(new Date()));
  const [at, setAt] = useState(today), cell = 'tnum grid aspect-square max-h-16 w-full place-items-center rounded-2xl font-medium transition-colors duration-200';
  return (
    <>
      <div className="grid grid-cols-7 gap-1.5 text-center sm:gap-2">
        {WEEK.map((d, i) => <span key={i} aria-hidden className="text-sm text-muted">{d}</span>)}
        {days.map((day, i) => (i < 7
          ? <button key={i} type="button" aria-pressed={i === at} aria-label={`Vendí el ${dayName(day)}`} onClick={() => setAt(i)} className={`${cell} bg-ice text-ink hover:bg-brand-wash aria-pressed:bg-ink aria-pressed:text-white`}>{day.getUTCDate()}</button>
          : <span key={i} aria-hidden className={`${cell} ${i === PAY_AT ? 'guide-pay bg-brand text-white' : 'text-muted'}`}>{day.getUTCDate()}</span>))}
      </div>
      <Answer on={at} className="mt-8">
        <p className="max-w-[26ch] font-display text-piece text-balance text-ink">Si vendes el {dayName(days[at]!)}, te pagamos el <span className="text-brand">{dayName(days[PAY_AT]!)}</span>.</p>
      </Answer>
      <Note>{note}</Note>
    </>
  );
}

function Write({ step: { to, blanks, message } }: { step: Of<'write'> }) {
  const [values, setValues] = useState<Record<string, string>>({}), [wrong, setWrong] = useState(false), form = useRef<HTMLDivElement>(null);
  const parts = fill(message, blanks, values), lacks = missing(blanks, values), text = parts.map((p) => p.text).join('');
  const set = (id: string, value: string) => setValues((v) => ({ ...v, [id]: value }));
  const ask = () => { setWrong(true); requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid], [data-wrong] button')?.focus()); };
  const bubble = parts.map((p, i) => (p.missing ? <span key={i} className="guide-blank">{p.text}</span> : p.text));
  return (
    <div ref={form}>
      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
        {blanks.map((b) => (b.options ? (
          <fieldset key={b.id} data-wrong={wrong && lacks.includes(b.id) ? '' : undefined}>
            <legend className="mb-2 font-medium text-ink">{b.label}</legend>
            <div className="flex gap-1">{b.options.map((o) => <button key={o} type="button" aria-pressed={values[b.id] === o} onClick={() => set(b.id, o)} className={`${PILL} tnum min-w-0 flex-1 px-0! text-center! first-letter:uppercase`}>{o}</button>)}</div>
            {wrong && lacks.includes(b.id) ? <p className="mt-1.5 text-sm text-bad">Elige uno</p> : null}
          </fieldset>
        ) : <Field key={b.id} label={b.label} optional={b.optional} placeholder={b.placeholder} maxLength={120} autoComplete="off" value={values[b.id] ?? ''} error={wrong && lacks.includes(b.id) ? 'Falta este dato' : undefined} onChange={(e) => set(b.id, e.target.value)} />))}
      </div>
      <div className="mt-8 border-t border-line pt-7">
        {to === 'client' && !lacks.length ? <Copyable text={text} /> : (
          <>
            <p className="guide-bubble ml-auto w-fit rounded-3xl rounded-br-md bg-ink px-5 py-3.5 text-lead whitespace-pre-line text-white [overflow-wrap:anywhere]">{bubble}</p>
            <div className="mt-4 flex justify-end">{lacks.length ? <button type="button" onClick={ask} className={siteButton('outline')}>{to === 'us' ? 'Enviar a soporte' : <><IconCopy size={20} aria-hidden />Copiar</>}</button> : <Contact message={text} className={siteButton('ink')}>Enviar a soporte</Contact>}</div>
          </>
        )}
      </div>
    </div>
  );
}

function Practice({ step: { rounds } }: { step: Of<'practice'> }) {
  const [round, setRound] = useState(0), [picked, setPicked] = useState<number>();
  const { client, replies } = rounds[round]!, reply = picked === undefined ? undefined : replies[picked], last = round === rounds.length - 1;
  return (
    <div key={round} className="guide-answer">
      {rounds.length > 1 ? <p className="tnum mb-5 text-sm text-muted">Cliente {round + 1} de {rounds.length}</p> : null}
      <p className="guide-bubble w-fit rounded-3xl rounded-bl-md bg-ice px-5 py-3.5 text-lead text-ink">{client}</p>
      <div role="group" aria-label="Tu respuesta" className="mt-6 grid justify-items-end gap-3">
        {replies.map((r, i) => {
          const on = i === picked, Icon = r.good ? IconCheck : IconX;
          return <button key={r.text} type="button" aria-pressed={on} disabled={Boolean(reply?.good) && !on} onClick={() => setPicked(i)} className={`guide-bubble flex w-fit items-start gap-3 rounded-3xl rounded-br-md border px-5 py-3.5 text-left text-lead transition-[background-color,border-color,opacity] duration-200 disabled:opacity-40 ${on ? r.good ? 'border-ink bg-ink text-white' : 'border-bad bg-bad-wash text-ink' : 'border-line-strong bg-white text-ink enabled:hover:border-ink'}`}>{on ? <Icon size={20} role="img" aria-label={r.good ? 'Buena respuesta' : 'Mejor no'} className={`mt-1 shrink-0 ${r.good ? 'text-cyan' : 'text-bad'}`} /> : null}{r.text}</button>;
        })}
      </div>
      <div aria-live="polite" className="mt-7 empty:hidden">
        {reply ? (
          <div key={picked} className="guide-answer">
            <p className="max-w-[48ch] text-lead text-pretty text-ink">{reply.why}</p>
            {reply.good && !last ? <button type="button" onClick={() => { setRound(round + 1); setPicked(undefined); }} className={siteButton('outline', 'group mt-5')}>Otro cliente<Arrow /></button> : null}
            {!reply.good ? <p className="mt-1.5">Prueba con la otra.</p> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Check({ step: { items, done } }: { step: Of<'check'> }) {
  const [on, setOn] = useState<number[]>([]), all = on.length === items.length;
  return (
    <>
      <ul className="-mt-3">
        {items.map((item, i) => {
          const ticked = on.includes(i);
          return <li key={item} className="border-b border-line"><button type="button" role="checkbox" aria-checked={ticked} onClick={() => setOn(ticked ? on.filter((n) => n !== i) : [...on, i])} className="group flex min-h-15 w-full items-center gap-4 py-3 text-left text-lead text-ink"><span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-lg border-2 transition-colors duration-200 ${ticked ? 'border-brand bg-brand text-white' : 'border-line-strong bg-white group-hover:border-ink'}`}>{ticked ? <IconCheck size={20} className="guide-tick" /> : null}</span><span className={`transition-colors duration-200 ${ticked ? 'text-muted' : ''}`}>{item}</span></button></li>;
        })}
      </ul>
      <div aria-live="polite" className="mt-7 flex min-h-12 flex-wrap items-center justify-between gap-x-6 gap-y-3">
        {all ? <><p className="guide-answer font-display text-piece text-ink">{done}</p><button type="button" onClick={() => setOn([])} className="inline-flex min-h-11 items-center gap-2 font-medium text-brand hover:text-ink"><IconRotate size={20} aria-hidden />Otra venta</button></> : <p className="tnum text-muted">{on.length} de {items.length}</p>}
      </div>
    </>
  );
}

function Shot({ step: { shot, notes } }: { step: Of<'page'> }) {
  const [at, setAt] = useState(0), { alto, marcas } = (SHOTS as unknown as Record<string, { alto: number; marcas: [number, number, number, number][] }>)[shot]!;
  return (
    <div className="grid items-center gap-x-10 gap-y-6 sm:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
      <div className="guide-shot" style={{ aspectRatio: `390 / ${alto}`, '--ratio': 390 / alto } as CSSProperties}>
        <Img src={`/guias/${shot}.jpg`} alt="" className="size-full" />
        {marcas.map(([x, y, w, h], i) => <button key={i} type="button" aria-pressed={i === at} aria-label={notes[i]![0]} onClick={() => setAt(i)} className="guide-mark" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }}><b>{i + 1}</b></button>)}
      </div>
      <Answer on={at}>
        <p className="font-display text-piece text-balance text-ink">{notes[at]![0]}</p>
        <p className="mt-2 max-w-[34ch] text-lead text-pretty">{notes[at]![1]}</p>
      </Answer>
    </div>
  );
}

export function StepBody({ step }: { step: Step }) {
  switch (step.kind) {
    case 'choose': return <Choose step={step} />;
    case 'price': return <Price step={step} />;
    case 'earn': return <Earn step={step} />;
    case 'payday': return <Payday step={step} />;
    case 'write': return <Write step={step} />;
    case 'practice': return <Practice step={step} />;
    case 'check': return <Check step={step} />;
    case 'page': return <Shot step={step} />;
  }
}
