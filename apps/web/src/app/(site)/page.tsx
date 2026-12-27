import { IconArrowRight, IconArrowUpRight, IconPlus, IconSearch } from '@tabler/icons-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Hero } from '@/components/site/hero';
import { Lines, type Line } from '@/components/site/lines';
import { H2, siteButton, Wrap } from '@/components/site/parts';
import { CourseFigure } from '@/components/site/pieces';
import { Sale } from '@/components/site/sale';
import { plain, sentenceCase, whatsappLink } from '@/lib/copy';
import { plural } from '@/lib/format';
import { getCategories, getCourses, getSite, sellable } from '@/lib/public-api';
import { courseMeta } from '@/lib/training';

// La portada se sirve ya hecha y se rehace, como mucho, cada 30 segundos
export const revalidate = 30;
export const metadata: Metadata = {
  title: { absolute: 'ATHENEA+ Distribuidores' }, alternates: { canonical: '/' },
  description: 'Telecomunicaciones, servicios digitales, financieros, juegos, turismo y tienda para quienes venden. Consulta por WhatsApp y capacítate gratis.',
};

/** Las demás preguntas se piden: quince seguidas hacen sentir que no se acaba. */
const FAQS_SHOWN = 6;
const SECTION = 'py-24 md:py-36';

const Question = ({ faq }: { faq: { question: string; answer: string } }) => (
  <details name="preguntas" className="border-t border-line">
    <summary className="flex items-start justify-between gap-6 py-5.5 font-display text-[1.25rem] leading-snug font-medium tracking-[-0.015em] text-ink transition-colors duration-200 hover:text-brand md:py-6.5 md:text-[1.375rem]">{plain(faq.question)}<IconPlus size={24} aria-hidden className="mt-0.5 shrink-0 text-muted" /></summary>
    <p className="max-w-[62ch] pr-10 pb-8 whitespace-pre-line text-pretty text-text">{plain(faq.answer)}</p>
  </details>
);

export default async function Home() {
  const [site, categories, courses] = await Promise.all([getSite(), getCategories(), getCourses()]);
  const { hero, contact, faqs, tools } = site;
  const featured = courses.filter((c) => c.lessons.length).slice(0, 4);
  const lines: Line[] = sellable(categories, tools.length > 0).map((c) => ({
    slug: c.slug, name: sentenceCase(c.name), detail: plural(c.productCount, 'opción', 'opciones'),
    inside: c.children.filter((child) => child.productCount > 0).map((child) => ({ slug: child.slug, name: sentenceCase(child.name) })),
  }));

  return (
    <>
      <Hero hero={hero} whatsapp={contact.whatsapp} />

      {hero.bannerUrl ? (
        <Wrap className="pt-10 md:pt-16">
          <picture>
            {hero.bannerMobileUrl ? <source media="(max-width: 47.99rem)" srcSet={hero.bannerMobileUrl} /> : null}
            <img src={hero.bannerUrl} alt="Anuncio de ATHENEA+" loading="lazy" decoding="async" className={`w-full rounded-2xl bg-ice object-cover md:aspect-[4/1] ${hero.bannerMobileUrl ? 'aspect-square' : 'aspect-[2/1]'}`} />
          </picture>
        </Wrap>
      ) : null}

      {lines.length ? (
        <section className={SECTION} aria-labelledby="lineas">
          <Wrap>
            <div className="mb-10 flex flex-wrap items-end justify-between gap-x-10 gap-y-6 md:mb-14">
              <H2 id="lineas" className="max-w-[16ch]">¿Qué quieres vender?</H2>
              <form action="/catalogo" role="search" className="relative w-full sm:w-80">
                <IconSearch size={20} aria-hidden className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
                <input type="search" name="q" required maxLength={80} aria-label="Buscar en el catálogo" placeholder="Buscar en el catálogo" className="h-12 w-full rounded-full border border-line-strong bg-white pr-5 pl-12 text-base text-ink transition-colors duration-200 hover:border-ink/40 focus-visible:border-brand" />
              </form>
            </div>
            <Lines lines={lines} />
          </Wrap>
        </section>
      ) : null}

      <section className="sale-room bg-ice py-24 md:py-32" aria-labelledby="como">
        <Wrap>
          <h2 id="como" className="font-display text-[clamp(2.5rem,1.4rem+4.6vw,3.5rem)] leading-none font-medium tracking-[-0.04em] text-balance lg:text-[min(5.2rem,(100vw-5rem)/14)] lg:whitespace-nowrap">La venta se cierra en WhatsApp</h2>
          <div className="mt-12 md:mt-16"><Sale /></div>
        </Wrap>
      </section>

      {featured.length ? (
        <section className="learn relative isolate overflow-hidden bg-azure pt-24 text-white lg:py-28" aria-labelledby="capacitaciones">
          <Wrap>
            <div className="max-w-[40rem]">
              <H2 id="capacitaciones" className="text-white">Aprende a vender, gratis</H2>
              <p className="mt-4 max-w-[46ch] text-lg text-pretty text-white/85">Videos y guías abiertos para todos los distribuidores, sin registro.</p>
            </div>
            <ul className="learn-list mt-12 border-b border-white/20 lg:w-[calc(66.666%-1.75rem)]">
              {featured.map((course) => (
                <li key={course.id} className="border-t border-white/20">
                  <Link href={`/capacitaciones/${course.slug}`} className="group block py-6">
                    <span className="block font-display text-[clamp(1.625rem,1.1rem+1.7vw,2.5rem)] leading-[1.06] font-medium tracking-[-0.03em] text-balance">{course.title}</span>
                    <span className="tnum mt-3 flex items-center gap-2 text-white/85">{courseMeta(course.lessons)}<IconArrowRight size={20} aria-hidden className="transition-transform duration-300 ease-out group-hover:translate-x-1.5" /></span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/capacitaciones" className={siteButton('white', 'mt-9')}>Ver todos los videos y guías</Link>
          </Wrap>
          <div aria-hidden className="learn-figures">{featured.map((course) => <CourseFigure key={course.id} course={course} className="learn-figure" />)}</div>
        </section>
      ) : null}

      {tools.length ? (
        <section id="gestiones" className={`scroll-mt-0 ${SECTION} ${faqs.length ? 'pb-0! md:pb-0!' : ''}`} aria-labelledby="titulo-gestiones">
          <Wrap>
            <div className="grid items-end gap-x-5 gap-y-4 lg:grid-cols-3">
              <H2 id="titulo-gestiones" className="lg:col-span-2">Centro de gestiones</H2>
              <p className="max-w-[36ch] text-pretty text-text">Formularios y trámites para quienes ya venden con ATHENEA+.</p>
            </div>
            <ul className="board mt-10 md:mt-14">
              {tools.map((tool, i) => (
                <li key={i} className="group relative flex min-h-40 flex-col p-6 lg:min-h-72 lg:p-7">
                  <h3 className="max-w-[20ch] font-display text-[1.375rem] leading-[1.15] font-medium tracking-[-0.02em] text-balance"><a href={tool.action.type === 'url' ? tool.action.url : whatsappLink(contact.whatsapp, tool.action.message)} target="_blank" rel="noopener" className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-4 focus-visible:after:outline-current">{sentenceCase(plain(tool.title))}</a></h3>
                  {tool.description ? <p className="mt-2.5 line-clamp-4 max-w-[34ch] text-pretty opacity-80">{plain(tool.description)}</p> : null}
                  <IconArrowUpRight size={26} aria-hidden className="mt-auto box-content self-end pt-5 transition-transform duration-300 ease-out group-hover:translate-x-1 group-hover:-translate-y-1" />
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
                  <summary className="inline-flex items-center gap-2 py-6 font-medium text-brand hover:text-ink">Ver las otras {faqs.length - FAQS_SHOWN} preguntas</summary>
                  {faqs.slice(FAQS_SHOWN).map((faq, i) => <Question key={i} faq={faq} />)}
                </details>
              ) : null}
            </div>
          </Wrap>
        </section>
      ) : null}
    </>
  );
}
