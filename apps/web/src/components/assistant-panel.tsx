'use client';
import type { ChatCard, ChatMessage, ChatPiece, SupplyOverview } from '@athenea/contracts';
import { useIsMutating } from '@tanstack/react-query';
import { IconArrowLeft, IconArrowUp, IconPlayerStopFilled, IconRefresh, IconX } from '@tabler/icons-react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ask, useDecide, useSupply, useTalk, useTalking } from '@/lib/assistant';
import { fly } from '@/lib/fly';
import { ago, plural } from '@/lib/format';
import { AssistantChanges } from './assistant-changes';
import { Cards, Door, Message, Mine, Words, type Opening } from './assistant-talk';
import { Owl } from './owl';
import { Button, cx, Failed, Skeleton } from './ui';

type Part = { text: string } | { card: ChatCard };
/** Lo que se está contestando ahora mismo. Al terminar queda guardado y llega con lo demás. */
type Live = { question: string; parts: Part[]; doing?: string; error?: string };
/** Lo que se le puede pedir. `fill`: se completa antes de mandarlo. */
const ASK_BOT = [{ say: 'Comparar la página con Dropi ahora', text: 'Comparar la página con Dropi' }, { say: 'Pedir la hoja de un proveedor', fill: 'Exporta los productos del proveedor ', after: ' con la plantilla de la empresa' }, { say: 'Buscar un producto en Dropi', fill: 'Busca ' }, { say: 'Ver todo lo que puedo pedir', text: 'Menú' }];
const ASK_AI = ['¿Qué es lo más urgente?', '¿Qué proveedores perdieron más productos?'];
const SLOW_MS = 75_000, LOST_MS = 4 * 60_000, FORGET_MS = 40 * 60_000;

/** Qué decir mientras se espera al bot. Una hoja grande puede tardar 20 minutos, pero a lo que se le escribe contesta en segundos. */
function useWaiting(last?: ChatMessage) {
  const [now, setNow] = useState(0), waits = !!last?.working;
  useEffect(() => { if (!waits) return; const tick = () => setNow(Date.now()); tick(); const t = setInterval(tick, 10_000); return () => clearInterval(t); }, [waits, last?.id]);
  if (!last?.working) return {};
  const age = now - Date.parse(last.at);
  if (last.who === 'me') return age > LOST_MS ? { lost: 'El bot no me contestó. Inténtalo otra vez en un momento.' } : { doing: age > SLOW_MS ? 'Está tardando más de lo normal' : 'Preguntándole al bot' };
  return age > FORGET_MS ? { lost: 'Esto debió terminar hace rato. Pídelo otra vez.' } : { doing: 'Trabajando en eso' };
}

/** Lo primero que se ve: cómo está el catálogo frente a Dropi. */
function Today({ state, onOpen }: { state: SupplyOverview; onOpen: (to: Opening) => void }) {
  const { undo } = useDecide(), { report, pending, groups, empty, last } = state;
  if (!report) return <div><h3 className="text-xl">Todavía no tengo la primera lista</h3><p className="mt-2 text-muted">Cuando el bot la mande, aquí te cuento qué cambió en Dropi y tú decides.</p></div>;
  return (
    <div>
      <h3 className="tnum text-xl">{pending ? `Encontré ${plural(pending, 'cambio', 'cambios')}` : 'Todo está al día'}</h3>
      <p className="mt-1.5 text-muted">Comparé {plural(report.rows, 'producto', 'productos')} con Dropi {ago(report.at)}.{pending ? ' Nada cambia hasta que lo apruebes.' : ''}</p>
      {groups.length ? <div className="-mx-3 mt-4">{groups.map((g) => <Door key={g.kind} to={{ kind: g.kind }} n={g.count} odd={g.odd} onOpen={onOpen} />)}</div> : null}
      {empty.length ? <p className="mt-4">{empty.length === 1 ? 'Se quedaría' : 'Se quedarían'} sin productos: {empty.slice(0, 4).map((s, i) => <Fragment key={s.name}>{i ? ', ' : ''}<button type="button" onClick={() => onOpen({ kind: 'gone', supplier: s.name })} className="rounded font-medium text-brand hover:underline">{s.name}</button></Fragment>)}{empty.length > 4 ? ` y ${empty.length - 4} más` : ''}.</p> : null}
      {last ? <p className="mt-2 text-muted">Lo último: {plural(last.count, 'cambio aprobado', 'cambios aprobados')} {ago(last.at)}. <button type="button" disabled={undo.isPending} onClick={() => undo.mutate(last.id)} className="rounded font-medium text-brand hover:underline disabled:opacity-50">{undo.isPending ? 'Deshaciendo…' : 'Deshacer'}</button></p> : null}
    </div>
  );
}

export default function AssistantPanel({ open, from, fresh, onClose }: { open: boolean; /** Desde dónde llega el búho. */ from?: DOMRect; /** Hay algo en la conversación que no se ha visto. */ fresh: boolean; onClose: () => void }) {
  const { data: state, error, refetch } = useSupply(), { data: log = [] } = useTalk(!!state?.talks), { say, restart, again } = useTalking();
  const [talking, setTalking] = useState(false), [live, setLive] = useState<Live>(), [text, setText] = useState(''), [at, setAt] = useState<Opening>(), [glad, setGlad] = useState(0), [here, setHere] = useState(false);
  const nest = useRef<HTMLDivElement>(null), deciding = useIsMutating({ mutationKey: ['assistant'] }) > 0;
  const box = useRef<HTMLDialogElement>(null), scroll = useRef<HTMLDivElement>(null), input = useRef<HTMLTextAreaElement>(null), going = useRef<AbortController>(undefined);
  const last = log.at(-1), { doing: awaited, lost } = useWaiting(last), sending = say.isPending ? say.variables.text : undefined;
  const answering = !!live && !live.error, doing = live?.doing ?? (sending ? 'Preguntándole al bot' : live ? undefined : awaited), ai = state?.talks === 'ai';

  useLayoutEffect(() => {
    const el = box.current!;
    if (!open) { el.close(); return; }
    if (fresh) { setTalking(true); setAt(undefined); }
    // En el celular ocupa la pantalla; en el computador se puede seguir trabajando al lado
    if (window.matchMedia('(width < 40rem)').matches) el.showModal(); else el.show();
    fly(nest.current!, from);
    // Llega con el portátil y lo guarda para atender
    const t = setTimeout(() => setHere(true), 260); return () => { clearTimeout(t); setHere(false); };
    // Solo al abrir: lo que llegue después ya se está viendo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, from]);
  useEffect(() => { if (!glad) return; const t = setTimeout(() => setGlad(0), 2_200); return () => clearTimeout(t); }, [glad]);
  const mood = glad ? 'glad' : !here || doing || deciding ? 'works' : 'listens';
  // En el documento: el botón que se acaba de usar pudo desaparecer, y con él lo que tenía el foco. Lo que se abra encima se cierra primero
  useEffect(() => {
    if (!open) return;
    const close = (e: globalThis.KeyboardEvent) => { const at = e.target as Element; if (e.key === 'Escape' && !e.defaultPrevented && (at === document.body || at.closest('dialog') === box.current)) onClose(); };
    document.addEventListener('keydown', close); return () => document.removeEventListener('keydown', close);
  }, [open, onClose]);
  useEffect(() => () => going.current?.abort(), []);
  // Lo último se mantiene a la vista mientras crece, hasta que la persona mueva la lista
  const talk = useRef<HTMLDivElement>(null), follow = useRef(false), latest = last?.id;
  useEffect(() => { follow.current = true; }, [latest, talking, open, sending]);
  useEffect(() => {
    const keep = new ResizeObserver(() => { const end = talk.current!.lastElementChild as HTMLElement | null; if (follow.current && end && talk.current!.dataset.on) scroll.current!.scrollTop = Math.min(end.offsetTop - 16, scroll.current!.scrollHeight); });
    keep.observe(talk.current!); return () => keep.disconnect();
  }, []);

  // El inicio se ve desde arriba, aunque la conversación haya quedado en otro punto
  useLayoutEffect(() => { if (!talking) scroll.current!.scrollTop = 0; }, [talking]);

  /** Lo que se toca, y lo que se escribe si no hay inteligencia artificial, va para el bot tal cual. */
  const toBot = (said: string, option?: string) => { setTalking(true); setLive(undefined); say.mutate({ text: said, option }, { onError: () => { if (!option) setText(said); } }); };
  const stop = () => { going.current?.abort(); going.current = undefined; setLive(undefined); void again(); };
  const toAi = async (question: string) => {
    const control = going.current = new AbortController(); setTalking(true); setLive({ question, parts: [], doing: 'Pensando' });
    const edit = (change: (l: Live) => Live) => setLive((l) => l && change(l));
    const piece = (p: ChatPiece) => {
      if (p.t === 'doing') edit((l) => ({ ...l, doing: p.text }));
      else if (p.t === 'text') edit((l) => { const end = l.parts.at(-1); return { ...l, doing: undefined, parts: end && 'text' in end ? [...l.parts.slice(0, -1), { text: end.text + p.text }] : [...l.parts, { text: p.text }] }; });
      else if (p.t === 'card') edit((l) => ({ ...l, parts: [...l.parts, { card: { kind: p.kind, supplier: p.supplier } }] }));
    };
    try { await ask(question, piece, control.signal); await again(); if (going.current === control) setLive(undefined); }
    catch (cause) { if (!control.signal.aborted) edit((l) => ({ ...l, doing: undefined, error: cause instanceof TypeError ? 'Se cortó la conexión. Intenta otra vez.' : (cause as Error).message })); }
    finally { if (going.current === control) going.current = undefined; }
  };
  const send = (question: string) => { const said = question.trim(); if (!said || going.current || say.isPending) return; setText(''); if (ai) void toAi(said); else toBot(said); };
  const fill = (start: string, after = '') => { setText(start + after); requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(start.length, start.length); }); };
  const keys = (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } };
  const back = at ? () => setAt(undefined) : talking ? () => setTalking(false) : undefined, idea = '-mx-3 block w-[calc(100%+1.5rem)] rounded-xl px-3 py-2 text-left text-ink transition-colors duration-150 hover:bg-wash pointer-coarse:py-3';

  return (
    <dialog ref={box} aria-label="Asistente" onClose={onClose}
      className="fixed inset-0 z-30 m-0 hidden h-dvh max-h-none w-full max-w-none origin-bottom-right flex-col overflow-hidden bg-sheet p-0 text-text transition-[opacity,transform] duration-200 ease-out open:flex sm:inset-auto sm:right-5 sm:bottom-5 sm:h-[min(44rem,calc(100dvh-2.5rem))] sm:w-[30rem] sm:rounded-3xl sm:border sm:border-line sm:shadow-float sm:starting:translate-y-3 sm:starting:scale-[0.96] starting:opacity-0 print:hidden">
      <header className="flex items-center gap-3 pt-4 pr-4 pb-3 pl-6">
        {back ? <Button variant="ghost" size="icon" aria-label="Volver" title="Volver" onClick={back} className="-ml-3"><IconArrowLeft size={19} /></Button> : null}
        <div ref={nest} data-nest className="size-14 shrink-0">{open ? <Owl mood={mood} className="size-full" /> : null}</div>
        <div className="min-w-0 flex-1"><h2 className="text-base">Asistente</h2><p role="status" className="truncate text-muted">{doing ? `${doing}…` : state?.report ? `Datos de Dropi de ${ago(state.report.seenAt ?? state.report.at)}` : 'Compara la página con Dropi'}</p></div>
        {talking && log.length && !at && !doing ? <Button variant="ghost" size="icon" aria-label="Borrar la conversación" title="Borrar la conversación" loading={restart.isPending} onClick={() => restart.mutate(undefined, { onSuccess: () => { setLive(undefined); setTalking(false); } })}><IconRefresh size={18} /></Button> : null}
        <Button variant="ghost" size="icon" aria-label="Cerrar" title="Cerrar" onClick={onClose}><IconX size={19} /></Button>
      </header>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div inert={!!at} className="flex min-h-0 flex-1 flex-col">
          <div ref={scroll} onWheel={() => { follow.current = false; }} onTouchMove={() => { follow.current = false; }} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-2 pb-6 [scrollbar-width:thin]">
            {talking ? null : (
              <div className="space-y-7">
                {state ? <Today state={state} onOpen={setAt} /> : error ? <Failed error={error} retry={() => void refetch()} /> : <div className="space-y-3"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-4 w-4/5" /><Skeleton className="mt-6 h-40 w-full" /></div>}
                {state?.talks ? (
                  <div>
                    <p className="mb-0.5 text-muted">También me puedes pedir</p>
                    {state.bot ? ASK_BOT.map((i) => <button key={i.say} type="button" disabled={say.isPending} onClick={() => (i.text ? toBot(i.text) : fill(i.fill!, i.after))} className={idea}>{i.say}</button>) : null}
                    {ai ? ASK_AI.map((i) => <button key={i} type="button" onClick={() => send(i)} className={idea}>{i}</button>) : null}
                    {log.length ? <button type="button" onClick={() => setTalking(true)} className={cx(idea, 'font-medium text-brand!')}>Seguir la conversación</button> : null}
                  </div>
                ) : null}
              </div>
            )}
            <div ref={talk} data-on={talking || undefined} hidden={!talking} role="log" aria-live="polite" aria-busy={!!doing} className="space-y-6">
              {log.map((m, i) => <Message key={m.id} message={m} now={i === log.length - 1 && !live && !sending} busy={say.isPending || answering} state={state} onPick={(o) => toBot(o.title, o.id)} onOpen={setAt} onLeave={onClose} />)}
              {sending ? <Mine text={sending} /> : null}
              {live ? <>{log.some((m) => m.who === 'me' && m.text === live.question && m.id === log.findLast((x) => x.who === 'me')?.id) ? null : <Mine text={live.question} />}{live.parts.length || live.error ? (
                <div className="space-y-3.5 text-base leading-relaxed">{live.parts.map((p, i) => ('text' in p ? <Words key={i} text={p.text} /> : <Cards key={i} cards={[p.card]} state={state} onOpen={setAt} />))}{live.error ? <p role="alert" className="text-bad">{live.error}</p> : null}</div>
              ) : null}</> : null}
              {doing ? <p aria-hidden className="animate-pulse text-base text-muted">{doing}…</p> : lost && !live ? <p className="text-base text-bad">{lost}</p> : null}
            </div>
          </div>
          {state && !state.talks ? <p className="px-6 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-muted">Para pedirme cosas falta conectar el bot de Dropi.</p> : (
            <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="mx-4 mb-[max(1rem,env(safe-area-inset-bottom))] flex items-end gap-2 rounded-3xl border border-line-strong bg-sheet py-1.5 pr-1.5 pl-5 transition-[border-color,box-shadow] duration-150 focus-within:border-brand focus-within:ring-3 focus-within:ring-brand/18">
              <textarea ref={input} rows={1} value={text} maxLength={2_000} onChange={(e) => setText(e.target.value)} onKeyDown={keys} placeholder="Pídeme lo que necesites" aria-label="Tu mensaje" className="field-sizing-content max-h-36 min-h-10 flex-1 resize-none bg-transparent py-2.25 text-base text-ink outline-none pointer-coarse:text-[max(16px,1rem)]" />
              {answering ? <Button size="icon" aria-label="Parar" title="Parar" onClick={stop} className="size-10 rounded-full!"><IconPlayerStopFilled size={14} /></Button>
                : <Button type="submit" variant="primary" size="icon" aria-label="Enviar" title="Enviar" disabled={!text.trim() || say.isPending} className={cx('size-10 rounded-full!', !text.trim() && 'opacity-30!')}><IconArrowUp size={19} /></Button>}
            </form>
          )}
        </div>
        {at && state ? <div className="absolute inset-0 flex flex-col bg-sheet transition-[opacity,transform] duration-200 ease-out starting:translate-x-6 starting:opacity-0"><AssistantChanges key={`${at.kind} ${at.supplier ?? ''} ${at.doc ?? ''}`} {...at} state={state} onDone={() => setGlad(Date.now())} onBack={() => setAt(undefined)} /></div> : null}
      </div>
    </dialog>
  );
}
