'use client';
import { ACCENTS, SIZES, THEMES, USUAL, type Block, type Preferences, type Section, type Trend } from '@athenea/contracts';
import { IconCheck, IconChevronDown, IconChevronUp, IconEye, IconEyeOff, IconHome } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { SECTION_ICONS } from '@/components/shell';
import { Button, cx } from '@/components/ui';
import { api, query } from '@/lib/api';
import { drop } from '@/lib/drop';
import { place, useDrag } from '@/lib/arrange';
import { ACCENT_NAMES, BLOCK_NAMES, GROUPS, SECTION_NAMES, flip, isUsual, moveSection, paired, shade, step, useChangeTaste, useTaste, visible, wear } from '@/lib/taste';
import { RANGES, type By } from '@/lib/trend';

const THEME_NAMES: Record<Preferences['theme'], string> = { light: 'Claro', dark: 'Oscuro', auto: 'Como el equipo' }, SIZE_NAMES: Record<Preferences['size'], string> = { s: 'Pequeño', m: 'Normal', l: 'Grande' };
const PART = 'border-t border-line pt-7 pb-9 first-of-type:border-0 first-of-type:pt-0 last-of-type:pb-0';

export default function Personalize() {
  const taste = useTaste(), change = useChangeTaste();
  /** Si cambia el tema, cae como una gota sobre lo que se tocó. */
  const dress = (next: Preferences, from: Element) => { if (shade(next.theme) === document.documentElement.dataset.theme) change(next); else void drop(from, () => { wear(next); change(next); }); };
  const reset = (from: Element) => { const before = taste; dress(USUAL, from); toast.success('El panel volvió a como venía', { action: { label: 'Deshacer', onClick: (e) => dress(before, e.currentTarget) } }); };
  return (
    <>
      <header className="mb-7 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div><h1 className="text-xl tracking-[-0.015em]">Personalización</h1><p className="mt-1 text-muted">Los cambios se ven y se guardan al instante.</p></div>
        {isUsual(taste) ? null : <Button onClick={(e) => reset(e.currentTarget)}>Volver a como venía</Button>}
      </header>
      <Look taste={taste} change={change} dress={dress} />
      <Layout taste={taste} change={change} />
      <Opening taste={taste} change={change} />
    </>
  );
}
type Props = { taste: Preferences; change: (c: Partial<Preferences>) => void };

/** Una elección entre pocas, con el teclado como un grupo de opciones. */
function Choice<T extends string>({ name, value, current, label, onPick, children, className }: { name: string; value: T; current: T; label: string; onPick: (v: T, from: Element) => void; children: ReactNode; className?: string }) {
  return <label className={cx('group relative cursor-pointer', className)}><input type="radio" name={name} value={value} checked={value === current} aria-label={label} onChange={(e) => onPick(value, e.currentTarget)} className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0" />{children}</label>;
}
const RING = 'transition-shadow duration-150 shadow-[0_0_0_1px_var(--color-line)] group-hover:shadow-[0_0_0_1px_var(--color-line-strong)] peer-checked:shadow-[0_0_0_2px_var(--color-brand)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-brand';

function Look({ taste, change, dress }: Props & { dress: (next: Preferences, from: Element) => void }) {
  return (
    <section aria-label="Cómo se ve" className={PART}>
      <div className="grid gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <fieldset className="min-w-0">
          <legend className="mb-3 text-base font-semibold text-ink">Tema</legend>
          <div className="grid grid-cols-3 gap-3 sm:gap-5">
            {THEMES.map((t) => (
              <Choice key={t} name="tema" value={t} current={taste.theme} label={THEME_NAMES[t]} onPick={(theme, from) => dress({ ...taste, theme }, from)}>
                <span className={cx('relative block aspect-[8/5] overflow-hidden rounded-xl', RING)}>{t === 'auto' ? <><Mini dark={false} /><span className="absolute inset-0 [clip-path:polygon(62%_0,100%_0,100%_100%,38%_100%)]"><Mini dark /></span></> : <Mini dark={t === 'dark'} />}</span>
                <span className={cx('mt-2 block text-center', t === taste.theme ? 'font-medium text-ink' : 'text-muted')}>{THEME_NAMES[t]}</span>
              </Choice>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-col gap-8">
          <fieldset>
            <legend className="mb-3 text-base font-semibold text-ink">Color</legend>
            <div className="flex flex-wrap items-center gap-3">
              {ACCENTS.map((a) => <Choice key={a} name="color" value={a} current={taste.accent} label={ACCENT_NAMES[a]} onPick={(accent) => change({ accent })}><span data-accent={a} title={ACCENT_NAMES[a]} className={cx('dye grid size-10 place-items-center rounded-full text-sheet transition-shadow duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-brand', a === taste.accent && 'shadow-[0_0_0_2px_var(--color-sheet),0_0_0_4px_var(--dye)]')}>{a === taste.accent ? <IconCheck size={18} stroke={2.6} aria-hidden /> : null}</span></Choice>)}
            </div>
            <p className="mt-3 text-muted" aria-live="polite">{ACCENT_NAMES[taste.accent]}</p>
          </fieldset>
          <fieldset>
            <legend className="mb-3 text-base font-semibold text-ink">Tamaño</legend>
            <div className="grid max-w-sm grid-cols-3 gap-3">
              {SIZES.map((s, i) => <Choice key={s} name="tamano" value={s} current={taste.size} label={SIZE_NAMES[s]} onPick={(size) => change({ size })}><span className={cx('flex h-[4.5rem] flex-col items-center justify-between rounded-xl pt-2 pb-2.5', RING)}><span aria-hidden className="grid flex-1 place-items-center font-semibold text-ink" style={{ fontSize: [15, 19, 25][i] }}>Aa</span><span className={cx('text-xs', s === taste.size ? 'font-medium text-ink' : 'text-muted')}>{SIZE_NAMES[s]}</span></span></Choice>)}
            </div>
          </fieldset>
        </div>
      </div>
    </section>
  );
}

/** El panel en pequeño, con los colores de cada tema. */
const Mini = ({ dark }: { dark: boolean }) => (
  <span aria-hidden data-paint={dark ? 'dark' : 'light'} className="paint absolute inset-0 flex gap-[4%] bg-(--p-canvas) p-[4%]">
    <span className="flex w-[22%] flex-col gap-[7%] pt-[5%]"><span className="size-2 rounded-full bg-brand sm:size-2.5" />{[70, 90, 60, 80].map((w, i) => <span key={w} className="h-[4%] rounded-full bg-(--p-text)" style={{ width: `${w}%`, opacity: i ? 0.28 : 0.8 }} />)}</span>
    <span className="flex flex-1 flex-col gap-[8%] rounded-md bg-(--p-sheet) p-[6%] shadow-[0_0_0_1px_var(--p-line)]"><span className="h-[7%] w-2/5 rounded-full bg-(--p-text) opacity-80" /><span className="flex flex-1 items-end gap-[4%]">{[35, 50, 42, 68, 55, 88, 74].map((h) => <span key={h} className="flex-1 rounded-[1px] bg-brand" style={{ height: `${h}%` }} />)}</span></span>
  </span>
);

const LINE = 'before:absolute before:inset-x-0 before:-top-[3px] before:z-10 before:h-[3px] before:rounded-full before:bg-brand', TAIL = 'after:absolute after:inset-x-0 after:-bottom-[3px] after:z-10 after:h-[3px] after:rounded-full after:bg-brand';

/** Las mismas piezas del panel, en su sitio: se arrastran para ordenarlas y el ojo las oculta. */
function Layout({ taste, change }: Props) {
  const blocks = taste.blocks, hiddenBlocks = taste.blocksHidden, shown = visible(blocks, hiddenBlocks);
  const moveBlock = (id: string, before: string | null) => { if (id !== before) change({ blocks: place(blocks, id, before) as Block[] }); };
  const drag = useDrag('bloque', blocks, moveBlock);
  return (
    <section aria-labelledby="orden" className={PART}>
      <h2 id="orden" className="text-base">Menú y Resumen</h2>
      <p className="mt-0.5 text-muted"><span className="pointer-coarse:hidden">Arrastra para ordenar. </span>Lo que ocultes no se borra: sus datos siguen ahí.</p>
      <div className="mt-4 grid gap-4 rounded-2xl border border-line bg-canvas p-3 md:grid-cols-[17rem_minmax(0,1fr)] md:gap-5 md:p-4">
        <div className="flex flex-col gap-4 md:py-2">
          {GROUPS.map((g, i) => <Group key={g.label} label={g.label} sections={g.sections} taste={taste} change={change} home={i === 0} />)}
        </div>
        <div className="rounded-xl border border-line bg-sheet p-4 shadow-sheet sm:p-5">
          <p className="mb-3 font-semibold text-ink">Resumen</p>
          <ul aria-label="Partes del Resumen" className="grid grid-cols-3 gap-3" {...drag.zone}>
            {blocks.map((b, i) => {
              const off = hiddenBlocks.includes(b), half = paired(shown, b) && Math.abs(blocks.indexOf('consultas') - blocks.indexOf('pendientes')) === 1;
              return (
                <li key={b} data-drag={b} {...drag.item(b)} className={cx('group/item relative cursor-grab rounded-xl border bg-sheet p-3 transition-colors duration-150 active:cursor-grabbing', off ? 'border-dashed border-line-strong' : 'border-line hover:border-line-strong', half ? (b === 'consultas' ? 'col-span-2 max-sm:col-span-3' : 'max-sm:col-span-3') : 'col-span-3', drag.before === b && LINE, drag.before === null && i === blocks.length - 1 && TAIL)}>
                  <div className="flex min-h-8 items-center gap-1"><span className={cx('min-w-0 flex-1 truncate font-medium', off ? 'text-muted' : 'text-ink')}>{BLOCK_NAMES[b]}</span><Tools name={BLOCK_NAMES[b]} list={blocks} id={b} off={off} onMove={(before) => moveBlock(b, before)} onFlip={() => change({ blocksHidden: flip(hiddenBlocks, b) })} /></div>
                  {off ? null : <Sketch block={b} />}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Group({ label, sections, taste, change, home }: Props & { label: string; sections: readonly Section[]; home: boolean }) {
  const own = taste.menu.filter((s) => sections.includes(s)), move = (id: string, before: string | null) => { if (id !== before) change({ menu: moveSection(taste.menu, id as Section, before as Section | null) }); };
  const drag = useDrag(`menu-${label}`, own, move);
  // Una sección oculta no puede ser la que abre el panel
  const hide = (s: Section) => { const menuHidden = flip(taste.menuHidden, s); change({ menuHidden, ...(taste.start === s && menuHidden.includes(s) ? { start: 'resumen' as const } : {}) }); };
  return (
    <div>
      <p className="mb-1.5 px-3 text-xs text-muted">{label}</p>
      {home ? <p className="mb-1 flex h-10 items-center gap-2.5 px-3 font-medium text-muted"><IconHome size={18} stroke={1.7} aria-hidden />Resumen<span className="ml-auto text-xs font-normal">Siempre visible</span></p> : null}
      <ul aria-label={`Menú, ${label}`} className="flex flex-col gap-1" {...drag.zone}>
        {own.map((s, i) => {
          const off = taste.menuHidden.includes(s), I = SECTION_ICONS[s];
          return (
            <li key={s} data-drag={s} {...drag.item(s)} className={cx('group/item relative flex min-h-10 cursor-grab items-center gap-2.5 rounded-lg border pr-1 pl-3 font-medium transition-colors duration-150 active:cursor-grabbing', off ? 'border-dashed border-line-strong text-muted' : 'border-line bg-sheet text-ink hover:border-line-strong', drag.before === s && LINE, drag.before === null && i === own.length - 1 && TAIL)}>
              <I size={18} stroke={1.7} aria-hidden className={off ? 'opacity-50' : 'text-muted'} /><span className="min-w-0 flex-1 truncate">{SECTION_NAMES[s]}</span>
              <Tools name={SECTION_NAMES[s]} list={own} id={s} off={off} onMove={(before) => move(s, before)} onFlip={() => hide(s)} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const TOOL = 'grid h-8 w-7 place-items-center rounded-md text-muted transition-[color,opacity] duration-150 hover:text-ink pointer-coarse:h-10 pointer-coarse:w-9';
function Tools<T extends string>({ name, list, id, off, onMove, onFlip }: { name: string; list: readonly T[]; id: T; off: boolean; onMove: (before: T | null) => void; onFlip: () => void }) {
  const quiet = 'disabled:invisible pointer-fine:opacity-0 pointer-fine:group-hover/item:opacity-100 pointer-fine:group-focus-within/item:opacity-100';
  return (
    <span className="flex shrink-0">
      <button type="button" aria-label={`Subir ${name}`} title="Subir" disabled={list[0] === id} onClick={() => onMove(step(list, id, -1))} className={cx(TOOL, quiet)}><IconChevronUp size={16} aria-hidden /></button>
      <button type="button" aria-label={`Bajar ${name}`} title="Bajar" disabled={list.at(-1) === id} onClick={() => onMove(step(list, id, 1))} className={cx(TOOL, quiet)}><IconChevronDown size={16} aria-hidden /></button>
      <button type="button" aria-pressed={!off} aria-label={`Mostrar ${name}`} title={off ? 'Mostrar' : 'Ocultar'} onClick={onFlip} className={TOOL}>{off ? <IconEyeOff size={17} aria-hidden /> : <IconEye size={17} aria-hidden />}</button>
    </span>
  );
}

/** Lo justo para reconocer cada parte. */
function Sketch({ block }: { block: Block }) {
  if (block === 'cifras') return <span aria-hidden className="mt-1 grid grid-cols-4 gap-3">{[40, 55, 30, 45].map((w) => <span key={w} className="space-y-1.5"><span className="block h-1.5 w-3/4 rounded-full bg-ink/10" /><span className="block h-3 rounded bg-ink/25" style={{ width: `${w}%` }} /></span>)}</span>;
  if (block === 'grafico') return <span aria-hidden className="mt-1 grid grid-cols-3 gap-4"><span className="col-span-2 flex h-16 items-end gap-1">{[30, 42, 36, 58, 48, 70, 52, 64, 84, 60, 76, 100, 72, 88].map((h, i) => <span key={i} className="flex-1 rounded-t-[2px] bg-brand" style={{ height: `${h}%` }} />)}</span><span className="flex flex-col justify-between py-1">{[100, 62, 40, 24].map((w) => <span key={w} className="block h-1.5 rounded-full bg-brand/60" style={{ width: `${w}%` }} />)}</span></span>;
  return <span aria-hidden className="mt-1.5 block space-y-2.5">{(block === 'consultas' ? [55, 70, 48] : [80, 62, 74]).map((w) => <span key={w} className="flex items-center justify-between gap-3"><span className="h-1.5 rounded-full bg-ink/12" style={{ width: `${w}%` }} /><span className="h-1.5 w-3 rounded-full bg-ink/12" /></span>)}</span>;
}

/** Cada opción se ve como lo que abre; las del gráfico, con las consultas de verdad. */
function Opening({ taste, change }: Props) {
  const starts = ['resumen', ...visible(taste.menu, taste.menuHidden)] as const;
  return (
    <section aria-labelledby="abrir" className={PART}>
      <h2 id="abrir" className="mb-5 text-base">Cómo abre</h2>
      <fieldset>
        <legend className="mb-3 text-muted">El panel empieza en</legend>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(7.75rem,1fr))] gap-3">
          {starts.map((s) => {
            const I = s === 'resumen' ? IconHome : SECTION_ICONS[s], name = s === 'resumen' ? 'Resumen' : SECTION_NAMES[s], on = s === taste.start;
            return <Choice key={s} name="inicio" value={s} current={taste.start} label={name} onPick={(start) => change({ start })}><span className={cx('flex h-20 flex-col items-center justify-center gap-2 rounded-xl', RING)}><I size={22} stroke={1.6} aria-hidden className={on ? 'text-brand' : 'text-muted'} /><span className={cx('text-xs', on ? 'font-medium text-ink' : 'text-muted')}>{name}</span></span></Choice>;
          })}
        </div>
      </fieldset>
      <div className="mt-8 grid gap-x-12 gap-y-8 xl:grid-cols-2">
        <Drawn legend="El gráfico del Resumen muestra" name="grafico" value={taste.chart} options={(Object.keys(RANGES) as By[]).map((by) => [by, RANGES[by].label, <Bars key={by} by={by} />])} onPick={(chart) => change({ chart })} />
        <Drawn legend="El calendario se ve por" name="calendario" value={taste.calendar} options={[['mes', 'Mes', <Month key="m" />], ['semana', 'Semana', <Week key="s" />], ['dia', 'Día', <Day key="d" />]]} onPick={(calendar) => change({ calendar })} />
      </div>
    </section>
  );
}
function Drawn<T extends string>({ legend, name, value, options, onPick }: { legend: string; name: string; value: T; options: [T, string, ReactNode][]; onPick: (v: T) => void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 text-muted">{legend}</legend>
      <div className="grid grid-cols-3 gap-3">
        {options.map(([v, label, drawing]) => <Choice key={v} name={name} value={v} current={value} label={label} onPick={onPick}><span aria-hidden className={cx('block h-24 rounded-xl p-3 sm:p-3.5', RING)}>{drawing}</span><span className={cx('mt-2 block text-center', v === value ? 'font-medium text-ink' : 'text-muted')}>{label}</span></Choice>)}
      </div>
    </fieldset>
  );
}
function Bars({ by }: { by: By }) {
  const { data } = useQuery({ queryKey: ['orders', 'trend', by], queryFn: () => api<Trend>(`/admin/orders/trend${query({ by })}`), staleTime: 60_000 });
  const points = data?.points ?? Array.from({ length: by === 'DAY' ? 30 : 12 }, () => ({ count: 0 })), top = Math.max(1, ...points.map((p) => p.count));
  return <span className={cx('flex h-full items-end', by === 'DAY' ? 'gap-px' : by === 'WEEK' ? 'gap-[3px]' : 'gap-[5px]')}>{points.map((p, i) => <span key={i} className="min-h-[3px] flex-1 rounded-t-[2px] bg-brand transition-[height] duration-200 ease-out" style={{ height: `${(p.count / top) * 100}%` }} />)}</span>;
}
const Month = () => <span className="grid h-full grid-cols-7 gap-[3px]">{Array.from({ length: 35 }, (_, i) => <span key={i} className={cx('rounded-[3px]', [9, 16, 18, 23, 30].includes(i) ? 'bg-brand' : 'bg-ink/8')} />)}</span>;
const Lane = ({ blocks }: { blocks: [number, number][] }) => <span className="relative flex-1 rounded-[3px] bg-ink/8">{blocks.map(([top, height]) => <span key={top} className="absolute inset-x-0 rounded-[3px] bg-brand" style={{ top: `${top}%`, height: `${height}%` }} />)}</span>;
const Week = () => <span className="flex h-full gap-[3px]">{([[], [[18, 26]], [], [[52, 30]], [[10, 18], [64, 20]], [], [[34, 24]]] as [number, number][][]).map((blocks, i) => <Lane key={i} blocks={blocks} />)}</span>;
const Day = () => <span className="flex h-full gap-1.5"><span className="flex flex-col justify-between py-0.5">{[0, 1, 2, 3, 4].map((i) => <span key={i} className="h-[3px] w-2.5 rounded-full bg-ink/20" />)}</span><Lane blocks={[[14, 22], [52, 32]]} /></span>;
