/*
 * Las figuras del sitio, talladas en facetas como la estrella del logo: la luz entra
 * por arriba a la izquierda y cada cara toma su tono según hacia dónde mira.
 * Se dibujan una vez, con `npm run figures`, y la página solo entrega los archivos.
 */
type Point = [number, number];
/** `line`: solo el contorno, para lo que todavía no está. */
interface Face { d: string; fill: string; line?: boolean }
/** Una parte que se mueve sola. `to`: a dónde va al acercarse, [x, y, giro, tamaño]. `lit`: cómo se ve encendida; sin `faces`, solo existe encendida. `step`: su turno. */
interface Part { faces?: Face[]; lit?: Face[]; mark?: string; to?: [number, number, number?, number?]; step?: number }
type Drawing = Face[] | Record<string, Part>;

const TONES = ['#6df1ff', '#1fe0f8', '#0bd4f9', '#14a5ef', '#0a8fea', '#037fe1', '#0073e5', '#0766bd', '#0a4f9e'];
const LIGHT = (-125 * Math.PI) / 180;
const tone = (angle: number) => TONES[Math.round(((1 - Math.cos(angle - LIGHT)) / 2) * (TONES.length - 1))]!;
const n = (value: number) => Number(value.toFixed(1));
const face = (points: Point[], fill: string): Face => ({ d: `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}z`, fill });
/** Las mismas caras con más luz. */
const glow = (faces: Face[], by = 3) => faces.map((f) => ({ ...f, fill: TONES[Math.max(0, TONES.indexOf(f.fill) - by)] ?? f.fill }));
const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** Borde biselado entre dos contornos con los mismos vértices, en el sentido del reloj. */
const bevel = (outer: Point[], inner: Point[]): Face[] => outer.map((a, i) => {
  const next = (i + 1) % outer.length, b = outer[next]!;
  return face([a, b, inner[next]!, inner[i]!], tone(Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2));
});
/** El mismo contorno, metido hacia adentro. */
const inset = (points: Point[], by: number): Point[] => {
  const sides = points.map((a, i) => { const b = points[(i + 1) % points.length]!, long = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / long, dy = (b[1] - a[1]) / long; return { x: a[0] - dy * by, y: a[1] + dx * by, dx, dy }; });
  return sides.map((b, i) => { const a = sides.at(i - 1)!, cross = a.dx * b.dy - a.dy * b.dx, k = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / cross; return [a.x + a.dx * k, a.y + a.dy * k]; });
};
/** Una plancha biselada con cualquier contorno. */
const slab = (points: Point[], by: number, top = '#14b4f4') => [...bevel(points, inset(points, by)), face(inset(points, by), top)];
const ring = (x: number, y: number, r: number, sides: number, turn = 0): Point[] => Array.from({ length: sides }, (_, i) => { const a = turn + (i * 2 * Math.PI) / sides; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
const gem = (x: number, y: number, r: number, sides: number, cut = 0.62, top = '#14b4f4'): Face[] => { const turn = Math.PI / sides; const inner = ring(x, y, r * cut, sides, turn); return [...bevel(ring(x, y, r, sides, turn), inner), face(inner, top)]; };
const box = (x0: number, y0: number, x1: number, y1: number): Point[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const cross = (x: number, y: number, long: number, half: number): Point[] => [[x - half, y - long], [x + half, y - long], [x + half, y - half], [x + long, y - half], [x + long, y + half], [x + half, y + half], [x + half, y + long], [x - half, y + long], [x - half, y + half], [x - long, y + half], [x - long, y - half], [x - half, y - half]];
const plus = (x: number, y: number, long: number, half: number, cut: number) => [...bevel(cross(x, y, long, half), cross(x, y, long - cut, half - cut)), face(cross(x, y, long - cut, half - cut), '#14b4f4')];
const star = (x: number, y: number, r: number): Face[] => {
  const tips = ring(x, y, r, 4, -Math.PI / 2), waist = ring(x, y, r * 0.31, 4, -Math.PI / 4), fills = ['#1fe0f8', '#10d8f8', '#0073e5', '#0a8fea', '#0766bd', '#037fe1', '#0bd4f9', '#14a5ef'];
  return tips.flatMap((tip, i) => [face([[x, y], tip, waist[i]!], fills[i * 2]!), face([[x, y], waist[i]!, tips[(i + 1) % 4]!], fills[i * 2 + 1]!)]);
};

/** Una barra entre dos puntos, partida en dos caras. */
const link = (a: Point, b: Point, w: number) => { const angle = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2, dx = Math.cos(angle) * w, dy = Math.sin(angle) * w; return [face([a, b, [b[0] + dx, b[1] + dy], [a[0] + dx, a[1] + dy]], '#0766bd'), face([a, b, [b[0] - dx, b[1] - dy], [a[0] - dx, a[1] - dy]], '#0a8fea')]; };

/** La señal sale: se enciende onda por onda, de adentro hacia afuera. */
const signal = (): Drawing => {
  const [x, y] = [100, 158], from = (-137 * Math.PI) / 180, step = ((94 / 6) * Math.PI) / 180;
  const at = (r: number, i: number): Point => [x + Math.cos(from + i * step) * r, y + Math.sin(from + i * step) * r];
  const wave = (r: number) => Array.from({ length: 6 }, (_, i) => face([at(r, i), at(r, i + 1), at(r + 21, i + 1), at(r + 21, i)], TONES[Math.min(8, i + (r === 80 ? 2 : 1))]!));
  const dot = gem(x, y, 21, 8);
  return { ...Object.fromEntries([44, 80, 116].map((r, i): [string, Part] => [`wave-${i + 1}`, { faces: wave(r), lit: glow(wave(r)), to: [0, -4 - i * 6], step: i + 1 }])), dot: { faces: dot, lit: glow(dot), to: [0, 3, 0, 1.12] } };
};
/** Los combos: detrás de una pantalla había otras dos. */
const screen = (): Drawing => {
  const play: Point[] = [[80, 58], [134, 92], [80, 126]], inner: Point[] = [[89, 74], [117, 92], [89, 110]], frame = bevel(box(14, 26, 186, 158), box(27, 39, 173, 145)), glass = face(box(27, 39, 173, 145), '#06204a');
  return {
    'back-2': { faces: [...frame, glass], to: [34, -17, 5], step: 1 }, 'back-1': { faces: [...frame, glass], to: [20, -8, 2.5] },
    screen: { faces: [face([[78, 152], [122, 152], [134, 178], [66, 178]], '#0766bd'), face([[78, 152], [100, 152], [100, 178], [66, 178]], '#0a8fea'), ...frame, glass], to: [2, 2] },
    play: { faces: [...bevel(play, inner), face(inner, '#aef8ff')], lit: [...glow(bevel(play, inner)), face(inner, '#e6fdff')], to: [4, 2, 0, 1.28], step: 1 },
  };
};
/** Las monedas se abren, y detrás había otra. */
const coin = (): Drawing => ({
  third: { faces: gem(100, 98, 44, 12, 0.74, '#0766bd'), to: [44, -84, 24], step: 1 }, back: { faces: gem(128, 74, 58, 14, 0.76, '#0766bd'), to: [4, -10, 14] },
  front: { faces: gem(82, 116, 72, 16, 0.78, '#0a8fea'), lit: glow(gem(82, 116, 72, 16, 0.78, '#0a8fea'), 1), mark: 'M100 96C97 86 90 81 81 81C70 81 62 87 62 96C62 118 102 106 102 132C102 142 94 149 81 149C70 149 62 143 59 134M81 70V160', to: [-3, 8, -8] },
});
/** Los cuatro botones, uno tras otro. */
const pad = (): Drawing => ({
  cross: { faces: plus(70, 122, 58, 21, 9), to: [-3, 3, -5] },
  ...Object.fromEntries(([[146, 34, 0, -9], [176, 66, 9, 0], [146, 98, 0, 9], [116, 66, -9, 0]] as const).map(([x, y, dx, dy], i): [string, Part] => { const b = gem(x, y, 17, 8, 0.6); return [`button-${i + 1}`, { faces: b, lit: glow(b, 4), to: [dx, dy, 0, 1.12], step: i }]; })),
});
/** El avión arranca y deja su rastro. */
const plane = (): Drawing => {
  const nose: Point = [190, 22], wing: Point = [10, 88], fold: Point = [76, 116], keel: Point = [88, 176], notch: Point = [108, 132], tail: Point = [152, 160];
  return {
    ...Object.fromEntries(([[50, 134, 11], [28, 150, 8], [10, 163, 5.5]] as const).map(([x, y, r], i): [string, Part] => [`trail-${i + 1}`, { lit: gem(x, y, r, 8, 0.6), to: [4, -4], step: i + 1 }])),
    plane: { faces: [face([nose, wing, mid(wing, fold)], '#1fe0f8'), face([nose, mid(wing, fold), fold], '#14a5ef'), face([nose, fold, keel], '#0a4f9e'), face([nose, keel, notch], '#0766bd'), face([nose, notch, mid(notch, tail)], '#0a8fea'), face([nose, mid(notch, tail), tail], '#0073e5')], to: [9, -7, -3] },
  };
};
/** La caja se abre y trae algo adentro. */
const parcel = (): Drawing => {
  const top: Point = [100, 18], left: Point = [22, 58], right: Point = [178, 58], front: Point = [100, 98], base: Point = [100, 186], bl: Point = [22, 146], br: Point = [178, 146];
  const t = (a: Point, b: Point, k: number): Point => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], down = ([x, y]: Point): Point => [x, y + 13];
  return {
    inside: { faces: [face([top, right, front, left], '#06204a'), face([top, left, [22, 66], [100, 28]], '#0a4f9e')], to: [7, 3] },
    ...Object.fromEntries(([[81, 66, 15], [50, 53, 11], [42, 36, 7]] as const).map(([x, y, r], i): [string, Part] => [`gem-${i + 1}`, { lit: gem(x, y, r, 8, 0.6), to: [-3, -14 - i * 4], step: i + 1 }])),
    box: { faces: [face([left, front, base], '#0a8fea'), face([left, base, bl], '#037fe1'), face([front, right, br], '#0766bd'), face([front, br, base], '#0a4f9e')], to: [7, 3] },
    lid: { faces: [face([left, front, down(front), down(left)], '#0a8fea'), face([front, right, down(right), down(front)], '#0766bd'), face([top, right, left], '#1fe0f8'), face([right, front, left], '#0bd4f9'),
      face([t(top, right, 0.4), t(top, right, 0.62), t(left, front, 0.62), t(left, front, 0.4)], '#d5fbff'), face([t(left, front, 0.4), t(left, front, 0.62), [left[0] + 78 * 0.62, 90 + 24], [left[0] + 78 * 0.4, 74 + 32]], '#8feeff')], to: [38, -34, 14] },
  };
};
const network = (): Face[] => {
  return [...link([100, 52], [40, 146], 5), ...link([100, 52], [160, 146], 5), ...link([40, 146], [160, 146], 5), ...gem(100, 52, 38, 10), ...gem(40, 146, 27, 8), ...gem(160, 146, 27, 8)];
};

const bubble = (): Face[] => [...slab([[42, 20], [158, 20], [186, 48], [186, 114], [158, 142], [98, 142], [52, 184], [52, 142], [42, 142], [14, 114], [14, 48]], 13), ...[60, 100, 140].flatMap((x) => gem(x, 81, 13, 8, 0.6, '#e6fdff'))];
const horn = (): Face[] => [
  face([[60, 128], [92, 128], [106, 178], [76, 178]], '#0766bd'), face([[60, 128], [76, 128], [90, 178], [76, 178]], '#0a8fea'),
  face([[56, 66], [150, 20], [150, 90], [56, 98]], '#1fe0f8'), face([[56, 98], [150, 90], [150, 168], [56, 132]], '#037fe1'), face([[56, 66], [150, 20], [104, 72]], '#6df1ff'), face([[56, 132], [104, 122], [150, 168]], '#0a4f9e'),
  ...slab([[18, 70], [56, 62], [56, 136], [18, 128]], 9, '#0a8fea'), ...bevel([[150, 14], [170, 34], [170, 154], [150, 174]], [[155, 40], [162, 50], [162, 138], [155, 148]]), face([[155, 40], [162, 50], [162, 138], [155, 148]], '#06204a'),
];
const board = (): Face[] => {
  const sheet = box(46, 48, 154, 172), row = (y: number, end: number) => face(box(82, y, end, y + 9), '#8fc6ee');
  return [...slab(box(26, 28, 174, 192), 11, '#0766bd'), face(sheet, '#eefaff'), face([[154, 48], [154, 172], [46, 172]], '#d9f1fc'), ...[70, 102, 134].flatMap((y) => gem(65, y + 5, 10, 8, 0.6)), row(70, 140), row(102, 128), row(134, 140), ...slab([[72, 14], [128, 14], [138, 44], [62, 44]], 8)];
};
/** El diamante se separa por la mitad y brilla. */
const diamond = (): Drawing => {
  const tl: Point = [54, 34], tm: Point = [100, 34], tr: Point = [146, 34], l: Point = [10, 84], a: Point = [64, 84], b: Point = [136, 84], r: Point = [190, 84], tip: Point = [100, 180];
  const crown = [face([tl, a, l], '#6df1ff'), face([tl, tm, a], '#1fe0f8'), face([tm, b, a], '#b9f6ff'), face([tm, tr, b], '#14a5ef'), face([tr, r, b], '#0a8fea')];
  return {
    ...Object.fromEntries(([[30, 18, 17], [6, 48, 10], [84, 2, 12]] as const).map(([x, y, size], i): [string, Part] => [`spark-${i + 1}`, { lit: star(x, y, size), to: [-4, -6], step: i + 1 }])),
    crown: { faces: crown, lit: glow(crown, 2), to: [0, -12] }, stone: { faces: [face([l, a, tip], '#14b4f4'), face([a, b, tip], '#0a8fea'), face([b, r, tip], '#0766bd')], to: [0, 3] },
  };
};
const cap = (): Face[] => {
  const back: Point = [100, 26], right: Point = [192, 70], front: Point = [100, 114], left: Point = [8, 70], top: Point = [100, 66];
  return [
    face([[46, 92], [100, 118], [100, 166], [46, 138]], '#0766bd'), face([[100, 118], [154, 92], [154, 138], [100, 166]], '#0a4f9e'), face([[46, 92], [73, 105], [73, 152], [46, 138]], '#037fe1'),
    face([left, back, top], '#6df1ff'), face([back, right, top], '#1fe0f8'), face([right, front, top], '#0a8fea'), face([front, left, top], '#14b4f4'), face([left, front, [100, 124], [8, 80]], '#0a8fea'), face([front, right, [192, 80], [100, 124]], '#0766bd'),
    face([[172, 82], [179, 79], [179, 132], [172, 132]], '#1fe0f8'), ...gem(175.5, 146, 15, 8),
  ];
};
/** Lo que viene: la llama del gas y el rayo de la energía ya encendidos y, alrededor, tres piedras apenas trazadas.
 * Al acercarse, esas tres se encienden una por una. */
const coming = (): Drawing => {
  const lit = (x: number, y: number, r: number) => gem(x, y, r, 10, 0.74, '#06204a');
  const drawn = (x: number, y: number, r: number): Face[] => { const out = ring(x, y, r, 8, Math.PI / 8), inner = ring(x, y, r * 0.6, 8, Math.PI / 8); return out.map((a, i) => ({ ...face([a, out[(i + 1) % 8]!, inner[(i + 1) % 8]!, inner[i]!], '#0a8fea'), line: true })); };
  const at = (x: number, y: number, k: number, points: Point[]) => points.map(([px, py]): Point => [x + px * k, y + py * k]);
  const around: [number, number, number][] = [[20, 76, 11], [47, 37, 17], [98, 25, 23]], [fx, fy] = [82, 122], [bx, by] = [160, 84];
  const flame = at(fx, fy, 1.12, [[3, -36], [15, -18], [23, -3], [23, 12], [14, 27], [0, 32], [-14, 27], [-23, 12], [-22, -4], [-14, -17], [-8, -5], [1, -15]]), bolt = at(bx, by, 0.8, [[7, -30], [-19, 6], [-2, 5], [-8, 30], [19, -7], [2, -6]]);
  return {
    ...Object.fromEntries(around.map(([x, y, r], i): [string, Part] => [`gem-${i + 1}`, { faces: drawn(x, y, r), lit: gem(x, y, r, 8, 0.6), to: [-5, -5, 0, 1.12], step: i }])),
    bolt: { faces: [...lit(bx, by, 39), face([bolt[0]!, bolt[1]!, bolt[2]!, bolt[5]!], '#6df1ff'), face([bolt[2]!, bolt[3]!, bolt[4]!, bolt[5]!], '#14b4f4')], to: [5, -7, 6] },
    flame: { faces: [...lit(fx, fy, 61), face(flame, '#14b4f4'), face([...flame.slice(0, 6), at(fx, fy, 1.12, [[1, -15]])[0]!], '#0a8fea'), face(at(fx, fy, 1.12, [[2, -5], [11, 9], [9, 21], [0, 26], [-10, 21], [-11, 9]]), '#d5fbff')] },
  };
};
const shirt = (): Face[] => [
  face([[62, 26], [20, 50], [6, 92], [42, 104]], '#1fe0f8'), face([[62, 26], [42, 104], [46, 72]], '#14a5ef'), face([[138, 26], [180, 50], [194, 92], [158, 104]], '#0766bd'), face([[138, 26], [158, 104], [154, 72]], '#0a4f9e'),
  face([[62, 26], [46, 72], [46, 180], [100, 180], [100, 62]], '#0bd4f9'), face([[138, 26], [154, 72], [154, 180], [100, 180], [100, 62]], '#0a8fea'), face([[46, 124], [100, 180], [46, 180]], '#14a5ef'), face([[154, 124], [154, 180], [100, 180]], '#0073e5'),
  face([[62, 26], [82, 20], [100, 44], [100, 62]], '#b9f6ff'), face([[138, 26], [118, 20], [100, 44], [100, 62]], '#1fe0f8'), face([[82, 20], [118, 20], [100, 44]], '#06204a'),
];
const drop = (): Face[] => {
  const tip: Point = [100, 10], edge: Point[] = [tip, [136, 66], [158, 112], [150, 154], [122, 182], [100, 188], [78, 182], [50, 154], [42, 112], [64, 66]], core: Point[] = [[100, 58], [118, 88], [128, 114], [123, 138], [110, 153], [100, 156], [90, 153], [77, 138], [72, 114], [82, 88]];
  return [...bevel(edge, core), face(core, '#14b4f4'), face([core[0]!, core[9]!, core[8]!, core[7]!, [100, 118]], '#6df1ff')];
};
const heart = (): Face[] => {
  const edge: Point[] = [[100, 58], [120, 32], [148, 24], [176, 38], [188, 68], [180, 102], [148, 142], [100, 184], [52, 142], [20, 102], [12, 68], [24, 38], [52, 24], [80, 32]], core: Point[] = [[100, 88], [124, 62], [144, 55], [158, 62], [162, 78], [157, 96], [134, 124], [100, 154], [66, 124], [43, 96], [38, 78], [42, 62], [56, 55], [76, 62]];
  return [...bevel(edge, core), face(core, '#14b4f4'), face([core[0]!, core[13]!, core[12]!, core[11]!, core[10]!, core[9]!, core[8]!], '#1fe0f8')];
};
const phone = (): Drawing => {
  const edge: Point[] = [[64, 8], [136, 8], [150, 22], [150, 178], [136, 192], [64, 192], [50, 178], [50, 22]];
  return { phone: { faces: [...slab(edge, 10, '#06204a'), face([[68, 18], [132, 18], [140, 26], [140, 78], [60, 142], [60, 26]], '#0a4f9e'), face([[68, 18], [112, 18], [60, 62], [60, 26]], '#037fe1'), face([[86, 24], [114, 24], [110, 32], [90, 32]], '#06204a')] }, home: { faces: gem(100, 162, 12, 8, 0.6), lit: gem(100, 162, 12, 8, 0.6, '#e6fdff'), to: [0, 0, 0, 1.25] }, spark: { lit: star(100, 88, 34), to: [0, -6], step: 1 } };
};
const laptop = (): Drawing => ({
  laptop: { faces: [...slab([[42, 30], [158, 30], [168, 40], [168, 136], [32, 136], [32, 40]], 10, '#06204a'),
  face([[32, 140], [168, 140], [194, 168], [6, 168]], '#1fe0f8'), face([[54, 146], [146, 146], [156, 156], [44, 156]], '#0766bd'), face([[82, 159], [118, 159], [121, 165], [79, 165]], '#0a8fea'), face([[6, 168], [194, 168], [184, 180], [16, 180]], '#0a4f9e')] },
  star: { faces: star(100, 84, 32), lit: glow(star(100, 84, 32), 2), to: [0, 0, 90, 1.35] },
});
const speaker = (): Drawing => ({ body: { faces: slab([[56, 6], [144, 6], [156, 18], [156, 182], [144, 194], [56, 194], [44, 182], [44, 18]], 10, '#0a8fea') }, high: { faces: [...gem(100, 50, 24, 10, 0.68, '#06204a'), ...gem(100, 50, 8, 8)], to: [0, 0, 0, 1.14], step: 1 }, low: { faces: gem(100, 128, 44, 12, 0.76, '#06204a'), to: [0, 0, 0, 1.1] }, cone: { faces: gem(100, 128, 18, 8), lit: glow(gem(100, 128, 18, 8)), to: [0, 0, 0, 1.35] } });
const camera = (): Drawing => ({
  button: { faces: [face([[36, 44], [58, 44], [58, 56], [36, 56]], '#1fe0f8')], to: [0, 5] }, body: { faces: slab([[22, 56], [58, 56], [72, 32], [128, 32], [142, 56], [178, 56], [190, 68], [190, 158], [178, 170], [22, 170], [10, 158], [10, 68]], 10, '#0a8fea') },
  ring: { faces: gem(100, 112, 46, 12, 0.76, '#06204a'), to: [0, 0, 30, 1.06] }, lens: { faces: gem(100, 112, 23, 8), lit: glow(gem(100, 112, 23, 8)), to: [0, 0, 0, 1.2] }, flash: { faces: gem(163, 80, 9, 8, 0.6, '#e6fdff'), lit: star(163, 80, 30).map((f, i) => ({ ...f, fill: i % 2 ? '#aef8ff' : '#ffffff' })), step: 2 },
});
const home = (): Drawing => {
  const arc = (r: number): Face[] => Array.from({ length: 4 }, (_, i) => { const at = (k: number, by: number): Point => { const a = ((-135 + k * 22.5) * Math.PI) / 180; return [100 + Math.cos(a) * by, 160 + Math.sin(a) * by]; }; return face([at(i, r), at(i + 1, r), at(i + 1, r + 10), at(i, r + 10)], TONES[i + 1]!); });
  return { house: { faces: [...slab([[100, 30], [166, 84], [166, 188], [34, 188], [34, 84]], 10, '#06204a'), ...bevel([[100, 10], [194, 88], [180, 102], [100, 38], [20, 102], [6, 88]], [[100, 24], [187, 95], [187, 95], [100, 24], [13, 95], [13, 95]]), ...gem(100, 160, 10, 8)] }, ...Object.fromEntries([20, 39, 58].map((r, i): [string, Part] => [`wave-${i + 1}`, { faces: arc(r), lit: glow(arc(r), 4), to: [0, -1 - i], step: i }])) };
};
const bulb = (): Drawing => ({
  bulb: { faces: [face([[66, 118], [134, 118], [124, 148], [76, 148]], '#0a8fea'), ...gem(100, 76, 66, 12, 0.72),
  face([[76, 152], [124, 152], [121, 164], [79, 164]], '#1fe0f8'), face([[79, 168], [121, 168], [116, 180], [84, 180]], '#0766bd'), face([[88, 184], [112, 184], [106, 194], [94, 194]], '#0a4f9e')], lit: gem(100, 76, 66, 12, 0.72, '#6df1ff') },
  bolt: { faces: [face([[108, 34], [72, 84], [96, 82], [88, 116], [128, 68], [104, 70]], '#e6fdff')], lit: [face([[108, 34], [72, 84], [96, 82], [88, 116], [128, 68], [104, 70]], '#0766bd')], to: [0, 0, 0, 1.12] },
});
const washer = (): Drawing => {
  const drum = ring(100, 118, 38, 14, Math.PI / 14);
  return { body: { faces: [...slab([[40, 8], [160, 8], [172, 20], [172, 180], [160, 192], [40, 192], [28, 180], [28, 20]], 10, '#0a8fea'), face(box(38, 48, 162, 54), '#0766bd'), face(box(52, 29, 106, 38), '#06204a')] }, knob: { faces: gem(142, 34, 9, 8), lit: gem(142, 34, 9, 8, 0.62, '#e6fdff'), to: [0, 0, 90] }, door: { faces: gem(100, 118, 52, 14, 0.74, '#06204a') },
    water: { faces: [face([[62.5, 122], [82, 112], [100, 122], [120, 112], [137.5, 122], ...drum.filter(([, y]) => y > 124)], '#1fe0f8')], to: [0, -4, 14] } };
};
const spray = (): Drawing => ({
  bottle: { faces: [face([[60, 12], [130, 12], [142, 24], [142, 44], [60, 44]], '#1fe0f8'), face([[60, 44], [142, 44], [126, 56], [84, 56]], '#0a8fea'), face([[42, 18], [60, 18], [60, 36], [42, 36]], '#0766bd'),
  face([[90, 56], [122, 56], [122, 76], [90, 76]], '#0766bd'), ...slab([[88, 74], [126, 74], [158, 108], [158, 182], [148, 194], [66, 194], [56, 182], [56, 108]], 11, '#14b4f4')] }, trigger: { faces: [face([[70, 44], [84, 56], [70, 84], [58, 80], [68, 62], [60, 44]], '#0a4f9e')], to: [6, 1, -10] }, star: { faces: star(107, 144, 30), lit: glow(star(107, 144, 30)), to: [0, 0, 90] },
  ...Object.fromEntries(([[24, 12, 5], [18, 28, 6], [24, 44, 5]] as const).map(([x, y, r], i): [string, Part] => [`drop-${i + 1}`, { faces: gem(x, y, r, 6), lit: glow(gem(x, y, r, 6), 4), to: [-16, (i - 1) * 8, 0, 1.7], step: i }])),
});
const gear = (): Drawing => {
  const teeth = Array.from({ length: 8 }, (_, i) => [[-15, 70], [-10, 94], [10, 94], [15, 70]].map(([turn, r]): Point => { const a = ((i * 45 + turn!) * Math.PI) / 180; return [100 + Math.cos(a) * r!, 100 + Math.sin(a) * r!]; })).flat();
  return { gear: { faces: slab(teeth, 9, '#0a8fea'), to: [0, 0, 45] }, hub: { faces: gem(100, 100, 40, 12, 0.72, '#06204a') } };
};
const bike = (): Drawing => {
  const wheel = (x: number) => { const out = ring(x, 130, 44, 12, Math.PI / 12); return [...bevel(out, ring(x, 130, 33, 12, Math.PI / 12)), ...gem(x, 130, 8, 8)]; };
  const back: Point = [48, 130], crank: Point = [94, 130], seat: Point = [76, 72], neck: Point = [134, 68], front: Point = [152, 130];
  return { back: { faces: wheel(48), to: [0, 0, 60] }, front: { faces: wheel(152), to: [0, 0, 60] }, frame: { faces: [...link(back, seat, 4.5), ...link(back, crank, 4.5), ...link(seat, crank, 4.5), ...link(seat, neck, 4.5), ...link(crank, neck, 4.5), ...link([128, 44], front, 4.5), ...link([70, 54], seat, 4.5),
    face([[48, 46], [90, 46], [84, 57], [56, 57]], '#1fe0f8'), face([[112, 38], [150, 38], [158, 50], [146, 52], [140, 48], [112, 48]], '#1fe0f8')] }, crank: { faces: gem(94, 130, 13, 8), lit: glow(gem(94, 130, 13, 8)), to: [0, 0, 45] } };
};
const suitcase = (): Drawing => ({
  handle: { faces: bevel(box(66, 8, 134, 60), box(78, 20, 122, 60)), to: [0, -14] }, body: { faces: [face(box(42, 178, 62, 194), '#0a4f9e'), face(box(138, 178, 158, 194), '#0a4f9e'),
  ...slab([[34, 48], [166, 48], [182, 64], [182, 166], [166, 182], [34, 182], [18, 166], [18, 64]], 11), ...[58, 128].flatMap((x) => [face(box(x, 59, x + 7, 171), '#0766bd'), face(box(x + 7, 59, x + 14, 171), '#0a4f9e')])] }, lock: { faces: gem(100, 115, 15, 8), lit: glow(gem(100, 115, 15, 8)), to: [0, 0, 45, 1.2], step: 1 },
});
const reader = (): Drawing => ({
  body: { faces: [...slab([[60, 6], [140, 6], [156, 22], [150, 168], [140, 178], [60, 178], [50, 168], [44, 22]], 10, '#0766bd'), face(box(62, 26, 138, 74), '#06204a'), face([[62, 26], [104, 26], [62, 62]], '#0a4f9e'), face(box(66, 156, 134, 163), '#06204a')] },
  ...Object.fromEntries([92, 113, 134].map((y, row): [string, Part] => { const keys = [75, 100, 125].flatMap((x, i) => gem(x, y, 9, 8, 0.6, row === 2 && i === 2 ? '#e6fdff' : '#14b4f4')); return [`keys-${row + 1}`, { faces: keys, lit: glow(keys, 4), step: row }]; })),
  card: { faces: [face([[70, 160], [130, 160], [130, 196], [70, 196]], '#1fe0f8'), face([[130, 160], [130, 196], [94, 196]], '#0bd4f9'), face(box(78, 172, 94, 184), '#0766bd')], to: [0, 12] },
});
// Las secciones de la Tienda que llegaron con su catálogo
const at = (x: number, y: number, k: number, points: Point[]) => points.map(([px, py]): Point => [x + px * k, y + py * k]);
/** La tapa se levanta y sale vapor. */
const pot = (): Drawing => ({
  ...Object.fromEntries([66, 100, 134].map((x, i): [string, Part] => [`steam-${i + 1}`, { lit: gem(x, 26, 8, 8, 0.6), to: [0, -10 - (i % 2) * 6], step: i + 1 }])),
  body: { faces: [...slab([[6, 100], [34, 100], [34, 116], [6, 116]], 5, '#0a4f9e'), ...slab([[166, 100], [194, 100], [194, 116], [166, 116]], 5, '#0a4f9e'), ...slab([[30, 88], [170, 88], [170, 160], [152, 184], [48, 184], [30, 160]], 11, '#0a8fea'), face([[41, 99], [84, 99], [41, 146]], '#14b4f4')] },
  lid: { faces: [face([[24, 86], [46, 58], [100, 58], [100, 86]], '#6df1ff'), face([[100, 58], [154, 58], [176, 86], [100, 86]], '#0bd4f9'), ...gem(100, 46, 15, 8)], to: [6, -14, 9] },
});
/** La huella: los cuatro dedos, uno tras otro. */
const paw = (): Drawing => ({
  pad: { faces: slab([[100, 92], [132, 106], [158, 142], [152, 172], [126, 182], [100, 172], [74, 182], [48, 172], [42, 142], [68, 106]], 13), to: [0, 4] },
  ...Object.fromEntries(([[34, 88, 19], [72, 48, 23], [128, 48, 23], [166, 88, 19]] as const).map(([x, y, r], i): [string, Part] => [`toe-${i + 1}`, { faces: gem(x, y, r, 10, 0.64), lit: glow(gem(x, y, r, 10, 0.64)), to: [0, -7, 0, 1.08], step: i }])),
});
/** El árbol se enciende de arriba abajo. */
const tree = (): Drawing => {
  const tier = (top: number, base: number, half: number): Face[] => [face([[100, top], [100, base], [100 - half, base]], '#1fe0f8'), face([[100, top], [100 + half, base], [100, base]], '#0766bd'), face([[100, base - 10], [100, base], [100 - half, base]], '#0a8fea')];
  const balls: [number, number][] = [[84, 84], [122, 122], [68, 128], [138, 160], [92, 158]];
  return { trunk: { faces: [face(box(86, 166, 100, 194), '#0a8fea'), face(box(100, 166, 114, 194), '#0a4f9e')] }, tree: { faces: [...tier(92, 172, 74), ...tier(60, 130, 58), ...tier(30, 88, 42)] }, star: { faces: star(100, 24, 23), lit: glow(star(100, 24, 23)), to: [0, -4, 90, 1.25] },
    ...Object.fromEntries(balls.map(([x, y], i): [string, Part] => [`ball-${i + 1}`, { faces: gem(x, y, 7, 8, 0.6, '#e6fdff'), lit: gem(x, y, 7, 8, 0.6, '#ffffff'), to: [0, 0, 0, 1.4], step: i }])) };
};
/** El sofá y sus cojines. */
const sofa = (): Drawing => ({
  back: { faces: [face(box(42, 164, 56, 184), '#0a4f9e'), face(box(144, 164, 158, 184), '#0a4f9e'), ...slab([[42, 38], [158, 38], [170, 50], [170, 128], [30, 128], [30, 50]], 11, '#0a8fea')] },
  left: { faces: [...star(72, 86, 23)], lit: glow(star(72, 86, 23)), to: [-3, -6, -14], step: 1 }, right: { faces: slab(ring(132, 88, 27, 4, 0), 7, '#8feeff'), to: [3, -6, 12] },
  seat: { faces: [...slab([[34, 112], [166, 112], [166, 168], [34, 168]], 10), ...slab([[10, 84], [30, 84], [42, 96], [42, 170], [10, 170]], 8, '#0bd4f9'), ...slab([[158, 96], [170, 84], [190, 84], [190, 170], [158, 170]], 8, '#0766bd')], to: [0, 3] },
});
/** Tres cubos que se separan. */
const blocks = (): Drawing => {
  const cube = (x: number, y: number, r: number): Face[] => { const h = r * 0.5; return [face([[x, y - r], [x + r * 0.87, y - h], [x, y], [x - r * 0.87, y - h]], '#6df1ff'), face([[x - r * 0.87, y - h], [x, y], [x, y + r], [x - r * 0.87, y + h]], '#14b4f4'), face([[x + r * 0.87, y - h], [x + r * 0.87, y + h], [x, y + r], [x, y]], '#0766bd')]; };
  return { left: { faces: cube(54, 138, 50), to: [-7, 5] }, right: { faces: cube(146, 138, 50), to: [7, 5] }, top: { faces: cube(100, 58, 50), lit: glow(cube(100, 58, 50), 1), to: [0, -10, 8], step: 1 } };
};
/** El libro abierto, y las hojas que se levantan. */
const book = (): Drawing => ({
  cover: { faces: [face([[8, 52], [100, 72], [100, 176], [8, 154]], '#0766bd'), face([[192, 52], [100, 72], [100, 176], [192, 154]], '#0a4f9e')] },
  left: { faces: [face([[20, 38], [100, 60], [100, 162], [20, 140]], '#d9f1fc'), face([[20, 38], [100, 60], [20, 92]], '#eefaff'), ...[74, 94, 114].map((y) => face([[34, y - 6], [86, y + 8], [86, y + 16], [34, y + 2]], '#8fc6ee'))], to: [-3, -3] },
  right: { faces: [face([[180, 38], [100, 60], [100, 162], [180, 140]], '#8feeff'), face([[180, 38], [180, 92], [100, 60]], '#1fe0f8')], to: [3, -3] }, star: { faces: star(140, 98, 24), lit: glow(star(140, 98, 24)), to: [3, -12, 90, 1.25], step: 1 },
});
/** El regalo se destapa. */
const gift = (): Drawing => ({
  ...Object.fromEntries(([[64, 66, 9], [100, 56, 13], [138, 66, 9]] as const).map(([x, y, r], i): [string, Part] => [`gem-${i + 1}`, { lit: gem(x, y, r, 8, 0.6), to: [(i - 1) * 6, -16], step: i + 1 }])),
  box: { faces: [...slab([[26, 92], [174, 92], [174, 188], [26, 188]], 11, '#0a8fea'), face(box(86, 92, 100, 188), '#8feeff'), face(box(100, 92, 114, 188), '#1fe0f8')], to: [0, 4] },
  lid: { faces: [...slab([[14, 62], [186, 62], [186, 98], [14, 98]], 9), face(box(86, 62, 100, 98), '#d5fbff'), face(box(100, 62, 114, 98), '#8feeff'), ...slab([[100, 60], [52, 50], [40, 24], [66, 12], [92, 32]], 8, '#0a8fea'), ...slab([[100, 60], [108, 32], [134, 12], [160, 24], [148, 50]], 8, '#0766bd'), ...gem(100, 50, 12, 8)], to: [10, -26, 9] },
});
/** La llama, y otra que crece por dentro. */
const flame = (): Drawing => {
  const out = at(100, 104, 2.66, [[3, -36], [15, -18], [23, -3], [23, 12], [14, 27], [0, 32], [-14, 27], [-23, 12], [-22, -4], [-14, -17], [-8, -5], [1, -15]]), core = at(100, 104, 2.66, [[2, -7], [11, 8], [9, 20], [0, 26], [-10, 20], [-11, 8]]), c: Point = [100, 112];
  return { flame: { faces: out.map((a, i) => { const b = out[(i + 1) % out.length]!; return face([a, b, c], tone(Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2)); }), to: [0, -3, 0, 1.03] }, core: { faces: [...bevel(core, core.map((p) => mid(p, [100, 136]))), face(core.map((p) => mid(p, [100, 136])), '#e6fdff')], lit: [face(core, '#e6fdff')], to: [0, -5, 0, 1.18], step: 1 } };
};
/** La hoja y sus nervios. */
const leaf = (): Drawing => {
  const spine: Point[] = [[176, 20], [138, 62], [104, 98], [66, 138]], up: Point[] = [[176, 20], [124, 22], [76, 42], [44, 82], [40, 126], [66, 138]], down: Point[] = [[176, 20], [178, 74], [160, 122], [120, 156], [76, 162], [66, 138]];
  return {
    stem: { faces: link([66, 138], [24, 184], 6), to: [-3, 3] },
    up: { faces: [face([up[0]!, up[1]!, spine[1]!], '#6df1ff'), face([up[1]!, up[2]!, spine[2]!, spine[1]!], '#1fe0f8'), face([up[2]!, up[3]!, spine[3]!, spine[2]!], '#0bd4f9'), face([up[3]!, up[4]!, up[5]!], '#14b4f4')], to: [-4, -4] },
    down: { faces: [face([down[0]!, spine[1]!, down[1]!], '#0a8fea'), face([down[1]!, spine[1]!, spine[2]!, down[2]!], '#037fe1'), face([down[2]!, spine[2]!, spine[3]!, down[3]!], '#0766bd'), face([down[3]!, spine[3]!, down[4]!], '#0a4f9e')], to: [4, 4] },
    dew: { faces: gem(98, 66, 9, 8, 0.6, '#e6fdff'), lit: gem(98, 66, 9, 8, 0.6, '#ffffff'), to: [-14, 16, 0, 1.2], step: 1 },
  };
};
/** La cruz y su pulso. */
const health = (): Drawing => ({
  cross: { faces: plus(100, 100, 90, 34, 14), to: [0, 0, 0, 0.96] },
  pulse: { faces: link([40, 100], [76, 100], 5).concat(link([76, 100], [92, 70], 5), link([92, 70], [110, 130], 5), link([110, 130], [124, 100], 5), link([124, 100], [160, 100], 5)).map((f) => ({ ...f, fill: '#06204a' })), lit: link([40, 100], [76, 100], 5).concat(link([76, 100], [92, 70], 5), link([92, 70], [110, 130], 5), link([110, 130], [124, 100], 5), link([124, 100], [160, 100], 5)).map((f) => ({ ...f, fill: '#ffffff' })), step: 1 },
});
/** El escudo, y la estrella que guarda. */
const shield = (): Drawing => {
  const edge: Point[] = [[100, 8], [140, 28], [182, 34], [178, 104], [150, 154], [100, 192], [50, 154], [22, 104], [18, 34], [60, 28]];
  return { shield: { faces: [...slab(edge, 14, '#0a8fea'), face([...inset(edge, 14).slice(5), inset(edge, 14)[0]!], '#14b4f4')], to: [0, 3] }, star: { faces: star(100, 96, 44), lit: glow(star(100, 96, 44)), to: [0, -3, 90, 1.12], step: 1 } };
};
/** La carpa se abre. */
const tent = (): Drawing => ({
  moon: { faces: gem(158, 38, 18, 10, 0.7), lit: gem(158, 38, 18, 10, 0.7, '#e6fdff'), to: [4, -6, 0, 1.15], step: 1 },
  tent: { faces: [face([[92, 30], [92, 176], [6, 176]], '#1fe0f8'), face([[92, 30], [158, 96], [194, 164], [150, 176]], '#0766bd'), face([[92, 30], [150, 176], [92, 176]], '#0a8fea'), face([[92, 30], [6, 176], [36, 176]], '#6df1ff'), face([[92, 74], [122, 176], [62, 176]], '#06204a')] },
  flap: { faces: [face([[92, 74], [92, 176], [62, 176]], '#0bd4f9')], to: [-9, 0, 4] }, light: { lit: gem(100, 152, 12, 8, 0.6, '#e6fdff'), step: 1 },
});
/** La calabaza se enciende por dentro. */
const pumpkin = (): Drawing => {
  const grin = [[[60, 90], [88, 96], [66, 112]], [[140, 90], [112, 96], [134, 112]], [[52, 126], [76, 134], [88, 126], [100, 136], [112, 126], [124, 134], [148, 126], [126, 158], [74, 158]]] as Point[][];
  return { stem: { faces: [face([[92, 48], [90, 22], [108, 12], [116, 20], [108, 48]], '#1fe0f8')], to: [2, -3, 8] }, body: { faces: [...gem(48, 116, 46, 12, 0.7, '#0766bd'), ...gem(152, 116, 46, 12, 0.7, '#0766bd'), ...slab([[70, 48], [130, 48], [160, 82], [164, 134], [136, 180], [64, 180], [36, 134], [40, 82]], 13, '#0a8fea')] },
    face: { faces: grin.map((p) => face(p, '#06204a')), lit: grin.map((p) => face(p, '#e6fdff')), step: 1 } };
};
/** El carro arranca. */
const car = (): Drawing => {
  const wheel = (x: number) => [...gem(x, 148, 27, 12, 0.7, '#06204a'), ...gem(x, 148, 10, 8)];
  return {
    ...Object.fromEntries([92, 112, 132].map((y, i): [string, Part] => [`wind-${i + 1}`, { lit: [face([[2, y], [18 - i * 3, y - 2], [18 - i * 3, y + 3]], '#6df1ff')], to: [-8, 0], step: i }])),
    body: { faces: [...slab([[50, 88], [72, 44], [130, 44], [158, 88]], 9, '#0a4f9e'), face([[64, 84], [80, 54], [98, 54], [98, 84]], '#8feeff'), face([[106, 54], [125, 54], [143, 84], [106, 84]], '#1fe0f8'), ...slab([[14, 96], [28, 84], [160, 84], [188, 100], [192, 146], [10, 146]], 11, '#0a8fea')], to: [4, -2] },
    light: { faces: [face([[176, 104], [189, 108], [190, 120], [176, 118]], '#e6fdff')], lit: [face([[176, 104], [200, 98], [200, 128], [176, 118]], '#ffffff')], to: [4, -2], step: 1 }, back: { faces: wheel(56), to: [4, 0, 90] }, front: { faces: wheel(146), to: [4, 0, 90] },
  };
};
const PIECES = {
  pot: pot(), paw: paw(), tree: tree(), sofa: sofa(), blocks: blocks(), book: book(), gift: gift(), flame: flame(), leaf: leaf(), health: health(), shield: shield(), tent: tent(), pumpkin: pumpkin(), car: car(),
  signal: signal(), coin: coin(), pad: pad(), plane: plane(), parcel: parcel(), network: network(), screen: screen(), diamond: diamond(), star: star(100, 100, 92), bubble: bubble(), horn: horn(), board: board(), cap: cap(), coming: coming(),
  shirt: shirt(), drop: drop(), heart: heart(), gem: gem(100, 100, 94, 8), phone: phone(), laptop: laptop(), speaker: speaker(), camera: camera(), home: home(), bulb: bulb(), washer: washer(), spray: spray(), gear: gear(), bike: bike(), suitcase: suitcase(), reader: reader(),
} satisfies Record<string, Drawing>;
export type Piece = keyof typeof PIECES;
const ALL = Object.entries(PIECES) as [Piece, Drawing][];

// El trazo del mismo color tapa la rendija que deja el suavizado entre dos caras
const group = (faces: Face[], id = '', mark = '') => `<g${id && ` id="${id}"`} stroke-width=".5" stroke-linejoin="round">${faces.map((f) => (f.line ? `<path d="${f.d}" fill="none" stroke="${f.fill}" stroke-width="1.5"/>` : `<path d="${f.d}" fill="${f.fill}" stroke="${f.fill}"/>`)).join('')}${mark && `<path d="${mark}" fill="none" stroke="#e6fdff" stroke-width="9" stroke-linejoin="bevel"/>`}</g>`;
const svg = (drawing: Drawing) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">${Array.isArray(drawing) ? group(drawing)
  : Object.entries(drawing).map(([id, { faces, lit, mark }]) => (faces ? group(faces, id, mark) : '') + (lit ? `<defs>${group(lit, `${id}-lit`, mark)}</defs>` : '')).join('')}</svg>\n`;
export const FIGURES = Object.fromEntries(ALL.map(([name, drawing]) => [name, svg(drawing)])) as Record<Piece, string>;
/** Las partes de todas las que se mueven, en un solo archivo: para el navegador cada archivo es como abrir otra página, y una lista de secciones pedía treinta. */
export const SHEET = `<svg xmlns="http://www.w3.org/2000/svg"><defs>${ALL.flatMap(([name, drawing]) => (Array.isArray(drawing) ? []
  : Object.entries(drawing).map(([id, { faces, lit, mark }]) => (faces ? group(faces, `${name}-${id}`, mark) : '') + (lit ? group(lit, `${name}-${id}-lit`, mark) : '')))).join('')}</defs></svg>\n`;
/** Cómo se mueve cada parte de las que van por partes. Los trazos se quedan en el archivo. */
export const PARTS: Partial<Record<Piece, { id: string; to: [number, number, number?, number?]; step: number; faces: boolean; lit: boolean }[]>> = Object.fromEntries(ALL.flatMap(([name, drawing]) => (Array.isArray(drawing) ? []
  : [[name, Object.entries(drawing).map(([id, { faces, lit, to = [0, 0], step = 0 }]) => ({ id, to, step, faces: !!faces, lit: !!lit }))]])));
