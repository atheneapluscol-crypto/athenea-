'use client';
import type { CourseDetail } from '@athenea/contracts';
import { IconArrowLeft } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { plain } from '@/lib/copy';
import { ready, sendSurvey, useKept } from '@/lib/progress';
import { Arrow, siteButton, Wrap } from './parts';

const ID = 'encuesta';
/** Espera a que se cierre lo que la tapa. Si no hay nada que preguntar, no se mueve nada. */
export const goToSurvey = () => setTimeout(() => document.getElementById(ID)?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 350);

type Answers = Record<string, string | number>;
const POINTS = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 19 : 46, a = (Math.PI / 5) * i - Math.PI / 2; return [50 + r * Math.cos(a), 52 + r * Math.sin(a)].map((n) => n.toFixed(1)).join(' '); });
const ON = ['#6df1ff', '#0a8fea', '#1fe0f8', '#0766bd', '#14b4f4', '#0a4f9e', '#0b7fdc', '#0766bd', '#1fe0f8', '#0a8fea'], OFF = ['#fff', '#b4cee2', '#eaf3fa', '#9dbdd6', '#d3e4f1', '#9dbdd6', '#d3e4f1', '#abc8de', '#fff', '#bfd6e7'];
/** Una estrella tallada como las figuras de la página. */
const Star = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 100 100" aria-hidden className="block w-full">{POINTS.map((p, i) => <path key={i} d={`M50 52L${p}L${POINTS[(i + 1) % 10]}z`} fill={(on ? ON : OFF)[i]} className="transition-[fill] duration-200" />)}</svg>
);

function Scale({ label, value, onPick }: { label: string; value?: number; onPick: (n: number) => void }) {
  const [over, setOver] = useState(0);
  const upTo = over || value || 0;
  return (
    <div className="max-w-sm">
      <div role="radiogroup" aria-label={label} className="flex" onPointerLeave={() => setOver(0)}>
        {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} de 5`} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOver(n); }} onClick={() => onPick(n)} className="flex-1 rounded-2xl p-1 transition-transform duration-200 ease-out active:scale-95 sm:p-1.5"><Star on={n <= upTo} /></button>)}
      </div>
      <p aria-hidden className="mt-1 flex justify-between px-1.5 text-sm text-muted"><span>Nada</span><span>Mucho</span></p>
    </div>
  );
}

/** Unas pocas preguntas, de a una. Aparece sola cuando la persona termina, y nunca vuelve a preguntar lo mismo. */
export function SurveyBand({ course }: { course: CourseDetail }) {
  const asks = ready(course, useKept());
  const [shown, setShown] = useState(false);
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [state, setState] = useState<'idle' | 'sending' | 'done' | { error: string }>('idle');
  const first = useRef(true), title = useRef<HTMLHeadingElement>(null), done = state === 'done';
  useEffect(() => { if (asks) setShown(true); }, [asks]);
  useEffect(() => { if (first.current) { first.current = false; return; } title.current?.focus({ preventScroll: true }); }, [at, done]);
  if (!shown) return null;

  const { survey } = course, q = survey[at]!, last = at === survey.length - 1, value = answers[q.id], skippable = value !== undefined || (q.kind !== 'scale' && q.kind !== 'choice');
  const answer = (v: string | number) => { setAnswers((a) => ({ ...a, [q.id]: v })); if (!last) setTimeout(() => setAt((n) => (n === at ? at + 1 : n)), q.kind === 'scale' ? 420 : 260); };
  const some = Object.values(answers).some((v) => typeof v === 'number' || v.trim());
  async function send() {
    setState('sending');
    try { await sendSurvey(course.id, Object.fromEntries(Object.entries(answers).filter(([, v]) => v !== ''))); setState('done'); }
    catch (error) { setState({ error: (error as Error).message }); }
  }
  return (
    <Wrap className="pt-12 md:pt-16">
      <section id={ID} aria-label="Encuesta" className="survey scroll-mt-24 rounded-3xl bg-ice p-6 md:p-10">
        {state === 'done' ? <h2 ref={title} tabIndex={-1} role="status" className="font-display text-part text-balance text-ink outline-none">Gracias. Con esto mejoramos la próxima.</h2> : (
          <div key={q.id} className="survey-step grid gap-x-12 gap-y-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-center">
            <div>
              <p className="tnum text-muted">{at ? `Pregunta ${at + 1} de ${survey.length}` : `Terminaste. ${survey.length > 1 ? `${survey.length} preguntas` : 'Una pregunta'}, sin tu nombre`}</p>
              <h2 ref={title} tabIndex={-1} className="mt-2 max-w-[20ch] font-display text-part text-balance [overflow-wrap:anywhere] text-ink outline-none">{plain(q.text)}</h2>
            </div>
            <div>
              {q.kind === 'scale' ? <Scale label={q.text} value={value as number | undefined} onPick={answer} />
                : q.kind === 'choice' ? <div role="radiogroup" aria-label={q.text} className="flex flex-wrap gap-3">{q.options.map((o) => <button key={o} type="button" role="radio" aria-checked={value === o} onClick={() => answer(o)} className={`${siteButton('outline')} h-auto! min-h-12 bg-white py-2.5 text-left whitespace-normal! aria-checked:border-ink aria-checked:bg-ink aria-checked:text-white`}>{o}</button>)}</div>
                  : <textarea aria-label={q.text} rows={3} maxLength={500} value={(value as string | undefined) ?? ''} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} placeholder="Escríbelo aquí, o déjalo en blanco" className="block w-full resize-y rounded-xl border border-line-strong bg-white px-4 py-3 text-base text-ink transition-colors duration-150 hover:border-ink/45" />}
              {at || last || skippable ? <div className="mt-6 flex items-center gap-3">
                {last ? <button type="button" disabled={!some || state === 'sending'} onClick={() => void send()} className={siteButton('ink')}>{state === 'sending' ? 'Enviando…' : 'Enviar'}</button> : skippable ? <button type="button" onClick={() => setAt(at + 1)} className={siteButton('ink', 'group')}>Siguiente<Arrow /></button> : null}
                {at ? <button type="button" onClick={() => setAt(at - 1)} aria-label="Pregunta anterior" title="Pregunta anterior" className="first:-ml-3.5 grid size-12 place-items-center rounded-full text-ink transition-colors duration-200 hover:bg-white"><IconArrowLeft size={20} aria-hidden /></button> : null}
              </div> : null}
              {typeof state === 'object' ? <p role="alert" className="mt-3 text-sm text-bad">{state.error}</p> : null}
            </div>
          </div>
        )}
      </section>
    </Wrap>
  );
}
