'use client';
import { useEffect, useRef } from 'react';
import { EMBLEM } from './site/wordmark';

/*
 * El emblema en trama de cuadros, la misma del gráfico del Resumen. Empieza como un gráfico a todo lo ancho: las columnas
 * suben, tres de ellas se quedan y son los fustes del templo; encima llegan las vigas, la A, el arco y la estrella.
 * Después sigue viva: respira, una luz la cruza cada tanto y los cuadros crecen bajo el puntero.
 */
/** Medidas del logo (ver wordmark.tsx): por dónde van los fustes y dónde pisan. */
const BOX = { x: 20, y: 4, w: 253, h: 238 }, SHAFT = { x: 215.5, step: 24.75, w: 14.5, top: 118.5, foot: 233.5 };
/** Cuándo entra cada pieza, en segundos, y desde dónde se descubre: [segundo, cuánto tarda en recorrerla, dirección]. */
const ENTRANCE = { lintel: [1.75, 0.25, 'middle'], cap: [1.95, 0.25, 'middle'], a: [1.85, 0.6, 'up'], swoosh: [2.3, 0.55, 'right'], star: [2.85, 0.2, 'out'] } as const;
const SETTLED = 4, CYCLE = 8, FALL = 1.45;

const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const expo = (n: number) => (n <= 0 ? 0 : n >= 1 ? 1 : 1 - 2 ** (-10 * n));
/** Llega y se pasa un poco antes de quedarse. */
const pop = (n: number) => { const k = expo(n); return k + Math.sin(Math.PI * clamp(n)) * 0.28; };
/** Alturas del gráfico: suben hacia la derecha, con altibajos. Fijas, para que siempre abra igual. */
const level = (i: number) => clamp(0.52 + i * 0.035 + Math.sin(i * 2.4) * 0.17 + Math.sin(i * 5.1) * 0.1, 0.16, 1.15);

interface Cell { x: number; y: number; u: number; v: number; bar: number; shaft: boolean; near: number; ink: number; color: string; at: number }

function build(width: number, height: number) {
  const band = height < 420, size = Math.min(width * (band ? 0.42 : 0.6), height * (band ? 0.72 : 0.5)), scale = size / BOX.w, pitch = clamp(size / 50, 4.4, 10);
  const left = width / 2 - (BOX.x + BOX.w / 2) * scale, top = height * (band ? 0.52 : 0.45) - (BOX.y + BOX.h / 2) * scale;
  const cols = Math.ceil(width / pitch), rows = Math.ceil(height / pitch), ox = (width - cols * pitch) / 2;
  const sheet = Object.assign(document.createElement('canvas'), { width: cols, height: rows }), g = sheet.getContext('2d', { willReadFrequently: true })!;
  const cells: Cell[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = ox + (c + 0.5) * pitch, y = (r + 0.5) * pitch, u = (x - left) / scale, v = (y - top) / scale, bar = Math.round((u - SHAFT.x) / SHAFT.step);
    const near = clamp(1 - Math.hypot((x - width / 2) / (width * 0.62), (y - height * 0.45) / (height * 0.5)));
    cells.push({ x, y, u, v, bar: Math.abs(u - SHAFT.x - bar * SHAFT.step) <= SHAFT.w / 2 + 1.2 && v <= SHAFT.foot ? bar : NaN, shaft: false, near, ink: 0, color: '', at: 0 });
  }
  // Cada pieza se dibuja a un punto por cuadro: cuánto la cubre es el tamaño del cuadro
  for (const part of EMBLEM) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cols, rows);
    g.setTransform(scale / pitch, 0, 0, scale / pitch, (left - ox) / pitch, top / pitch);
    for (const [d, colors] of part.shapes) {
      const [x0, y0, x1, y1] = part.along, paint = g.createLinearGradient(x0, y0, x1, y1), stops = colors.split(' ');
      stops.forEach((color, i) => paint.addColorStop(stops.length > 1 ? i / (stops.length - 1) : 0, color));
      g.fillStyle = paint; g.fill(new Path2D(d));
    }
    const { data } = g.getImageData(0, 0, cols, rows), entrance = part.name === 'shafts' ? undefined : ENTRANCE[part.name];
    cells.forEach((cell, i) => {
      const alpha = data[i * 4 + 3]! / 255;
      if (alpha < 0.2 || alpha < cell.ink) return;
      cell.ink = alpha; cell.shaft = !entrance; cell.color = `rgb(${data[i * 4]},${data[i * 4 + 1]},${data[i * 4 + 2]})`;
      if (!entrance) return;
      const [start, spread, way] = entrance, [x0, y0, x1, y1] = part.along, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      const far = way === 'middle' ? Math.abs(cell.u - mx) / 56 : way === 'up' ? (SHAFT.foot - cell.v) / 170 : way === 'right' ? (cell.u - BOX.x) / 176 : Math.hypot(cell.u - mx, cell.v - my) / 34;
      cell.at = start + clamp(far) * spread;
    });
  }
  return { cells, pitch, scale, unit: size };
}

function draw(g: CanvasRenderingContext2D, { cells, pitch, unit }: ReturnType<typeof build>, width: number, height: number, t: number, pointer: { x: number; y: number; on: number }) {
  g.clearRect(0, 0, width, height);
  const reach = unit * 0.36, full = pitch * 0.8, beat = t > SETTLED ? ((t - SETTLED) % CYCLE) / 1.6 : -1, sweep = beat >= 0 && beat <= 1 ? -0.3 + beat * 1.9 : -9;
  let last = '';
  for (const c of cells) {
    let size = 0, color = '#1c5fb8', alpha = 1;
    // El fondo: una nube de cuadros que respira
    const cloud = Math.sin(c.x * 0.013 + t * 0.32) + Math.sin(c.y * 0.017 - t * 0.24 + c.x * 0.006);
    size = (0.13 + 0.2 * (0.5 + cloud * 0.25)) * c.near ** 0.8; alpha = 0.25 + 0.4 * c.near;
    // El gráfico: sube por columnas y, cuando se arma el templo, lo que sobra baja
    if (!Number.isNaN(c.bar)) {
      const rise = expo((t - 0.1 - Math.abs(c.bar + 8) * 0.035) / 0.95), fall = expo((t - FALL - Math.abs(c.bar) * 0.045) / 0.8), outside = c.u < BOX.x - 8 || c.u > BOX.x + BOX.w + 4, isShaft = Math.abs(c.bar) <= 1;
      const live = outside ? level(c.bar) * (0.34 + 0.05 * Math.sin(t * 0.5 + c.bar * 1.7)) : isShaft ? 1 : 0;
      const tall = (level(c.bar) * (1 - fall) + live * fall) * rise * (SHAFT.foot - SHAFT.top), on = clamp((tall - (SHAFT.foot - c.v)) / 5 + 0.5);
      if (on > 0 && !(isShaft && c.shaft)) { const dim = isShaft ? 1 - fall : 1 - 0.55 * fall; if (dim > 0.02) { size = Math.max(size, on * 0.98 * (isShaft ? dim : 1)); color = '#0a7fe0'; alpha = Math.max(alpha, dim * (0.55 + 0.45 * (1 - fall))); } }
      if (c.shaft && on > 0) { size = Math.max(size, on * c.ink); color = c.color; alpha = 1; }
    }
    if (c.ink && !c.shaft && t > c.at) { const k = pop((t - c.at) / 0.55); if (k * c.ink > size) { size = k * c.ink; color = c.color; alpha = 1; } }
    if (sweep > -1 && c.ink) { const lit = clamp(1 - Math.abs((c.u - BOX.x) / BOX.w + (c.v - BOX.y) / BOX.h * 0.3 - sweep) / 0.13); if (lit > 0) { size += lit * 0.2; if (lit > 0.4) color = '#e9fdff'; } }
    if (pointer.on > 0.01) { const close = clamp(1 - Math.hypot(c.x - pointer.x, c.y - pointer.y) / reach) ** 1.6 * pointer.on; if (close > 0) { if (!c.ink) { alpha = Math.min(1, alpha + close * 0.5); if (close > 0.3) color = '#12a5f0'; } size += close * (c.ink ? 0.16 : 0.5); } }
    if (size < 0.05) continue;
    const side = Math.min(size, 1.2) * full;
    if (color !== last) g.fillStyle = last = color;
    g.globalAlpha = alpha; g.fillRect(c.x - side / 2, c.y - side / 2, side, side);
  }
}

export function EntryArt({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!, g = canvas.getContext('2d')!, host = canvas.parentElement!, still = matchMedia('(prefers-reduced-motion: reduce)');
    const pointer = { x: 0, y: 0, on: 0, to: 0 };
    let scene: ReturnType<typeof build> | undefined, width = 0, height = 0, frame = 0, start = 0, drawn = 0;
    const paint = (now: number) => {
      frame = 0;
      if (!scene) return;
      start ||= now;
      const t = still.matches ? SETTLED - 0.01 : (now - start) / 1000, moving = Math.abs(pointer.to - pointer.on) > 0.01 || pointer.on > 0.01;
      // Ya armado, basta la mitad de los cuadros por segundo mientras nadie lo toca
      if (t < SETTLED || moving || now - drawn > 30 || still.matches) { drawn = now; pointer.on += (pointer.to - pointer.on) * 0.12; draw(g, scene, width, height, t, pointer); }
      if (!still.matches) frame = requestAnimationFrame(paint);
    };
    const wake = () => { frame ||= requestAnimationFrame(paint); };
    const fit = new ResizeObserver(() => {
      ({ clientWidth: width, clientHeight: height } = host);
      if (!width || !height) { scene = undefined; return; }
      const dpr = Math.min(devicePixelRatio, 2);
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      scene = build(width, height); wake();
    });
    const move = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; const box = host.getBoundingClientRect(); pointer.x = e.clientX - box.left; pointer.y = e.clientY - box.top; pointer.to = 1; }, out = () => { pointer.to = 0; };
    fit.observe(host); host.addEventListener('pointermove', move); host.addEventListener('pointerleave', out); still.addEventListener('change', wake);
    return () => { cancelAnimationFrame(frame); scene = undefined; fit.disconnect(); host.removeEventListener('pointermove', move); host.removeEventListener('pointerleave', out); still.removeEventListener('change', wake); };
  }, []);
  return <canvas ref={ref} aria-hidden className={className} />;
}
