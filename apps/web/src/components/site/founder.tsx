import { H2, Wrap } from './parts';

/**
 * Quién está detrás. La foto va recortada y con la luz de la página, y se apaga hacia abajo: por eso su nombre va ahí
 * y la sección sigue de largo hasta el pie, sin marcos ni cortes. Los textos los escribió el fundador.
 */
export function Founder() {
  return (
    <section id="nosotros" className="tile-night scene founder scroll-mt-0 overflow-clip bg-night text-mist" aria-labelledby="titulo-nosotros">
      <Wrap className="grid gap-x-16 pt-20 md:pt-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:grid-rows-[1fr_auto_1.2fr]">
        <H2 id="titulo-nosotros" className="text-white lg:row-start-1 lg:self-end">Nuestro fundador</H2>
        <figure className="relative mx-auto mt-6 w-full max-w-[23rem] text-center lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:mt-0 lg:max-w-none">
          <span aria-hidden className="founder-light" />
          <img src="/brand/fundador-1024.webp" srcSet="/brand/fundador-560.webp 560w, /brand/fundador-1024.webp 1024w" sizes="(min-width: 64rem) 30rem, 23rem" width={1024} height={1122} alt="Retrato de Harold Andres Ruiz Silva" loading="lazy" decoding="async" className="founder-photo relative h-auto w-full" />
          <figcaption className="relative -mt-7 lg:-mt-9">
            <span className="block font-display text-item text-white">Harold Andres Ruiz Silva</span>
            <span className="mt-1 block text-balance">Fundador y director de ATHENEA PLUS by HARS Group</span>
          </figcaption>
        </figure>
        <div className="mt-10 max-w-[54ch] space-y-5 text-pretty lg:row-start-2 lg:mt-6">
          <p className="text-lead text-white">Detrás de cada proyecto hay una visión, una idea y el compromiso de convertirla en realidad.</p>
          <p>ATHENEA PLUS by HARS Group nace con la intención de construir soluciones empresariales, impulsar nuevas oportunidades y desarrollar proyectos que conecten tecnología, innovación y personas.</p>
          <p>Como fundador, mi compromiso es liderar el crecimiento de la compañía, construir alianzas estratégicas y trabajar continuamente en nuevas oportunidades que generen valor para nuestros clientes y aliados.</p>
        </div>
      </Wrap>
    </section>
  );
}
