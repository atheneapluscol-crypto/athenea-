import { H2, Wrap } from './parts';

/** Quién está detrás. La foto es una fotografía: con su fondo de estudio y enmarcada como las demás, sin recortes ni luces. Los textos los escribió el fundador. */
export function Founder() {
  return (
    <section id="nosotros" className="scroll-mt-0 bg-ice py-24 md:py-32" aria-labelledby="titulo-nosotros">
      <Wrap className="grid items-center gap-x-5 gap-y-10 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-cols-3">
        <figure className="founder max-md:order-last">
          <img src="/brand/retrato-872.webp" srcSet="/brand/retrato-440.webp 440w, /brand/retrato-872.webp 872w" sizes="(min-width: 64rem) 24rem, (min-width: 48rem) 40vw, 100vw" width={872} height={1090} alt="Harold Andres Ruiz Silva, de camisa blanca y corbata azul" loading="lazy" decoding="async" className="h-auto w-full rounded-3xl" />
          <figcaption className="mt-5">
            <span className="block font-display text-item text-ink">Harold Andres Ruiz Silva</span>
            <span className="mt-1 block text-balance">Fundador y director de ATHENEA PLUS by HARS Group</span>
          </figcaption>
        </figure>
        <div className="md:pl-10 lg:col-span-2 lg:pl-20">
          <H2 id="titulo-nosotros">Nuestro fundador</H2>
          <div className="mt-6 max-w-[58ch] space-y-5 text-pretty md:mt-8">
            <p className="text-lead text-ink">Detrás de cada proyecto hay una visión, una idea y el compromiso de convertirla en realidad.</p>
            <p>ATHENEA PLUS by HARS Group nace con la intención de construir soluciones empresariales, impulsar nuevas oportunidades y desarrollar proyectos que conecten tecnología, innovación y personas.</p>
            <p>Como fundador, mi compromiso es liderar el crecimiento de la compañía, construir alianzas estratégicas y trabajar continuamente en nuevas oportunidades que generen valor para nuestros clientes y aliados.</p>
          </div>
        </div>
      </Wrap>
    </section>
  );
}
