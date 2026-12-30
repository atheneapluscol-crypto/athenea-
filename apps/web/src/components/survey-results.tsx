'use client';
import type { SurveyQuestion, SurveyResults as Results } from '@athenea/contracts';
import { IconStarFilled } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/lib/api';
import { ago, count, plural } from '@/lib/format';
import { Button, Failed, cx } from './ui';

type Tally = Results['questions'][string];
const FEW = 3, EMPTY: Tally = { counts: {}, texts: [], written: 0 };
const sum = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b, 0);

/** Lo que han respondido al terminar. Las preguntas son las mismas en todas las capacitaciones y no se cambian aquí. */
export function SurveyResults({ course, survey, finished }: { course: string; survey: SurveyQuestion[]; finished: number }) {
  const { data, error, refetch } = useQuery({ queryKey: ['training-stats', 'survey', course], queryFn: () => api<Results>(`/admin/training/courses/${course}/survey`), refetchInterval: 60_000 });
  const total = data?.total ?? 0;
  if (!survey.length) return null;
  return (
    <section aria-labelledby="encuesta">
      <h2 id="encuesta" className="text-base">Qué opinan al terminar</h2>
      <p className="tnum mt-0.5 text-muted">{total ? `${plural(total, 'persona ha respondido', 'personas han respondido')}${finished >= total ? `, de ${count(finished)} que terminaron` : ''}. Es anónimo.` : 'A quien termina se le hacen unas preguntas cortas, sin pedirle el nombre. ' + (data ? 'Todavía nadie responde.' : '')}</p>
      {error && !data ? <Failed error={error} retry={() => void refetch()} /> : null}
      {total ? (
        <ol className="mt-4">
          {survey.map((q) => {
            const tally = data?.questions[q.id] ?? EMPTY;
            return (
              <li key={q.id} className="border-t border-line py-5">
                <h3 className="font-medium text-ink [overflow-wrap:anywhere]">{q.text}</h3>
                <div className="mt-3 max-w-xl">{q.kind === 'scale' ? <Scale tally={tally} /> : q.kind === 'choice' ? <Choice options={q.options} tally={tally} /> : <Written tally={tally} />}</div>
              </li>
            );
          })}
        </ol>
      ) : null}
    </section>
  );
}

const Bar = ({ share, className }: { share: number; className?: string }) => <span className={cx('block h-1.5 overflow-hidden rounded-full bg-ink/7', className)}><span className="block h-full rounded-full bg-brand transition-[width] duration-300 ease-out" style={{ width: `${share * 100}%` }} /></span>;
const Nobody = () => <p className="text-muted">Sin respuestas.</p>;

function Scale({ tally }: { tally: Tally }) {
  const total = sum(tally.counts), average = Object.entries(tally.counts).reduce((s, [n, c]) => s + Number(n) * c, 0) / total;
  if (!total) return <Nobody />;
  return (
    <div className="flex items-center gap-7">
      <p className="tnum shrink-0"><span className="block text-2xl font-semibold text-ink">{average.toLocaleString('es-CO', { maximumFractionDigits: 1 })}</span><span className="text-xs text-muted">de 5</span></p>
      <ul className="min-w-0 flex-1 space-y-1">{[5, 4, 3, 2, 1].map((n) => { const c = tally.counts[n] ?? 0; return <li key={n} className="tnum grid grid-cols-[1.75rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-xs text-muted"><span className="flex items-center gap-0.5">{n}<IconStarFilled size={11} aria-label="estrellas" /></span><Bar share={c / total} /><span className="text-right text-ink">{count(c)}</span></li>; })}</ul>
    </div>
  );
}

function Choice({ options, tally }: { options: string[]; tally: Tally }) {
  const total = sum(tally.counts);
  if (!total) return <Nobody />;
  return (
    <ul className="space-y-2.5">
      {/* Primero las opciones de hoy; después, lo que respondieron cuando eran otras */}
      {[...new Set([...options, ...Object.keys(tally.counts)])].map((o) => {
        const c = tally.counts[o] ?? 0;
        return <li key={o}><p className="tnum flex justify-between gap-4 text-ink"><span className="[overflow-wrap:anywhere]">{o}</span><span className="shrink-0">{count(c)}<span className="text-xs text-muted"> · {Math.round((c / total) * 100)} %</span></span></p><Bar share={c / total} className="mt-1.5" /></li>;
      })}
    </ul>
  );
}

function Written({ tally: { texts, written } }: { tally: Tally }) {
  const [all, setAll] = useState(false);
  if (!texts.length) return <Nobody />;
  return (
    <>
      <ul className="space-y-2">{(all ? texts : texts.slice(0, FEW)).map((t, i) => <li key={i} className="w-fit max-w-full rounded-xl rounded-tl-sm bg-canvas px-3.5 py-2"><p className="whitespace-pre-line text-ink [overflow-wrap:anywhere]">{t.text}</p><p className="mt-0.5 text-xs text-muted">{ago(t.at)}</p></li>)}</ul>
      {texts.length > FEW ? <Button size="sm" variant="ghost" className="mt-1.5 -ml-3 text-brand!" onClick={() => setAll(!all)}>{all ? 'Ver menos' : written > texts.length ? `Ver las últimas ${count(texts.length)} de ${count(written)}` : `Ver las ${count(texts.length)}`}</Button> : null}
    </>
  );
}
