/*
 * Las figuras del sitio, talladas en facetas como la estrella del logo: la luz entra
 * por arriba a la izquierda y cada cara toma su tono según hacia dónde mira.
 * Se dibujan una vez, con `npm run figures`, y la página solo entrega los archivos.
 */
type Point = [number, number];
/** `line`: solo el contorno, para lo que todavía no está. */
interface Face { d: string; fill: string; line?: boolean }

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
  const link = (a: Point, b: Point, w: number) => { const angle = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2, dx = Math.cos(angle) * w, dy = Math.sin(angle) * w; return [face([a, b, [b[0] + dx, b[1] + dy], [a[0] + dx, a[1] + dy]], '#0766bd'), face([a, b, [b[0] - dx, b[1] - dy], [a[0] - dx, a[1] - dy]], '#0a8fea')]; };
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
/** Lo que viene: dos piedras ya encendidas, la llama del gas y el rayo de la energía, y tres apenas trazadas. */
const soon = (): Face[] => {
  const lit = (x: number, y: number, r: number) => gem(x, y, r, 10, 0.74, '#06204a');
  const drawn = (x: number, y: number, r: number, sides: number): Face[] => { const out = ring(x, y, r, sides, Math.PI / sides), inner = ring(x, y, r * 0.6, sides, Math.PI / sides); return out.map((a, i) => ({ ...face([a, out[(i + 1) % sides]!, inner[(i + 1) % sides]!, inner[i]!], '#0a8fea'), line: true })); };
  const at = (x: number, y: number, k: number, points: Point[]) => points.map(([px, py]): Point => [x + px * k, y + py * k]);
  const [fx, fy] = [60, 128], [bx, by] = [146, 138];
  const flame = at(fx, fy, 1.06, [[3, -36], [15, -18], [23, -3], [23, 12], [14, 27], [0, 32], [-14, 27], [-23, 12], [-22, -4], [-14, -17], [-8, -5], [1, -15]]), bolt = at(bx, by, 0.95, [[7, -30], [-19, 6], [-2, 5], [-8, 30], [19, -7], [2, -6]]);
  return [
    ...[[40, 34], [103, 30], [165, 44]].flatMap(([x, y]) => drawn(x!, y!, 25, 8)),
    ...lit(fx, fy, 58), face(flame, '#14b4f4'), face([flame[0]!, flame[1]!, flame[2]!, flame[3]!, flame[4]!, flame[5]!, at(fx, fy, 1.06, [[1, -15]])[0]!], '#0a8fea'), face(at(fx, fy, 1.06, [[2, -5], [11, 9], [9, 21], [0, 26], [-10, 21], [-11, 9]]), '#d5fbff'),
    ...lit(bx, by, 47), face([bolt[0]!, bolt[1]!, bolt[2]!, bolt[5]!], '#6df1ff'), face([bolt[2]!, bolt[3]!, bolt[4]!, bolt[5]!], '#14b4f4'),
  ];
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
const PIECES = {
  signal: { faces: signal() }, coin: { faces: coin(), mark: 'M100 96C97 86 90 81 81 81C70 81 62 87 62 96C62 118 102 106 102 132C102 142 94 149 81 149C70 149 62 143 59 134M81 70V160' },
  pad: { faces: pad() }, plane: { faces: plane() }, parcel: { faces: parcel() }, network: { faces: network() }, screen: { faces: screen() }, diamond: { faces: diamond() }, star: { faces: star(100, 100, 92) },
  bubble: { faces: bubble() }, horn: { faces: horn() }, board: { faces: board() }, cap: { faces: cap() }, soon: { faces: soon() }, shirt: { faces: shirt() }, drop: { faces: drop() }, heart: { faces: heart() }, gem: { faces: gem(100, 100, 94, 8) },
} satisfies Record<string, { faces: Face[]; mark?: string }>;
export type Piece = keyof typeof PIECES;

const svg = ({ faces, mark }: { faces: Face[]; mark?: string }) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">'
  // El trazo del mismo color tapa la rendija que deja el suavizado entre dos caras
  + `<g stroke-width=".5" stroke-linejoin="round">${faces.map((f) => (f.line ? `<path d="${f.d}" fill="none" stroke="${f.fill}" stroke-width="1.5"/>` : `<path d="${f.d}" fill="${f.fill}" stroke="${f.fill}"/>`)).join('')}</g>`
  + `${mark ? `<path d="${mark}" fill="none" stroke="#e6fdff" stroke-width="9" stroke-linejoin="bevel"/>` : ''}</svg>\n`;
export const FIGURES = Object.fromEntries(Object.entries(PIECES).map(([name, piece]) => [name, svg(piece)])) as Record<Piece, string>;
