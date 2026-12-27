'use client';
import type { SurveyQuestion, SurveyResults } from '@athenea/contracts';
import { IconChevronDown, IconChevronUp, IconPlus, IconStarFilled, IconTrash, IconX } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/lib/api';
import { ago, count, plural } from '@/lib/format';
import { randomId } from '@/lib/progress';
import { Button, Input, Textarea, cx } from './ui';

type Kind = SurveyQuestion['kind'];
type Tally = SurveyResults['questions'][string];
const MAX = 5, FEW = 3;
const KINDS: { kind: Kind; name: string; add: string }[] = [
  { kind: 'scale', name: 'Calificación de 1 a 5', add: 'Calificación' },
  { kind: 'choice', name: 'Elige una opción', add: 'Opciones' },
  { kind: 'text', name: 'Respuesta escrita', add: 'Respuesta escrita' },
];
const EMPTY: Tally = { counts: {}, texts: [], written: 0 };
const fresh = (kind: Kind): SurveyQuestion => { const base = { id: randomId().slice(0, 8), text: '' }; return kind === 'choice' ? { ...base, kind, options: ['', ''] } : { ...base, kind }; };
const sum = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b, 0);

/** Qué le falta a una pregunta para poder guardarla. */
export function surveyError(survey: SurveyQuestion[]): string | null {
  for (const q of survey) {
    if (!q.text.trim()) return 'Hay una pregunta sin escribir';
    if (q.kind === 'choice') { const o = q.options.map((x) => x.trim()); if (o.some((x) => !x)) return `Falta escribir una opción en “${q.text}”`; if (new Set(o).size < o.length) return `Hay dos opciones iguales en “${q.text}”`; }
  }
  return null;
}

/** Las preguntas y, debajo de cada una, lo que han respondido. */
export function SurveyEditor({ course, survey, finished, onChange }: { course: string; survey: SurveyQuestion[]; finished: number; onChange: (survey: SurveyQuestion[]) => void }) {
  const { data } = useQuery({ queryKey: ['training-stats', 'survey', course], queryFn: () => api<SurveyResults>(`/admin/training/courses/${course}/survey`), refetchInterval: 60_000 });
  const total = data?.total ?? 0;
  const set = (i: number, q: SurveyQuestion) => onChange(survey.map((x, n) => (n === i ? q : x)));
  const swap = (i: number, by: number) => { const next = [...survey]; next.splice(i + by, 0, ...next.splice(i, 1)); onChange(next); };
  return (
    <section aria-labelledby="encuesta">
      <h2 id="encuesta" className="text-base">Encuesta al terminar</h2>
      <p className="tnum mt-0.5 text-muted">{!survey.length ? 'Sin preguntas. Quien termine no verá ninguna encuesta.' : total ? `${plural(total, 'persona la ha respondido', 'personas la han respondido')}${finished >= total ? `, de ${count(finished)} que terminaron` : ''}. Es anónima.` : 'Le aparece a cada persona al terminar, una sola vez y sin pedirle el nombre. Todavía nadie la responde.'}</p>
      <ol className="mt-4">
        {survey.map((q, i) => (
          <li key={q.id} aria-label={`Pregunta ${i + 1}`} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2 border-t border-line py-5">
            <span className="tnum pt-2 text-muted">{i + 1}</span>
            <div className="min-w-0">
              <div className="flex items-start gap-2">
                <Textarea rows={1} aria-label={`Texto de la pregunta ${i + 1}`} aria-invalid={q.text.trim() ? undefined : true} autoFocus={!q.text} maxLength={200} placeholder="Escribe la pregunta" value={q.text} onChange={(e) => set(i, { ...q, text: e.target.value.replace(/\n/g, ' ') })} className="field-sizing-content min-h-0! resize-none! font-medium" />
                <span className="flex shrink-0">
                  {survey.length > 1 ? <span className="flex max-sm:hidden"><Button variant="ghost" size="icon" aria-label={`Subir la pregunta ${i + 1}`} title="Subir" disabled={!i} onClick={() => swap(i, -1)}><IconChevronUp size={18} /></Button><Button variant="ghost" size="icon" aria-label={`Bajar la pregunta ${i + 1}`} title="Bajar" disabled={i === survey.length - 1} onClick={() => swap(i, 1)}><IconChevronDown size={18} /></Button></span> : null}
                  <Button variant="ghost" size="icon" aria-label={`Quitar la pregunta ${i + 1}`} title="Quitar" onClick={() => onChange(survey.filter((x) => x.id !== q.id))}><IconTrash size={16} /></Button>
                </span>
              </div>
              <p className="mt-1.5 text-xs text-muted">{KINDS.find((k) => k.kind === q.kind)!.name}</p>
              <div className="mt-3 max-w-xl">{q.kind === 'scale' ? <Scale tally={data?.questions[q.id] ?? EMPTY} /> : q.kind === 'choice' ? <Choice q={q} tally={data?.questions[q.id] ?? EMPTY} onChange={(options) => set(i, { ...q, options })} /> : <Written tally={data?.questions[q.id] ?? EMPTY} />}</div>
            </div>
          </li>
        ))}
      </ol>
      {survey.length < MAX ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-t border-line pt-4">
          <span className="mr-1 text-muted">Agregar pregunta</span>
          {KINDS.map(({ kind, add }) => <Button key={kind} size="sm" onClick={() => onChange([...survey, fresh(kind)])}><IconPlus size={15} aria-hidden />{add}</Button>)}
        </div>
      ) : <p className="border-t border-line pt-4 text-muted">Cinco preguntas es el máximo: con más, la gente la deja a medias.</p>}
    </section>
  );
}

const Bar = ({ share, className }: { share: number; className?: string }) => <span className={cx('block h-1.5 overflow-hidden rounded-full bg-ink/7', className)}><span className="block h-full rounded-full bg-brand transition-[width] duration-300 ease-out" style={{ width: `${share * 100}%` }} /></span>;

function Scale({ tally }: { tally: Tally }) {
  const total = sum(tally.counts), average = total ? Object.entries(tally.counts).reduce((s, [n, c]) => s + Number(n) * c, 0) / total : 0;
  if (!total) return <p aria-hidden className="flex gap-1 text-line-strong">{[1, 2, 3, 4, 5].map((n) => <IconStarFilled key={n} size={20} />)}</p>;
  return (
    <div className="flex items-center gap-7">
      <p className="tnum shrink-0"><span className="block text-2xl font-semibold text-ink">{average.toLocaleString('es-CO', { maximumFractionDigits: 1 })}</span><span className="text-xs text-muted">de 5</span></p>
      <ul className="min-w-0 flex-1 space-y-1">{[5, 4, 3, 2, 1].map((n) => { const c = tally.counts[n] ?? 0; return <li key={n} className="tnum grid grid-cols-[1.75rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-xs text-muted"><span className="flex items-center gap-0.5">{n}<IconStarFilled size={11} aria-label="estrellas" /></span><Bar share={c / total} /><span className="text-right text-ink">{count(c)}</span></li>; })}</ul>
    </div>
  );
}

function Choice({ q, tally, onChange }: { q: Extract<SurveyQuestion, { kind: 'choice' }>; tally: Tally; onChange: (options: string[]) => void }) {
  const total = sum(tally.counts), old = Object.entries(tally.counts).filter(([text]) => !q.options.includes(text));
  return (
    <>
      <ul className="space-y-2.5">
        {q.options.map((o, i) => {
          const c = tally.counts[o] ?? 0;
          return (
            <li key={i}>
              <div className="flex items-center gap-2">
                <Input aria-label={`Opción ${i + 1}`} aria-invalid={o.trim() ? undefined : true} maxLength={80} placeholder={`Opción ${i + 1}`} value={o} onChange={(e) => onChange(q.options.map((x, n) => (n === i ? e.target.value : x)))} />
                {total ? <span className="tnum w-20 shrink-0 text-right text-ink">{count(c)}<span className="text-xs text-muted"> · {Math.round((c / total) * 100)} %</span></span> : null}
                {q.options.length > 2 ? <Button variant="ghost" size="icon" aria-label={`Quitar la opción ${i + 1}`} title="Quitar" onClick={() => onChange(q.options.filter((_, n) => n !== i))}><IconX size={16} /></Button> : null}
              </div>
              {total ? <Bar share={c / total} className={cx('mt-1.5', q.options.length > 2 ? 'mr-[8.25rem]' : 'mr-[5.5rem]')} /> : null}
            </li>
          );
        })}
      </ul>
      {q.options.length < 6 ? <Button size="sm" variant="ghost" className="mt-1.5 -ml-3 text-brand!" onClick={() => onChange([...q.options, ''])}><IconPlus size={15} aria-hidden />Agregar opción</Button> : null}
      {old.length ? <p className="tnum mt-2 text-xs text-muted">Antes de cambiar las opciones: {old.map(([text, c]) => `“${text}”, ${count(c)}`).join('; ')}</p> : null}
    </>
  );
}

function Written({ tally: { texts, written } }: { tally: Tally }) {
  const [all, setAll] = useState(false);
  if (!texts.length) return <p className="rounded-lg border border-dashed border-line-strong px-3 py-2 text-muted">Cada persona escribe lo que quiera, o la deja en blanco.</p>;
  return (
    <>
      <ul className="space-y-2">{(all ? texts : texts.slice(0, FEW)).map((t, i) => <li key={i} className="w-fit max-w-full rounded-xl rounded-tl-sm bg-canvas px-3.5 py-2"><p className="whitespace-pre-line text-ink [overflow-wrap:anywhere]">{t.text}</p><p className="mt-0.5 text-xs text-muted">{ago(t.at)}</p></li>)}</ul>
      {texts.length > FEW ? <Button size="sm" variant="ghost" className="mt-1.5 -ml-3 text-brand!" onClick={() => setAll(!all)}>{all ? 'Ver menos' : written > texts.length ? `Ver las últimas ${count(texts.length)} de ${count(written)}` : `Ver las ${count(texts.length)}`}</Button> : null}
    </>
  );
}
