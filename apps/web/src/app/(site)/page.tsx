import { IconPlus } from '@tabler/icons-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Founder } from '@/components/site/founder';
import { Glyph } from '@/components/site/glyphs';
import { Dust, Hero } from '@/components/site/hero';
import { NextLive } from '@/components/site/live';
import { Lines, type Line } from '@/components/site/lines';
import { Arrow, Foot, H2, Search, siteButton, Wrap } from '@/components/site/parts';
import { CourseFigure } from '@/components/site/pieces';
import { Sale } from '@/components/site/sale';
import { plain, sentenceCase } from '@/lib/copy';
import { plural } from '@/lib/format';
import { picture } from '@/lib/picture';
import { Contact } from '@/components/site/channels';
import { getCategories, getCourses, getLive, getSite, opening, sellable } from '@/lib/public-api';
import { courseMeta, joining, optional } from '@/lib/training';

// Se sirve ya hecha. Si el dueño guarda algo, la API avisa y se rehace al instante; si no, cada seis horas. Igual en todas las páginas
export const revalidate = 21600;
export const metadata: Metadata = {
  title: { absolute: 'ATHENEA' }, alternates: { canonical: '/' },
  description: 'Telecomunicaciones, servicios digitales, financieros, juegos, turismo y tienda para quienes venden. Consulta por chat y capacítate gratis.',
};

/** Las demás preguntas se piden: quince seguidas hacen sentir que no se acaba. */
const FAQS_SHOWN = 6;
const SECTION = 'py-24 md:py-32';
/** Del título a lo suyo, la misma distancia en todas. */
const BODY = 'mt-10 md:mt-14';

const TOOL = 'after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-4 focus-visible:after:outline-current';

const Question = ({ faq }: { faq: { question: string; answer: string } }) => (
  <details name="preguntas" className="border-t border-line">
    <summary className="flex items-start justify-between gap-6 py-5.5 font-display text-item text-ink transition-colors duration-200 hover:text-brand md:py-6">{plain(faq.question)}<IconPlus size={20} aria-hidden className="h-[1lh] shrink-0 text-muted" /></summary>
    <p className="max-w-[62ch] pr-10 pb-8 whitespace-pre-line text-pretty text-text">{plain(faq.answer)}</p>
  </details>
);

export default async function Home() {
  const [site, categories, courses, sessions] = await Promise.all([getSite(), getCategories(), getCourses(), getLive()]);
  const { hero, faqs, tools, soon } = site;
  const featured = optional(courses).filter((c) => c.lessons.length).slice(0, 4), join = joining(courses);
  const lines: Line[] = sellable(categories, tools.length > 0).map((c) => ({
    slug: c.slug, name: sentenceCase(c.name), detail: opening(c) ? 'Subiendo productos' : plural(c.productCount, 'opción', 'opciones'),
    // Si ya hay qué vender, se nombran las secciones que lo tienen; si no, todas las que vienen
    inside: c.children.filter((child) => child.productCount || !c.productCount).map((child) => ({ slug: child.slug, name: sentenceCase(child.name) })),
  }));

  const invite = (
    <section className="after-hero relative isolate text-mist" aria-labelledby="unirse">
      <Dust />
      <Wrap className="py-16 md:py-20">
        <H2 id="unirse" className="max-w-[14ch] text-white">Empieza a vender con ATHENEA+</H2>
        <p className="mt-4 max-w-[40ch] text-lead text-pretty md:mt-5">{join ? 'Mira una capacitación corta y regístrate. Con eso ya puedes empezar.' : 'Cualquiera puede vender con nosotros. Te contamos cómo se empieza.'}</p>
        <Link href="/unirme" className={siteButton('cyan', 'group mt-8')}>Unirme<Arrow /></Link>
      </Wrap>
      <span className="after-hero-figure pointer-events-none absolute right-5 bottom-12 -z-1 w-28 md:top-1/2 md:right-[max(2.5rem,calc(50%-34rem))] md:bottom-auto md:w-80 md:-translate-y-1/2"><span className="hv-float block"><Glyph piece="network" className="w-full" /></span></span>
    </section>
  );
  const learn = featured.length ? (
    <section className="learn relative isolate overflow-hidden bg-azure pt-24 text-white lg:pb-32 md:pt-32" aria-labelledby="capacitaciones">
      <Wrap>
        <H2 id="capacitaciones" className="text-white">Aprende a vender, gratis</H2>
        <p className="mt-4 max-w-[52ch] text-lead text-pretty text-white/85 md:mt-5">Sesiones en línea, videos y guías para quienes ya hacen parte de ATHENEA+.</p>
        <NextLive sessions={sessions} made={Date.now()} />
        <ul className={`learn-list ${BODY} border-b border-white/20 lg:w-[calc(66.666%-1.75rem)]`}>
          {featured.map((course) => (
            <li key={course.id} className="border-t border-white/20">
              <Link href={`/capacitaciones/${course.slug}`} className="group block py-6">
                <span className="flex justify-between gap-6 font-display text-piece"><span className="text-balance">{course.title}</span><Arrow className="h-[1lh]" /></span>
                <span className="tnum mt-2 block text-white/85">{courseMeta(course.lessons)}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/capacitaciones" className={siteButton('white', 'group mt-9')}>Ver todas las capacitaciones<Arrow /></Link>
      </Wrap>
      <div aria-hidden className="learn-figures">{featured.map((course) => <CourseFigure key={course.id} course={course} className="learn-figure" />)}</div>
    </section>
  ) : null;

  return (
    <>
      <Hero hero={hero} lines={lines} />

      {/* Pegada a la portada, que sigue de largo en ella. Siempre está, haya o no capacitación publicada y también para quien ya se registró: hay quien registra gente en persona, desde su propio celular */}
      {invite}

      {hero.bannerUrl ? (
        <Wrap className="pt-10 md:pt-16">
          <picture>
            {hero.bannerMobileUrl ? <source media="(max-width: 47.99rem)" sizes="100vw" srcSet={picture(hero.bannerMobileUrl, '100vw').srcSet ?? hero.bannerMobileUrl} /> : null}
            <img {...picture(hero.bannerUrl, '(min-width: 78rem) 73rem, 100vw')} alt="Anuncio de ATHENEA+" loading="lazy" decoding="async" className={`w-full rounded-2xl bg-ice object-cover md:aspect-[4/1] ${hero.bannerMobileUrl ? 'aspect-square' : 'aspect-[2/1]'}`} />
          </picture>
        </Wrap>
      ) : null}

      {lines.length ? (
        <section className={SECTION} aria-labelledby="lineas">
          <Wrap>
            <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
              <H2 id="lineas" className="max-w-[16ch]">¿Qué quieres vender?</H2>
              <Search action="/buscar" className="sm:w-80" required label="Buscar en el catálogo" placeholder="Buscar en el catálogo" />
            </div>
            <div className={BODY}><Lines lines={lines} soon={soon} /></div>
          </Wrap>
        </section>
      ) : null}

      <section className={`sale-room bg-ice ${SECTION}`} aria-labelledby="como">
        <Wrap>
          <H2 id="como">La venta se cierra por chat</H2>
          <div className={BODY}><Sale /></div>
        </Wrap>
      </section>

      {/* Lo que se abre al registrarse */}
      <div className="members">{learn}</div>

      {tools.length ? (
        <section id="gestiones" className={`scroll-mt-0 ${SECTION} ${faqs.length ? 'pb-0! md:pb-0!' : ''}`} aria-labelledby="titulo-gestiones">
          <Wrap>
            <H2 id="titulo-gestiones">Centro de gestiones</H2>
            <p className="mt-4 max-w-[52ch] text-lead text-pretty text-text md:mt-5">Formularios y trámites para quienes ya venden con ATHENEA+. Si vas a presentar a alguien, ve a <Link href="/referidos" className="font-medium text-brand underline underline-offset-3 hover:text-ink">Referidos</Link>.</p>
            <ul className={`board ${BODY}`}>
              {tools.map((tool, i) => (
                <li key={i} className="group relative flex min-h-44 flex-col p-6 lg:min-h-72 lg:p-8">
                  <h3 className="max-w-[20ch] font-display text-item text-balance">
                    {tool.action.type === 'url'
                      ? <a href={tool.action.url} target="_blank" rel="noopener" className={TOOL}>{sentenceCase(plain(tool.title))}</a>
                      : <Contact bare message={tool.action.message} className={`${TOOL} text-left`}>{sentenceCase(plain(tool.title))}</Contact>}
                  </h3>
                  {tool.description ? <p className="mt-3 line-clamp-4 max-w-[34ch] text-pretty opacity-80">{plain(tool.description)}</p> : null}
                  <Foot out={tool.action.type === 'url'}>{{ url: 'Llenar formulario', whatsapp: 'Abrir chat de soporte' }[tool.action.type]}</Foot>
                </li>
              ))}
            </ul>
          </Wrap>
        </section>
      ) : null}

      {faqs.length ? (
        <section id="preguntas" className={SECTION} aria-labelledby="titulo-preguntas">
          <Wrap className="grid gap-x-5 gap-y-10 lg:grid-cols-3">
            <H2 id="titulo-preguntas" className="max-w-[10ch] self-start lg:sticky lg:top-28">Preguntas frecuentes</H2>
            <div className="faq border-b border-line lg:col-span-2">
              {faqs.slice(0, FAQS_SHOWN).map((faq, i) => <Question key={i} faq={faq} />)}
              {faqs.length > FAQS_SHOWN ? (
                <details className="faq-more border-t border-line">
                  <summary className="flex items-center justify-between gap-6 py-5.5 font-medium text-brand transition-colors duration-200 hover:text-ink md:py-6">Ver las otras {faqs.length - FAQS_SHOWN} preguntas<IconPlus size={20} aria-hidden className="shrink-0" /></summary>
                  {faqs.slice(FAQS_SHOWN).map((faq, i) => <Question key={i} faq={faq} />)}
                </details>
              ) : null}
            </div>
          </Wrap>
        </section>
      ) : null}

      <Founder />
    </>
  );
}
