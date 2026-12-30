'use client';
import { JOIN_QUESTIONS, type CourseCard } from '@athenea/contracts';
import { IconCheck, IconPlayerPlayFilled, IconUserPlus, IconX } from '@tabler/icons-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '@/lib/api';
import { plain } from '@/lib/copy';
import { finished, joined, useKept, useMember } from '@/lib/progress';
import { courseMeta, lessonMeta, lessonPath } from '@/lib/training';
import { Already, DOCUMENT_ERROR, isDocument } from './already';
import { Contact } from './channels';
import { Consent, Field, PHONE_ERROR, focusWrong, phoneDigits, type Errors } from './form';
import { Glyph } from './glyphs';
import { Arrow, headline, Photo, siteButton, Wrap } from './parts';
import { Sheets } from './pieces';
import { Prose } from './prose';

const TITLE = 'Únete a ATHENEA+';
const HEADING = 'font-display text-part text-balance text-ink outline-none';

/** Dos pasos para empezar a vender: ver la capacitación y registrarse. Siempre se llega a la capacitación, también quien ya la vio: al registro se pasa con un botón, o al terminar la última pieza. */
export function Join({ course, privacy }: { course: CourseCard; privacy: string }) {
  const kept = useKept();
  const [passed, setPassed] = useState(false);
  useEffect(() => { if (location.hash === '#datos') setPassed(true); }, []);

  const member = useMember(), step = member ? 3 : passed ? 2 : 1;
  const steps = [
    ['Mira la capacitación', `Es corta y gratis: ${courseMeta(course.lessons)}.`],
    ['Regístrate', 'Tres preguntas de lo que viste y tus datos. Con eso ya haces parte de ATHENEA+.'],
  ] as const;
  const sheet = useRef<HTMLDivElement>(null), before = useRef(step), acted = useRef(false);
  useEffect(() => {
    // Solo al avanzar con un clic: a quien apenas llega no se le mueve la página
    if (step > before.current && acted.current) sheet.current?.querySelector<HTMLElement>('h2')?.focus();
    before.current = step;
  }, [step]);

  return (
    <div className="tile-night scene bg-night text-mist">
      <Wrap className="grid items-start gap-x-16 gap-y-8 pt-8 pb-12 md:pt-14 md:pb-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="lg:sticky lg:top-28">
          <h1 className={`max-w-[12ch] ${headline(TITLE)}`}>{TITLE}</h1>
          <p className="mt-4 max-w-[34ch] text-lead text-pretty md:mt-5">Cualquiera puede vender con nosotros, y empezar toma pocos minutos.</p>
          <ol aria-label="Pasos" className="mt-12 max-lg:hidden">
            {steps.map(([title, text], i) => (
              <li key={title} aria-current={i + 1 === step ? 'step' : undefined} className="group relative flex gap-5 pb-9 last:pb-0">
                <span aria-hidden className={`absolute top-8 -bottom-1 left-[13px] w-1.5 bg-[linear-gradient(90deg,#0a8fea_50%,#0766bd_50%)] transition-opacity duration-300 group-last:hidden ${i + 1 < step ? '' : 'opacity-30'}`} />
                <Glyph piece="gem" className={`relative size-8 shrink-0 transition-[filter] duration-300 ${i + 1 > step ? 'brightness-50 saturate-50' : ''}`} />
                <div className="pt-0.5">
                  <h2 className={`flex items-center gap-2 font-display text-item ${i + 1 > step ? 'text-mist' : 'text-white'}`}>{title}{i + 1 < step ? <IconCheck size={20} role="img" aria-label="Listo" className="text-cyan" /> : null}</h2>
                  <p className="mt-1.5 max-w-[38ch] text-pretty">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div ref={sheet} onClickCapture={() => { acted.current = true; }} className="min-w-0 rounded-3xl bg-white p-5 text-text sm:p-8 lg:p-10">
          {step < 3 ? <p className="tnum mb-2 lg:hidden">Paso {step} de {steps.length}</p> : null}
          {step === 1 ? <Watch course={course} seen={kept?.seen ?? []} done={finished(course, kept)} onPass={() => setPassed(true)} /> : step === 2 ? <Register visitor={kept?.visitor} privacy={privacy} onDone={joined} /> : <Welcome />}
        </div>
      </Wrap>
    </div>
  );
}

function Watch({ course, seen, done, onPass }: { course: CourseCard; seen: string[]; done: boolean; onPass: () => void }) {
  const { lessons } = course, next = lessons.find((l) => !seen.includes(l.id)) ?? lessons[0]!;
  return (
    <>
      <h2 tabIndex={-1} className={HEADING}>{course.title}</h2>
      {course.description ? <p className="mt-3 max-w-[56ch] whitespace-pre-line text-lead text-pretty">{plain(course.description)}</p> : null}
      <ul className="mt-7 border-b border-line">
        {lessons.map((l) => (
          <li key={l.id} className="border-t border-line">
            <Link href={lessonPath(course, l)} className="group flex items-center gap-4 py-4 sm:gap-5">
              <span className={`relative grid aspect-video w-28 shrink-0 place-items-center overflow-hidden rounded-xl sm:w-36 ${l.kind === 'video' ? 'tile-night bg-night text-white' : 'bg-ice'}`}>
                {l.kind === 'video' ? <>{l.thumbUrl ? <Photo src={l.thumbUrl} alt="" sizes="9rem" upTo={480} /> : null}<span className="relative grid size-9 place-items-center rounded-full bg-night/75"><IconPlayerPlayFilled size={16} aria-hidden /></span></> : <Sheets className="absolute inset-0 m-auto size-[82%]" />}
              </span>
              <span className="min-w-0 flex-1"><span className="line-clamp-2 font-display text-item text-ink transition-colors duration-200 [overflow-wrap:anywhere] group-hover:text-brand">{l.title}</span><span className="tnum mt-1 block text-muted">{lessonMeta(l)}</span></span>
              {seen.includes(l.id) ? <span className="inline-flex shrink-0 items-center gap-1.5 text-brand"><IconCheck size={20} aria-hidden /><span className="max-sm:sr-only">Vista</span></span> : null}
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
        {done ? <button type="button" onClick={onPass} className={siteButton('ink', 'group max-sm:w-full')}>Ir al registro<Arrow /></button> : (
          <>
            <Link href={lessonPath(course, next)} className={siteButton('ink', 'group max-sm:w-full')}>{seen.some((id) => lessons.some((l) => l.id === id)) ? 'Continuar' : 'Empezar'}<Arrow /></Link>
            <button type="button" onClick={onPass} className="min-h-11 font-medium text-brand hover:text-ink hover:underline max-sm:mx-auto">Ya la vi, seguir</button>
          </>
        )}
      </div>
      <div className="mt-8 border-t border-line pt-5"><Already /></div>
    </>
  );
}

const EMPTY = { name: '', phone: '', document: '' };
type Answers = Partial<Record<(typeof JOIN_QUESTIONS)[number]['id'], string>>;
/** Lo que se puede avisar sin ir al servidor. Él lo revisa todo de nuevo. */
function check(answers: Answers, form: typeof EMPTY, consent: boolean): Errors {
  const errors: Errors = {};
  for (const q of JOIN_QUESTIONS) if (!answers[q.id]) errors[q.id] = 'Elige una opción';
  if (!form.name.trim()) errors.name = 'Escribe tu nombre';
  if (phoneDigits(form.phone).length !== 10) errors.phone = PHONE_ERROR;
  if (!isDocument(form.document)) errors.document = DOCUMENT_ERROR;
  if (!consent) errors.consent = 'Necesitamos tu autorización para registrarte';
  return errors;
}

/** Se responde una vez y se explica enseguida, se acierte o no: cuenta la primera respuesta. Son botones y no casillas para que las flechas del teclado no respondan solas. */
function Question({ q, given, error, onAnswer }: { q: (typeof JOIN_QUESTIONS)[number]; given?: string; error?: string; onAnswer: (option: string) => void }) {
  const right = q.options[q.right], hit = given === right;
  return (
    <fieldset aria-describedby={error ? `${q.id}-e` : undefined}>
      <legend className="mb-3 max-w-[44ch] font-medium text-pretty text-ink">{q.text}</legend>
      <div className="flex flex-wrap gap-2.5 max-sm:flex-col">
        {q.options.map((o, i) => {
          const good = given && o === right, bad = given === o && !good;
          return (
            <button key={o} type="button" aria-pressed={given === o} aria-disabled={given ? true : undefined} data-wrong={error && !i ? true : undefined} onClick={() => { if (!given) onAnswer(o); }}
              className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-4 py-2 text-left font-medium transition-colors duration-200 ${!given ? `text-ink hover:border-ink hover:bg-ice ${error ? 'border-bad' : 'border-line-strong'}` : `cursor-default ${good ? 'border-brand bg-brand-wash text-ink' : bad ? 'border-line-strong text-muted' : 'border-line text-muted'}`}`}>
              {/* El mismo hueco antes y después de responder, para que nada se corra */}
              <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full border ${good ? 'border-brand bg-brand text-white' : bad ? 'border-muted bg-muted text-white' : given ? 'border-line' : 'border-line-strong'}`}>{good ? <IconCheck size={16} /> : bad ? <IconX size={16} /> : null}</span>
              {o}
            </button>
          );
        })}
      </div>
      <p role="status" className={given ? 'mt-3 max-w-[56ch] text-pretty text-text' : ''}>{given ? <><strong className="font-semibold text-ink">{hit ? 'Así es.' : `Es otra: ${right.charAt(0).toLowerCase()}${right.slice(1)}.`}</strong> {q.why}</> : null}</p>
      {error ? <p id={`${q.id}-e`} className="mt-1.5 text-sm text-bad">{error}</p> : null}
    </fieldset>
  );
}

/** Las preguntas y los datos, en una sola hoja y con un solo botón. */
function Register({ visitor, privacy, onDone }: { visitor?: string; privacy: string; onDone: () => void }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [form, setForm] = useState(EMPTY);
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [state, setState] = useState<'idle' | 'sending' | { error: string }>('idle');
  const node = useRef<HTMLFormElement>(null), policy = useRef<HTMLDialogElement>(null);
  const fail = (found: Errors) => { setErrors(found); focusWrong(node.current); };
  async function send(e: FormEvent) {
    e.preventDefault();
    const found = check(answers, form, consent);
    if (Object.keys(found).length) return fail(found);
    setErrors({}); setState('sending');
    try { await api('/applicants', { method: 'POST', body: { ...form, answers, visitor, consent } }); onDone(); }
    catch (error) {
      const known = error instanceof ApiError ? error : undefined;
      if (known?.issues.length) { setState('idle'); return fail(Object.fromEntries(known.issues.map((i) => [i.path.replace('answers.', ''), i.path === 'phone' ? 'Revisa este número' : i.message]))); }
      setState({ error: known?.message ?? 'No pudimos guardar tu registro. Intenta de nuevo.' });
    }
  }
  const field = (key: keyof typeof EMPTY) => ({ value: form[key], error: errors[key], onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }) });
  return (
    <>
      <form ref={node} noValidate onSubmit={(e) => void send(e)}>
        <h2 tabIndex={-1} className={HEADING}>Regístrate</h2>
        <p className="mt-3 max-w-[52ch] text-lead text-pretty">Primero, tres preguntas de lo que acabas de ver. Si fallas alguna, te la explicamos y sigues.</p>
        <div className="mt-7 space-y-8">
          {JOIN_QUESTIONS.map((q) => (
            <Question key={q.id} q={q} given={answers[q.id]} error={errors[q.id]} onAnswer={(o) => { setAnswers({ ...answers, [q.id]: o }); setErrors({ ...errors, [q.id]: undefined }); }} />
          ))}
        </div>
        <div className="mt-9 grid gap-5 border-t border-line pt-8 sm:grid-cols-2">
          <Field label="Nombre completo" autoComplete="name" maxLength={120} className="sm:col-span-2" {...field('name')} />
          <Field label="WhatsApp" type="tel" inputMode="tel" autoComplete="tel" maxLength={24} placeholder="300 123 4567" {...field('phone')} />
          <Field label="Cédula" inputMode="numeric" autoComplete="off" maxLength={18} placeholder="1.234.567.890" {...field('document')} />
        </div>
        <div className="mt-8">
          <Consent checked={consent} error={errors.consent} onChange={setConsent}>Autorizo a ATHENEA+ a guardar y usar mi nombre, mi WhatsApp, mi cédula y mis respuestas para registrarme como distribuidor y contactarme. Leí la <a href="/politica-privacidad" target="_blank" onClick={(e) => { e.preventDefault(); policy.current?.showModal(); }} className="text-brand underline underline-offset-3 hover:text-ink">política de privacidad</a>.</Consent>
          <p className="mt-3 max-w-[60ch] pl-8 text-sm text-pretty text-muted">Los usamos solo para eso. Puedes pedir que los corrijamos o los borremos cuando quieras.</p>
          <button type="submit" disabled={state === 'sending'} aria-busy={state === 'sending'} className={siteButton('ink', 'mt-7 w-full sm:w-auto')}><IconUserPlus size={20} aria-hidden />{state === 'sending' ? 'Guardando…' : 'Registrarme'}</button>
          <p role="alert" className="mt-3 text-sm text-bad">{typeof state === 'object' ? state.error : ''}</p>
        </div>
      </form>
      {/* Se lee aquí mismo, sin perder lo escrito */}
      <dialog ref={policy} aria-label="Política de privacidad" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }} className="m-auto max-h-[min(85dvh,48rem)] w-[min(46rem,calc(100%-2rem))] overflow-y-auto overscroll-contain rounded-3xl bg-white text-text backdrop:bg-night/70">
        <div className="sticky top-0 flex items-center justify-between gap-4 border-b border-line bg-white px-5 py-3 sm:px-8">
          <p className="font-display text-item text-ink">Política de privacidad</p>
          <button type="button" onClick={() => policy.current?.close()} aria-label="Cerrar" className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-ink hover:bg-ice"><IconX size={24} aria-hidden /></button>
        </div>
        <div className="p-5 sm:p-8"><Prose text={privacy} /></div>
      </dialog>
    </>
  );
}

const Welcome = () => (
  <div className="receipt">
    <h2 tabIndex={-1} className={`max-w-[20ch] ${HEADING}`}>¡Felicidades! Ya eres parte de ATHENEA+</h2>
    <p className="mt-4 max-w-[48ch] text-lead text-pretty">Ya puedes empezar a vender. Mira lo que tenemos y escríbenos cuando tengas tu primer cliente. ¡Mucha suerte!</p>
    <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
      <Link href="/catalogo" className={siteButton('ink', 'group')}>Ver catálogo<Arrow /></Link>
      <Contact message="Hola ATHENEA+, ya me registré para vender." className={siteButton('outline')}>Escríbenos</Contact>
    </div>
    <div className="mt-10 border-t border-line pt-7">
      <h3 className="font-display text-item text-ink">Ya tienes abiertas las capacitaciones</h3>
      <p className="mt-1.5 max-w-[48ch] text-pretty">Ahí queda la que acabas de ver, y las que vayamos publicando para vender más y conseguir clientes. Son opcionales.</p>
      <Link href="/capacitaciones" className={siteButton('outline', 'group mt-5 max-sm:w-full')}>Ver capacitaciones<Arrow /></Link>
    </div>
  </div>
);
