/*
 * Las figuras del sitio, talladas en facetas como la estrella del logo: la luz entra
 * por arriba a la izquierda y cada cara toma su tono según hacia dónde mira.
 * Se dibujan una vez, con `npm run figures`, y la página solo entrega los archivos.
 */
type Point = [number, number];
/** `line`: solo el contorno, para lo que todavía no está. */
interface Face { d: string; fill: string; line?: boolean }
/** `parts`: la figura por partes con nombre, para mover cada una desde la página. */
interface Drawing { faces?: Face[]; mark?: string; parts?: Record<string, Face[]> }

const TONES = ['#6df1ff', '#1fe0f8', '#0bd4f9', '#14a5ef', '#0a8fea', '#037fe1', '#0073e5', '#0766bd', '#0a4f9e'];
const LIGHT = (-125 * Math.PI) / 180;
const tone = (angle: number) => TONES[Math.round(((1 - Math.cos(angle - LIGHT)) / 2) * (TONES.length - 1))]!;
const n = (value: number) => Number(value.toFixed(1));
const face = (points: Point[], fill: string): Face => ({ d: `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}z`, fill });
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

const signal = (): Face[] => {
  const [x, y] = [100, 158], from = (-137 * Math.PI) / 180, step = ((94 / 6) * Math.PI) / 180;
  const at = (r: number, i: number): Point => [x + Math.cos(from + i * step) * r, y + Math.sin(from + i * step) * r];
  return [...[44, 80, 116].flatMap((r) => Array.from({ length: 6 }, (_, i) => face([at(r, i), at(r, i + 1), at(r + 21, i + 1), at(r + 21, i)], TONES[Math.min(8, i + (r === 80 ? 2 : 1))]!))), ...gem(x, y, 21, 8)];
};
const screen = (): Face[] => {
  const play: Point[] = [[80, 58], [134, 92], [80, 126]], inner: Point[] = [[89, 74], [117, 92], [89, 110]];
  return [face([[78, 152], [122, 152], [134, 178], [66, 178]], '#0766bd'), face([[78, 152], [100, 152], [100, 178], [66, 178]], '#0a8fea'), ...bevel(box(14, 26, 186, 158), box(27, 39, 173, 145)), face(box(27, 39, 173, 145), '#06204a'), ...bevel(play, inner), face(inner, '#aef8ff')];
};
const coin = (): Face[] => [...gem(128, 74, 58, 14, 0.76, '#0766bd'), ...gem(82, 116, 72, 16, 0.78, '#0a8fea')];
const pad = (): Face[] => [...plus(70, 122, 58, 21, 9), ...([[146, 34], [176, 66], [146, 98], [116, 66]] as Point[]).flatMap(([x, y]) => gem(x, y, 17, 8, 0.6))];
const plane = (): Face[] => {
  const nose: Point = [190, 22], wing: Point = [10, 88], fold: Point = [76, 116], keel: Point = [88, 176], notch: Point = [108, 132], tail: Point = [152, 160];
  return [face([nose, wing, mid(wing, fold)], '#1fe0f8'), face([nose, mid(wing, fold), fold], '#14a5ef'), face([nose, fold, keel], '#0a4f9e'), face([nose, keel, notch], '#0766bd'), face([nose, notch, mid(notch, tail)], '#0a8fea'), face([nose, mid(notch, tail), tail], '#0073e5')];
};
const parcel = (): Face[] => {
  const top: Point = [100, 18], left: Point = [22, 58], right: Point = [178, 58], front: Point = [100, 98], base: Point = [100, 186], bl: Point = [22, 146], br: Point = [178, 146];
  const t = (a: Point, b: Point, k: number): Point => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  return [
    face([top, right, left], '#1fe0f8'), face([right, front, left], '#0bd4f9'), face([left, front, base], '#0a8fea'), face([left, base, bl], '#037fe1'), face([front, right, br], '#0766bd'), face([front, br, base], '#0a4f9e'),
    face([t(top, right, 0.4), t(top, right, 0.62), t(left, front, 0.62), t(left, front, 0.4)], '#d5fbff'), face([t(left, front, 0.4), t(left, front, 0.62), [left[0] + 78 * 0.62, 90 + 24], [left[0] + 78 * 0.4, 74 + 32]], '#8feeff'),
  ];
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
const diamond = (): Face[] => {
  const tl: Point = [54, 34], tm: Point = [100, 34], tr: Point = [146, 34], l: Point = [10, 84], a: Point = [64, 84], b: Point = [136, 84], r: Point = [190, 84], tip: Point = [100, 180];
  return [
    face([tl, a, l], '#6df1ff'), face([tl, tm, a], '#1fe0f8'), face([tm, b, a], '#b9f6ff'), face([tm, tr, b], '#14a5ef'), face([tr, r, b], '#0a8fea'),
    face([l, a, tip], '#14b4f4'), face([a, b, tip], '#0a8fea'), face([b, r, tip], '#0766bd'),
  ];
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
 * Va por partes para que cada una se mueva sola; `lit-*` son esas tres ya encendidas, y solo salen cuando se piden. */
const coming = (): Record<string, Face[]> => {
  const lit = (x: number, y: number, r: number) => gem(x, y, r, 10, 0.74, '#06204a');
  const drawn = (x: number, y: number, r: number): Face[] => { const out = ring(x, y, r, 8, Math.PI / 8), inner = ring(x, y, r * 0.6, 8, Math.PI / 8); return out.map((a, i) => ({ ...face([a, out[(i + 1) % 8]!, inner[(i + 1) % 8]!, inner[i]!], '#0a8fea'), line: true })); };
  const at = (x: number, y: number, k: number, points: Point[]) => points.map(([px, py]): Point => [x + px * k, y + py * k]);
  const around: [number, number, number][] = [[20, 76, 11], [47, 37, 17], [98, 25, 23]], [fx, fy] = [82, 122], [bx, by] = [160, 84];
  const flame = at(fx, fy, 1.12, [[3, -36], [15, -18], [23, -3], [23, 12], [14, 27], [0, 32], [-14, 27], [-23, 12], [-22, -4], [-14, -17], [-8, -5], [1, -15]]), bolt = at(bx, by, 0.8, [[7, -30], [-19, 6], [-2, 5], [-8, 30], [19, -7], [2, -6]]);
  return {
    ...Object.fromEntries(around.flatMap(([x, y, r], i) => [[`gem-${i + 1}`, drawn(x, y, r)], [`lit-${i + 1}`, gem(x, y, r, 8, 0.6)]])),
    bolt: [...lit(bx, by, 39), face([bolt[0]!, bolt[1]!, bolt[2]!, bolt[5]!], '#6df1ff'), face([bolt[2]!, bolt[3]!, bolt[4]!, bolt[5]!], '#14b4f4')],
    flame: [...lit(fx, fy, 61), face(flame, '#14b4f4'), face([...flame.slice(0, 6), at(fx, fy, 1.12, [[1, -15]])[0]!], '#0a8fea'), face(at(fx, fy, 1.12, [[2, -5], [11, 9], [9, 21], [0, 26], [-10, 21], [-11, 9]]), '#d5fbff')],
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
const phone = (): Face[] => {
  const edge: Point[] = [[64, 8], [136, 8], [150, 22], [150, 178], [136, 192], [64, 192], [50, 178], [50, 22]];
  return [...slab(edge, 10, '#06204a'), face([[68, 18], [132, 18], [140, 26], [140, 78], [60, 142], [60, 26]], '#0a4f9e'), face([[68, 18], [112, 18], [60, 62], [60, 26]], '#037fe1'), face([[86, 24], [114, 24], [110, 32], [90, 32]], '#06204a'), ...gem(100, 162, 12, 8, 0.6)];
};
const laptop = (): Face[] => [
  ...slab([[42, 30], [158, 30], [168, 40], [168, 136], [32, 136], [32, 40]], 10, '#06204a'), ...star(100, 84, 32),
  face([[32, 140], [168, 140], [194, 168], [6, 168]], '#1fe0f8'), face([[54, 146], [146, 146], [156, 156], [44, 156]], '#0766bd'), face([[82, 159], [118, 159], [121, 165], [79, 165]], '#0a8fea'), face([[6, 168], [194, 168], [184, 180], [16, 180]], '#0a4f9e'),
];
const speaker = (): Face[] => [...slab([[56, 6], [144, 6], [156, 18], [156, 182], [144, 194], [56, 194], [44, 182], [44, 18]], 10, '#0a8fea'), ...gem(100, 50, 24, 10, 0.68, '#06204a'), ...gem(100, 50, 8, 8), ...gem(100, 128, 44, 12, 0.76, '#06204a'), ...gem(100, 128, 18, 8)];
const camera = (): Face[] => [
  face([[36, 44], [58, 44], [58, 56], [36, 56]], '#1fe0f8'), ...slab([[22, 56], [58, 56], [72, 32], [128, 32], [142, 56], [178, 56], [190, 68], [190, 158], [178, 170], [22, 170], [10, 158], [10, 68]], 10, '#0a8fea'),
  ...gem(100, 112, 46, 12, 0.76, '#06204a'), ...gem(100, 112, 23, 8), ...gem(163, 80, 9, 8, 0.6, '#e6fdff'),
];
const home = (): Face[] => {
  const arc = (r: number): Face[] => Array.from({ length: 4 }, (_, i) => { const at = (k: number, by: number): Point => { const a = ((-135 + k * 22.5) * Math.PI) / 180; return [100 + Math.cos(a) * by, 160 + Math.sin(a) * by]; }; return face([at(i, r), at(i + 1, r), at(i + 1, r + 10), at(i, r + 10)], TONES[i + 1]!); });
  return [...slab([[100, 30], [166, 84], [166, 188], [34, 188], [34, 84]], 10, '#06204a'), ...bevel([[100, 10], [194, 88], [180, 102], [100, 38], [20, 102], [6, 88]], [[100, 24], [187, 95], [187, 95], [100, 24], [13, 95], [13, 95]]), ...arc(20), ...arc(39), ...arc(58), ...gem(100, 160, 10, 8)];
};
const bulb = (): Face[] => [
  face([[66, 118], [134, 118], [124, 148], [76, 148]], '#0a8fea'), ...gem(100, 76, 66, 12, 0.72), face([[108, 34], [72, 84], [96, 82], [88, 116], [128, 68], [104, 70]], '#e6fdff'),
  face([[76, 152], [124, 152], [121, 164], [79, 164]], '#1fe0f8'), face([[79, 168], [121, 168], [116, 180], [84, 180]], '#0766bd'), face([[88, 184], [112, 184], [106, 194], [94, 194]], '#0a4f9e'),
];
const washer = (): Face[] => {
  const drum = ring(100, 118, 38, 14, Math.PI / 14);
  return [...slab([[40, 8], [160, 8], [172, 20], [172, 180], [160, 192], [40, 192], [28, 180], [28, 20]], 10, '#0a8fea'), face(box(38, 48, 162, 54), '#0766bd'), ...gem(142, 34, 9, 8), face(box(52, 29, 106, 38), '#06204a'), ...gem(100, 118, 52, 14, 0.74, '#06204a'),
    face([[62.5, 122], [82, 112], [100, 122], [120, 112], [137.5, 122], ...drum.filter(([, y]) => y > 124)], '#1fe0f8')];
};
const spray = (): Face[] => [
  face([[60, 12], [130, 12], [142, 24], [142, 44], [60, 44]], '#1fe0f8'), face([[60, 44], [142, 44], [126, 56], [84, 56]], '#0a8fea'), face([[42, 18], [60, 18], [60, 36], [42, 36]], '#0766bd'), face([[70, 44], [84, 56], [70, 84], [58, 80], [68, 62], [60, 44]], '#0a4f9e'),
  face([[90, 56], [122, 56], [122, 76], [90, 76]], '#0766bd'), ...slab([[88, 74], [126, 74], [158, 108], [158, 182], [148, 194], [66, 194], [56, 182], [56, 108]], 11, '#14b4f4'), ...star(107, 144, 30),
  ...([[24, 12, 5], [18, 28, 6], [24, 44, 5]] as const).flatMap(([x, y, r]) => gem(x, y, r, 6)),
];
const gear = (): Face[] => {
  const teeth = Array.from({ length: 8 }, (_, i) => [[-15, 70], [-10, 94], [10, 94], [15, 70]].map(([turn, r]): Point => { const a = ((i * 45 + turn!) * Math.PI) / 180; return [100 + Math.cos(a) * r!, 100 + Math.sin(a) * r!]; })).flat();
  return [...slab(teeth, 9, '#0a8fea'), ...gem(100, 100, 40, 12, 0.72, '#06204a')];
};
const bike = (): Face[] => {
  const wheel = (x: number) => { const out = ring(x, 130, 44, 12, Math.PI / 12); return [...bevel(out, ring(x, 130, 33, 12, Math.PI / 12)), ...gem(x, 130, 8, 8)]; };
  const back: Point = [48, 130], crank: Point = [94, 130], seat: Point = [76, 72], neck: Point = [134, 68], front: Point = [152, 130];
  return [...wheel(48), ...wheel(152), ...link(back, seat, 4.5), ...link(back, crank, 4.5), ...link(seat, crank, 4.5), ...link(seat, neck, 4.5), ...link(crank, neck, 4.5), ...link([128, 44], front, 4.5), ...link([70, 54], seat, 4.5),
    face([[48, 46], [90, 46], [84, 57], [56, 57]], '#1fe0f8'), face([[112, 38], [150, 38], [158, 50], [146, 52], [140, 48], [112, 48]], '#1fe0f8'), ...gem(94, 130, 13, 8)];
};
const suitcase = (): Face[] => [
  ...bevel(box(66, 8, 134, 60), box(78, 20, 122, 60)), face(box(42, 178, 62, 194), '#0a4f9e'), face(box(138, 178, 158, 194), '#0a4f9e'),
  ...slab([[34, 48], [166, 48], [182, 64], [182, 166], [166, 182], [34, 182], [18, 166], [18, 64]], 11), ...[58, 128].flatMap((x) => [face(box(x, 59, x + 7, 171), '#0766bd'), face(box(x + 7, 59, x + 14, 171), '#0a4f9e')]), ...gem(100, 115, 15, 8),
];
const reader = (): Face[] => [
  ...slab([[60, 6], [140, 6], [156, 22], [150, 168], [140, 178], [60, 178], [50, 168], [44, 22]], 10, '#0766bd'), face(box(62, 26, 138, 74), '#06204a'), face([[62, 26], [104, 26], [62, 62]], '#0a4f9e'),
  ...[92, 113, 134].flatMap((y, row) => [75, 100, 125].flatMap((x, i) => gem(x, y, 9, 8, 0.6, row === 2 && i === 2 ? '#e6fdff' : '#14b4f4'))), face(box(66, 156, 134, 163), '#06204a'), face([[70, 160], [130, 160], [130, 196], [70, 196]], '#1fe0f8'), face([[130, 160], [130, 196], [94, 196]], '#0bd4f9'), face(box(78, 172, 94, 184), '#0766bd'),
];
const PIECES = {
  signal: { faces: signal() }, coin: { faces: coin(), mark: 'M100 96C97 86 90 81 81 81C70 81 62 87 62 96C62 118 102 106 102 132C102 142 94 149 81 149C70 149 62 143 59 134M81 70V160' },
  pad: { faces: pad() }, plane: { faces: plane() }, parcel: { faces: parcel() }, network: { faces: network() }, screen: { faces: screen() }, diamond: { faces: diamond() }, star: { faces: star(100, 100, 92) },
  bubble: { faces: bubble() }, horn: { faces: horn() }, board: { faces: board() }, cap: { faces: cap() }, coming: { parts: coming() }, shirt: { faces: shirt() }, drop: { faces: drop() }, heart: { faces: heart() }, gem: { faces: gem(100, 100, 94, 8) },
  phone: { faces: phone() }, laptop: { faces: laptop() }, speaker: { faces: speaker() }, camera: { faces: camera() }, home: { faces: home() }, bulb: { faces: bulb() }, washer: { faces: washer() },
  spray: { faces: spray() }, gear: { faces: gear() }, bike: { faces: bike() }, suitcase: { faces: suitcase() }, reader: { faces: reader() },
} satisfies Record<string, Drawing>;
export type Piece = keyof typeof PIECES;

// El trazo del mismo color tapa la rendija que deja el suavizado entre dos caras
const group = (faces: Face[], id = '') => `<g${id && ` id="${id}"`} stroke-width=".5" stroke-linejoin="round">${faces.map((f) => (f.line ? `<path d="${f.d}" fill="none" stroke="${f.fill}" stroke-width="1.5"/>` : `<path d="${f.d}" fill="${f.fill}" stroke="${f.fill}"/>`)).join('')}</g>`;
const svg = ({ faces, mark, parts = {} }: Drawing) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">'
  + (faces ? group(faces) : '') + Object.entries(parts).map(([id, part]) => (id.startsWith('lit-') ? `<defs>${group(part, id)}</defs>` : group(part, id))).join('')
  + `${mark ? `<path d="${mark}" fill="none" stroke="#e6fdff" stroke-width="9" stroke-linejoin="bevel"/>` : ''}</svg>\n`;
export const FIGURES = Object.fromEntries(Object.entries(PIECES).map(([name, piece]) => [name, svg(piece)])) as Record<Piece, string>;
