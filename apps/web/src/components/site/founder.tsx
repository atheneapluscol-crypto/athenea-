import { H2, Wrap } from './parts';

/** El marco, inclinado como el trazo de la "A" del logo. En unidades de 1 para recortar la foto, y en puntos para dibujar su borde. */
const W = 968, H = 1138, SLANT = 273, ROUND = 76;
type Point = [number, number];
function frame(sx = 1, sy = 1): string {
  const corners: Point[] = [[SLANT, 0], [W, 0], [W - SLANT, H], [0, H]], at = (x: number, y: number) => `${+(x * sx).toFixed(4)} ${+(y * sy).toFixed(4)}`;
  const toward = (a: Point, b: Point) => { const k = ROUND / Math.hypot(b[0] - a[0], b[1] - a[1]); return at(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k); };
  return `${corners.map((c, i) => `${i ? 'L' : 'M'}${toward(c, corners.at(i - 1)!)}Q${at(...c)} ${toward(c, corners[(i + 1) % 4]!)}`).join('')}Z`;
}
const EDGE = frame(), CLIP = frame(1 / W, 1 / H);

/** Quién está detrás: su foto en un marco de luz y él hablando. Las palabras son las que escribió para la página, sin cambiarlas. */
export function Founder() {
  return (
    <section id="nosotros" className="tile-night founder-room scroll-mt-0 overflow-clip bg-night text-mist" aria-labelledby="titulo-nosotros">
      <Wrap className="grid gap-x-20 pt-24 pb-6 md:pt-32 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="founder relative mx-auto w-full max-w-[22rem] lg:row-span-2 lg:max-w-[28rem] lg:self-center">
          <svg viewBox={`0 0 ${W} ${H}`} aria-hidden className="absolute inset-0 size-full overflow-visible">
            <defs>
              <clipPath id="marco" clipPathUnits="objectBoundingBox"><path d={CLIP} /></clipPath>
              <linearGradient id="marco-luz" x1="1" y1="0" x2="0" y2="1"><stop stopColor="#1fe0f8" /><stop offset="0.35" stopColor="#0073e5" /><stop offset="0.7" stopColor="#0a4f9e" /><stop offset="1" stopColor="#1fe0f8" /></linearGradient>
              <linearGradient id="marco-fondo" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#0a4f9e" stopOpacity="0.75" /><stop offset="1" stopColor="#0a4f9e" stopOpacity="0" /></linearGradient>
            </defs>
            <path d={EDGE} transform="translate(-74 96) scale(0.93)" fill="url(#marco-fondo)" stroke="#0073e5" strokeOpacity="0.45" strokeWidth="2" className="founder-back" />
          </svg>
          <img src="/brand/fundador-saco-1040.webp" srcSet="/brand/fundador-saco-560.webp 560w, /brand/fundador-saco-1040.webp 1040w" sizes="(min-width: 64rem) 28rem, 22rem" width={W} height={H} alt="Harold Andrés Ruiz Silva" loading="lazy" decoding="async" className="relative h-auto w-full" style={{ clipPath: 'url(#marco)' }} />
          <svg viewBox={`0 0 ${W} ${H}`} aria-hidden className="absolute inset-0 size-full overflow-visible"><path d={EDGE} pathLength={1} fill="none" stroke="url(#marco-luz)" strokeWidth="7" className="founder-edge" /></svg>
        </div>
        {/* En el celular, quién es va pegado a su foto; en el computador, bajo la frase */}
        <div className="mx-auto mt-8 grid w-full max-w-[22rem] gap-x-10 gap-y-5 lg:col-start-2 lg:row-start-2 lg:mt-12 lg:max-w-none lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:self-start lg:border-t lg:border-white/20 lg:pt-6">
          <div>
            <p className="font-display text-item text-balance text-white">Harold Andrés Ruiz Silva</p>
            <p className="mt-1">Fundador y director</p>
          </div>
          <p className="text-pretty">ATHENEA PLUS by HARS Group nace con la intención de construir soluciones empresariales, impulsar nuevas oportunidades y desarrollar proyectos que conecten tecnología, innovación y personas.</p>
        </div>
        <div className="max-lg:mt-16 lg:col-start-2 lg:row-start-1 lg:self-end">
          <H2 id="titulo-nosotros" className="max-w-[17ch] text-balance text-white">Una visión que se convierte en oportunidades</H2>
          <blockquote className="mt-8 max-w-[38ch] font-display text-piece text-balance text-white md:mt-10">
            <p className="-indent-[0.45em]">“Mi compromiso es liderar el crecimiento de la compañía, construir alianzas estratégicas y trabajar continuamente en nuevas oportunidades que generen valor para nuestros clientes y aliados.”</p>
          </blockquote>
        </div>
      </Wrap>
    </section>
  );
}
