import { Glyph, type Piece } from './glyphs';
import { H2, Wrap } from './parts';

const VALUES: [Piece, string][] = [['rocket', 'Innovación y tecnología'], ['network', 'Alianzas estratégicas'], ['bars', 'Crecimiento sostenible']];

/** El marco, inclinado como el trazo de la "A" del logo. En unidades de 1 para recortar la foto, y en puntos para dibujar su borde. */
const W = 968, H = 1138, SLANT = 273, ROUND = 76;
type Point = [number, number];
function frame(sx = 1, sy = 1): string {
  const corners: Point[] = [[SLANT, 0], [W, 0], [W - SLANT, H], [0, H]], at = (x: number, y: number) => `${+(x * sx).toFixed(4)} ${+(y * sy).toFixed(4)}`;
  const toward = (a: Point, b: Point) => { const k = ROUND / Math.hypot(b[0] - a[0], b[1] - a[1]); return at(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k); };
  return `${corners.map((c, i) => `${i ? 'L' : 'M'}${toward(c, corners.at(i - 1)!)}Q${at(...c)} ${toward(c, corners[(i + 1) % 4]!)}`).join('')}Z`;
}
const EDGE = frame(), CLIP = frame(1 / W, 1 / H);

/** Quién está detrás, según la idea del fundador: su foto en un marco de luz, lo que busca la empresa y su frase. Los textos son suyos. */
export function Founder() {
  return (
    <section id="nosotros" className="tile-night founder-room scroll-mt-0 overflow-clip bg-night text-mist" aria-labelledby="titulo-nosotros">
      <Wrap className="grid items-center gap-x-20 gap-y-14 pt-24 pb-6 md:pt-32 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="founder relative mx-auto w-full max-w-[24rem] max-lg:max-w-[19rem]">
          <svg viewBox={`0 0 ${W} ${H}`} aria-hidden className="absolute inset-0 size-full overflow-visible">
            <defs>
              <clipPath id="marco" clipPathUnits="objectBoundingBox"><path d={CLIP} /></clipPath>
              <linearGradient id="marco-luz" x1="1" y1="0" x2="0" y2="1"><stop stopColor="#1fe0f8" /><stop offset="0.35" stopColor="#0073e5" /><stop offset="0.7" stopColor="#0a4f9e" /><stop offset="1" stopColor="#1fe0f8" /></linearGradient>
              <linearGradient id="marco-fondo" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#0a4f9e" stopOpacity="0.75" /><stop offset="1" stopColor="#0a4f9e" stopOpacity="0" /></linearGradient>
            </defs>
            <path d={EDGE} transform="translate(-74 96) scale(0.93)" fill="url(#marco-fondo)" stroke="#0073e5" strokeOpacity="0.45" strokeWidth="2" className="founder-back" />
          </svg>
          <img src="/brand/fundador-retrato-968.webp" srcSet="/brand/fundador-retrato-512.webp 512w, /brand/fundador-retrato-968.webp 968w" sizes="(min-width: 64rem) 24rem, 19rem" width={W} height={H} alt="Harold Andrés Ruiz Silva" loading="lazy" decoding="async" className="relative h-auto w-full" style={{ clipPath: 'url(#marco)' }} />
          <svg viewBox={`0 0 ${W} ${H}`} aria-hidden className="absolute inset-0 size-full overflow-visible"><path d={EDGE} pathLength={1} fill="none" stroke="url(#marco-luz)" strokeWidth="7" className="founder-edge" /></svg>
        </div>
        <div>
          <H2 id="titulo-nosotros" className="max-w-[16ch] text-balance text-white">Una visión que se convierte en <span className="text-cyan">oportunidades</span></H2>
          <div className="mt-7 border-l-2 border-cyan pl-5">
            <p className="font-display text-item text-white">Harold Andrés Ruiz Silva</p>
            <p className="mt-0.5">Fundador y director de ATHENEA PLUS by HARS GROUP</p>
          </div>
          <p className="mt-7 max-w-[58ch] text-pretty">ATHENEA+ representa una visión empresarial orientada a conectar personas, tecnología y oportunidades. Un proyecto que nace con la convicción de desarrollar soluciones innovadoras, construir alianzas estratégicas y abrir nuevos caminos de crecimiento.</p>
          <ul className="mt-9 grid grid-cols-3 gap-x-3 sm:gap-x-6">
            {VALUES.map(([piece, name]) => <li key={piece} className="flex gap-3 leading-snug font-medium text-white max-sm:flex-col max-sm:text-sm sm:items-center sm:gap-3.5"><Glyph piece={piece} className="size-10 shrink-0" /><span className="max-w-[12ch]">{name}</span></li>)}
          </ul>
          <blockquote className="founder-quote relative mt-10 w-fit py-5 pr-12 pl-7 font-display text-item text-balance text-white"><p>“Construimos hoy las oportunidades del mañana”</p></blockquote>
        </div>
      </Wrap>
    </section>
  );
}
