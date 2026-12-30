'use client';
import type { Trend } from '@athenea/contracts';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { count, plural } from '@/lib/format';
import { best, columnName, columnTick, scale, type By } from '@/lib/trend';

const HEIGHT = 270, HEIGHT_PHONE = 200, TOP = 22, BOTTOM = 26, LEFT = 34, CELL = 10;
const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Columnas sobre una trama de cuadros. La trama es solo textura: la altura de cada columna es el dato exacto. */
export function TrendChart({ points, by }: { points: Trend['points']; by: By }) {
  const box = useRef<HTMLDivElement>(null), id = useId();
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number>();
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => setActive(undefined), [by]);

  const n = points.length, top = best(points), { max, ticks } = scale(top?.count ?? 0);
  const across = Math.max(1, Math.round((width - LEFT) / n / CELL)), cell = Math.max(1, (width - LEFT) / (n * across));
  const room = width < 480 ? HEIGHT_PHONE : HEIGHT, height = Math.floor(room / cell) * cell, slot = across * cell;
  // Las columnas anchas dejan un cuadro libre para no pegarse, y nunca pasan de tres
  const thick = Math.min(3, across > 2 ? across - 1 : across), shift = Math.floor((across - thick) / 2) * cell;
  const x = (i: number) => LEFT + i * slot, tall = (value: number) => (value / max) * height;
  const every = Math.max(1, Math.ceil((by === 'MONTH' ? 34 : 56) / slot));
  const shown = active === undefined ? undefined : points[active];

  const find = (e: PointerEvent) => { const i = Math.floor((e.clientX - box.current!.getBoundingClientRect().left - LEFT) / slot); setActive(i >= 0 && i < n ? i : undefined); };
  const move = (e: KeyboardEvent) => {
    const to = { ArrowLeft: (active ?? n - 1) - 1, ArrowRight: (active ?? n - 2) + 1, Home: 0, End: n - 1 }[e.key];
    if (e.key === 'Escape') setActive(undefined);
    if (to === undefined) return;
    e.preventDefault(); setActive(Math.min(n - 1, Math.max(0, to)));
  };
  const name = (p: Trend['points'][number]) => `${upper(columnName(by, p.from))}${p === points.at(-1) ? ', hasta ahora' : ''}`;
  const reading = shown ?? points.at(-1)!;

  return (
    <div ref={box} className="relative touch-pan-y rounded-lg select-none" style={{ height: room + TOP + BOTTOM }} tabIndex={0} role="slider"
      aria-label="Consultas en el tiempo. Usa las flechas para recorrerlas" aria-valuemin={1} aria-valuemax={n} aria-valuenow={(active ?? n - 1) + 1} aria-valuetext={`${name(reading)}: ${plural(reading.count, 'consulta', 'consultas')}`}
      onPointerMove={find} onPointerDown={find} onPointerLeave={() => setActive(undefined)} onKeyDown={move} onBlur={() => setActive(undefined)}>
      {width ? (
        <svg width={width} height={TOP + height + BOTTOM} aria-hidden className="block overflow-visible">
          <defs>
            {([['base', 'fill-ink/6'], ['bar', 'fill-brand'], ['on', 'fill-ink']] as const).map(([key, fill]) => (
              <pattern key={key} id={`${id}${key}`} x={LEFT} y={TOP} width={cell} height={cell} patternUnits="userSpaceOnUse"><rect x={1} y={1} width={cell - 2} height={cell - 2} rx={1.5} className={fill} /></pattern>
            ))}
          </defs>
          <rect x={LEFT} y={TOP} width={n * slot} height={height} fill={`url(#${id}base)`} />
          {ticks.map((t) => <text key={t} x={LEFT - 10} y={TOP + height - tall(t)} dy={t === max ? '0.7em' : t ? '0.35em' : '0'} textAnchor="end" className="tnum fill-muted text-xs">{count(t)}</text>)}
          {points.map((p, i) => <rect key={p.from} x={x(i) + shift} y={TOP + height - tall(p.count)} width={thick * cell} height={tall(p.count)} fill={`url(#${id}${i === active ? 'on' : 'bar'})`} />)}
          {/* Los nombres se cuentan desde la última columna: la de ahora siempre se lee */}
          {points.map((p, i) => ((n - 1 - i) % every === 0 ? <text key={p.from} x={Math.min(x(i) + shift + (thick * cell) / 2, width - 16)} y={TOP + height + 18} textAnchor="middle" className={`text-xs ${i === active ? 'fill-ink' : 'fill-muted'}`}>{columnTick(by, p.from)}</text> : null))}
          {top && !shown ? <text x={x(points.indexOf(top)) + shift + (thick * cell) / 2} y={TOP + height - tall(top.count) - 6} textAnchor="middle" className="tnum fill-ink stroke-sheet stroke-[5px] text-xs font-medium [paint-order:stroke] [stroke-linejoin:round]">{count(top.count)}</text> : null}
        </svg>
      ) : null}
      {shown && active !== undefined ? (
        <div aria-hidden className="pointer-events-none absolute top-0 z-1 w-max max-w-56 rounded-lg border border-line bg-sheet px-3 py-2 shadow-float" style={active < n / 2 ? { left: x(active) + slot + 8 } : { right: width - x(active) + 8 }}>
          <p className="tnum font-medium text-ink">{plural(shown.count, 'consulta', 'consultas')}</p><p className="text-xs text-muted">{name(shown)}</p>
        </div>
      ) : null}
    </div>
  );
}
