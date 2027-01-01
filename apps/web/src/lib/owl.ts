/** Los movimientos del búho del asistente. Nada aquí es una animación grabada: cada gesto es una meta a la que el cuerpo llega con resortes, y por eso puede pasar de uno a otro en cualquier momento sin saltos. */
export type Mood = 'works' | 'listens' | 'glad';
export type Near = { /** Con el cursor encima: saluda. */ over: boolean; down: boolean };

const PARTS = ['shadow', 'body', 'tuftL', 'tuftR', 'face', 'eyeL', 'eyeR', 'openL', 'openR', 'pupilL', 'pupilR', 'arcL', 'arcR', 'beak', 'glow', 'wingL', 'wingR', 'laptop', 'plus', 'lens', 'bit0', 'bit1', 'bit2'] as const;
export type Part = (typeof PARTS)[number];

const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };

/** Un número que persigue su meta. `k`: qué tan rápido. `soft` por debajo de 1 se pasa un poco y vuelve. */
class Spring {
  v = 0; goal: number;
  constructor(public x: number, private k: number, private soft = 1) { this.goal = x; }
  step(dt: number) { const w = this.k; this.v += (w * w * (this.goal - this.x) - 2 * this.soft * w * this.v) * dt; this.x += this.v * dt; }
  rest() { this.x = this.goal; this.v = 0; }
}

/** Dónde está lo que mira: el cursor, o el campo donde la persona está escribiendo. Es uno solo para todos los búhos. */
const seen = { x: 0, y: 0, moved: -1e9, typed: -1e9, field: null as Element | null };
let watchers = 0;
const onMove = (e: PointerEvent) => { seen.x = e.clientX; seen.y = e.clientY; seen.moved = performance.now(); };
const onType = (e: Event) => { seen.field = e.target as Element; seen.typed = performance.now(); };
function watch() {
  if (!watchers++) { addEventListener('pointermove', onMove, { passive: true }); addEventListener('pointerdown', onMove, { passive: true }); addEventListener('input', onType, { passive: true }); }
  return () => { if (!--watchers) { removeEventListener('pointermove', onMove); removeEventListener('pointerdown', onMove); removeEventListener('input', onType); } };
}

const EYES = { L: 45, R: 75, y: 50 }, CALM = 1_500, CLOSE = 260;

/** Le da vida a un dibujo. Devuelve cómo cambiarle el ánimo y cómo dormirlo. */
export function wake(svg: SVGSVGElement, first: Mood) {
  const at = Object.fromEntries(PARTS.map((name) => [name, svg.querySelector<SVGGElement>(`[data-part=${name}]`)!])) as Record<Part, SVGGElement>;
  const s = {
    x: new Spring(0, 13, 0.85), y: new Spring(0.5, 13, 0.85), type: new Spring(1, 7), lens: new Spring(0, 8, 0.8), lensX: new Spring(20, 5), lensY: new Spring(0, 5), wave: new Spring(0, 11, 0.75), glad: new Spring(0, 14),
    laptop: new Spring(first === 'works' ? 1 : 0, 9, 0.75), alert: new Spring(0, 12, 0.5), press: new Spring(0, 24, 0.6), hop: new Spring(0, 12),
  };
  let mood = first, near: Near = { over: false, down: false }, frame = 0, last = 0, hello = -1e9, blinkAt = 2_000, box = svg.getBoundingClientRect(), measured = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const move = (part: Part, how: string, alpha?: number) => { at[part].setAttribute('transform', how); if (alpha !== undefined) at[part].setAttribute('opacity', alpha.toFixed(2)); };

  function aim(now: number) {
    if (now - measured > 250) { box = svg.getBoundingClientRect(); measured = now; }
    const cx = box.left + box.width / 2, cy = box.top + box.height * 0.43;
    let x = seen.x, y = seen.y, fresh = now - seen.moved < CALM;
    if (now - seen.typed < CALM && seen.field?.isConnected) { const f = seen.field.getBoundingClientRect(); x = f.left + Math.min(f.width, 160); y = f.top + f.height / 2; fresh = true; }
    const dx = x - cx, dy = y - cy, far = Math.hypot(dx, dy), pull = far / (far + 90) / (far || 1);
    return { x: dx * pull, y: dy * pull, far, fresh, close: far < CLOSE && seen.moved > 0 };
  }

  function draw(now: number, dt: number) {
    const t = now / 1000, eye = aim(now), works = mood === 'works', looks = near.over || eye.fresh || (eye.close && !works);
    // Trabaja un rato, saca la lupa, busca, y vuelve a escribir
    const round = t % 13, hunting = works && !looks && round > 8 && round < 12.2, sweep = (round - 8) / 4.2;
    const busy = works && !near.over && !(looks && eye.close);
    s.laptop.goal = works ? 1 : 0;
    s.type.goal = busy && !hunting ? (looks ? 0.5 : 1) : 0;
    s.lens.goal = hunting ? 1 : 0;
    s.lensX.goal = hunting ? 60 + 24 * Math.cos(sweep * Math.PI * 3) : 92; s.lensY.goal = hunting ? 51 + 5 * Math.sin(sweep * Math.PI * 4) : 84;
    if (looks) { s.x.goal = eye.x; s.y.goal = eye.y; }
    else if (hunting) { s.x.goal = (s.lensX.x - 60) / 30; s.y.goal = (s.lensY.x - 51) / 14; }
    else if (works) { const line = (t * 0.75) % 1; s.x.goal = line < 0.82 ? mix(-0.42, 0.42, line / 0.82) : mix(0.42, -0.42, (line - 0.82) / 0.18); s.y.goal = 0.78; }
    else { s.x.goal = 0.16 * Math.sin(t * 0.6); s.y.goal = 0.1 + 0.08 * Math.sin(t * 0.43); }
    s.glad.goal = mood === 'glad' ? 1 : 0;
    s.wave.goal = near.over && now - hello < 1_500 ? 1 : 0;
    s.alert.goal = near.over || mood === 'glad' ? 1 : looks && eye.close ? 0.5 : 0;
    s.press.goal = near.down ? 1 : 0;
    s.hop.goal = mood === 'glad' ? 1 : 0;
    // En pasos cortos: un cuadro que se demoró no dispara los resortes
    for (let left = Math.min(dt, 0.05); left > 0; left -= 0.008) for (const one of Object.values(s)) one.step(Math.min(left, 0.008));
    paint(now);
  }

  function paint(now: number) {
    const t = now / 1000, x = s.x.x, y = s.y.x, type = s.type.x, lens = clamp(s.lens.x), glad = clamp(s.glad.x), lap = s.laptop.x, wave = clamp(s.wave.x);
    // Escribe por tandas, como cualquiera: unas letras, una pausa
    const burst = smooth(0.5 + 1.6 * Math.sin(t * 1.9) + 0.9 * Math.sin(t * 3.1)) * type, tap = (phase: number) => Math.max(0, Math.sin(t * 17 + phase)) * burst;
    const breath = Math.sin(t * 1.9), jump = Math.abs(Math.sin(t * 6.5)) * 9 * clamp(s.hop.x), squash = 1 + breath * 0.008 - s.press.x * 0.07 + (jump / 9) * 0.03;
    const up = -jump - s.alert.x * 2.5 + (tap(0) + tap(3)) * 0.5;
    move('shadow', `translate(60 113) scale(${(1 - jump / 26).toFixed(3)} 1)`);
    move('body', `translate(${(60 + x * 1.6).toFixed(2)} ${(109 + up).toFixed(2)}) rotate(${(x * 3.2).toFixed(2)}) scale(${(2 - squash).toFixed(4)} ${squash.toFixed(4)}) translate(-60 -109)`);
    const perk = s.alert.x * 9 - clamp(y) * 5 - burst * 2;
    move('tuftL', `rotate(${(-x * 3 + perk).toFixed(2)} 38 34)`); move('tuftR', `rotate(${(-x * 3 - perk).toFixed(2)} 82 34)`);
    move('face', `translate(${(x * 8).toFixed(2)} ${(y * 5).toFixed(2)})`);
    move('beak', `translate(${(x * 2.5).toFixed(2)} ${(y * 1.5).toFixed(2)})`);
    if (now > blinkAt + 150) blinkAt = now + (Math.random() < 0.2 ? 120 : 2_200 + Math.random() * 3_200);
    const shut = now > blinkAt ? 1 - Math.sin(((now - blinkAt) / 150) * Math.PI) * 0.94 : 1;
    for (const side of ['L', 'R'] as const) {
      const sign = side === 'L' ? -1 : 1, away = clamp(-x * sign), cx = EYES[side];
      // Detrás de la lupa el ojo se ve más grande
      const big = lens * smooth(1 - Math.hypot(cx + x * 8 - s.lensX.x, EYES.y + y * 5 - s.lensY.x) / 21);
      const wide = (1 - away * 0.2) * (1 + big * 0.34), tall = (1 + s.alert.x * 0.06 - clamp(y - 0.5) * 0.3 * type) * (1 + big * 0.34) * shut;
      move(`eye${side}`, `translate(${cx} ${EYES.y}) rotate(${(x * 11).toFixed(2)})`);
      move(`open${side}`, `scale(${wide.toFixed(3)} ${(tall * (1 - glad * 0.9)).toFixed(3)})`, 1 - smooth(glad * 2 - 0.8));
      move(`pupil${side}`, `translate(${(x * 3.6).toFixed(2)} ${(y * 3.8).toFixed(2)})`);
      move(`arc${side}`, `scale(${mix(0.7, 1, glad).toFixed(3)})`, smooth(glad * 2 - 0.8));
    }
    move('glow', '', clamp(lap) * (0.5 + 0.3 * burst + 0.06 * Math.sin(t * 9)) * (1 - lens * 0.4));
    // El ala derecha es de las dos cosas: teclea, y también sostiene la lupa o saluda
    move('wingL', `translate(${mix(19, 24, lap).toFixed(2)} ${(mix(80, 97, lap) - tap(0) * 5 - glad * 14).toFixed(2)}) rotate(${(mix(8, -28, lap) + glad * 75 + tap(0) * 8).toFixed(2)})`);
    const hold = clamp(lens), wx = mix(mix(101, 96, lap), s.lensX.x + 21, hold), wy = mix(mix(80, 97, lap) - tap(3) * 5 - glad * 14, s.lensY.x + 25, hold);
    move('wingR', `translate(${mix(wx, 107, wave).toFixed(2)} ${mix(wy, 62, wave).toFixed(2)}) rotate(${mix(mix(mix(-8, 28, lap) - glad * 75 - tap(3) * 8, -32, hold), -142 + 20 * Math.sin(t * 15), wave).toFixed(2)})`);
    move('lens', `translate(${s.lensX.x.toFixed(2)} ${s.lensY.x.toFixed(2)}) scale(${mix(0.4, 1, lens).toFixed(3)})`, smooth(lens * 1.6));
    move('laptop', `translate(0 ${((1 - lap) * 34 + s.press.x * 1.5).toFixed(2)})`, clamp(lap * 1.4 - 0.3));
    move('plus', '', 0.8 + 0.2 * burst);
    for (let i = 0; i < 3; i++) { const life = (t * 0.42 + i / 3) % 1; move(`bit${i}` as Part, `translate(${(9 + 3.5 * Math.sin(life * 5 + i * 2)).toFixed(2)} ${mix(74, 30, life).toFixed(2)}) scale(${(0.5 + 0.5 * Math.sin(life * Math.PI)).toFixed(3)})`, Math.sin(life * Math.PI) * clamp(type) * clamp(lap)); }
  }

  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    // Atendiendo a alguien va a 60 cuadros, también en una pantalla que dibuja 144; trabajando solo, a 30: está siempre a la vista y no debe gastar batería
    if (now - last < (mood === 'works' && !near.over && now - Math.max(seen.moved, seen.typed) > CALM + 600 ? 31 : 15)) return;
    draw(now, last ? (now - last) / 1000 : 0.016); last = now;
  };
  /** Con movimiento reducido se queda quieto en la pose que corresponde. */
  const pose = () => {
    s.laptop.goal = mood === 'works' ? 1 : 0; s.glad.goal = mood === 'glad' ? 1 : 0; s.x.goal = 0; s.y.goal = mood === 'works' ? 0.5 : 0; s.type.goal = 0;
    for (const one of Object.values(s)) one.rest();
    blinkAt = Infinity; paint(0);
  };
  const start = () => { cancelAnimationFrame(frame); last = 0; if (still.matches) pose(); else { blinkAt = performance.now() + 1_200; frame = requestAnimationFrame(loop); } };
  const unwatch = watch(); still.addEventListener('change', start); start();
  return {
    feel(next: Mood) { mood = next; if (still.matches) pose(); },
    near(next: Near) { if (next.over && !near.over) hello = performance.now(); near = next; },
    sleep() { cancelAnimationFrame(frame); still.removeEventListener('change', start); unwatch(); },
  };
}
