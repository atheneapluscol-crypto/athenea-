import { IconArrowUpRight, IconPlus, IconSearch } from '@tabler/icons-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Chat } from '@/components/site/chat';
import { CourseRow } from '@/components/site/course-row';
import { Hero } from '@/components/site/hero';
import { Lines, type Line } from '@/components/site/lines';
import { H2, siteButton, Wrap } from '@/components/site/parts';
import { plain, sentenceCase, whatsappLink } from '@/lib/copy';
import { plural } from '@/lib/format';
import { getCategories, getCourses, getSite } from '@/lib/public-api';

// La portada se sirve ya hecha y se rehace, como mucho, cada 30 segundos
export const revalidate = 30;
export const metadata: Metadata = {
  title: { absolute: 'ATHENEA+ Distribuidores' }, alternates: { canonical: '/' },
  description: 'Telecomunicaciones, servicios digitales, financieros, juegos, turismo y tienda para quienes venden. Consulta por WhatsApp y capacítate gratis.',
};

const STEPS = [
  { title: 'Elige qué vas a ofrecer', text: 'Busca en el catálogo. No necesitas cuenta ni contraseña.' },
  { title: 'Consulta por WhatsApp', text: 'Un botón abre el chat con el producto y un código. Así sabemos de qué hablas desde el primer mensaje.' },
  { title: 'Cierra con tu cliente', text: 'Confirmamos precio y disponibilidad en el chat, y la venta queda lista ahí mismo.' },
];

export default async function Home() {
  const [site, categories, courses] = await Promise.all([getSite(), getCategories(), getCourses()]);
  const { hero, contact, faqs, tools } = site;
  // Una línea sin productos llevaría a una página vacía. El centro de gestiones no es algo que se venda: tiene su sección
  const lines: Line[] = categories.filter((c) => c.productCount > 0 && !(tools.length && c.slug === 'centro-de-gestiones')).map((c) => {
    const inside = c.children.filter((child) => child.productCount > 0);
    return { slug: c.slug, name: sentenceCase(c.name), imageUrl: c.imageUrl, detail: inside.length > 1 ? inside.map((child) => sentenceCase(child.name)).join(', ') : plural(c.productCount, 'opción', 'opciones') };
  });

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
        <section className="py-20 md:py-28" aria-labelledby="lineas">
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

      <section className="bg-ice py-20 md:py-28" aria-labelledby="como">
        <Wrap className="grid items-center gap-x-20 gap-y-14 lg:grid-cols-2">
          <div>
            <H2 id="como" className="max-w-[15ch]">La venta se cierra en WhatsApp</H2>
            <ol className="mt-10 space-y-8">
              {STEPS.map((step) => <li key={step.title}><h3 className="font-display text-xl font-medium tracking-[-0.015em]">{step.title}</h3><p className="mt-1.5 max-w-[48ch] text-pretty text-text">{step.text}</p></li>)}
            </ol>
          </div>
          <Chat />
        </Wrap>
      </section>

      {courses.length ? (
        <section className="bg-azure py-20 text-white md:py-28" aria-labelledby="capacitaciones">
          <Wrap className="grid gap-x-20 gap-y-12 lg:grid-cols-[1fr_1.35fr]">
            <div>
              <H2 id="capacitaciones" className="max-w-[12ch] text-white">Aprende a vender, gratis</H2>
              <p className="mt-5 max-w-[42ch] text-pretty text-white/85">Capacitaciones abiertas para todos los distribuidores, sin registro.</p>
              {courses.length > 3 ? <Link href="/capacitaciones" className={siteButton('white', 'mt-8')}>Ver las {courses.length}</Link> : null}
            </div>
            <ul className="border-b border-white/20">{courses.slice(0, 3).map((course) => <CourseRow key={course.id} course={course} dark />)}</ul>
          </Wrap>
        </section>
      ) : null}

      {tools.length ? (
        <section className="pt-20 md:pt-28" aria-labelledby="gestiones">
          <Wrap>
            <H2 id="gestiones">Centro de gestiones</H2>
            <p className="mt-4 max-w-[56ch] text-pretty text-text">Formularios y trámites para quienes ya venden con ATHENEA+.</p>
            <ul className="mt-10 grid gap-x-12 border-b border-line md:grid-cols-2">
              {tools.map((tool, i) => (
                <li key={i} className="border-t border-line">
                  <a href={tool.action.type === 'url' ? tool.action.url : whatsappLink(contact.whatsapp, tool.action.message)} target="_blank" rel="noopener" className="group flex h-full items-start justify-between gap-5 py-5">
                    <span><span className="block text-lg font-medium text-ink group-hover:text-brand">{sentenceCase(plain(tool.title))}</span>{tool.description ? <span className="mt-1 line-clamp-3 max-w-[52ch] text-muted">{plain(tool.description)}</span> : null}</span>
                    <IconArrowUpRight size={22} aria-hidden className="mt-0.5 shrink-0 text-muted transition-transform duration-300 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand" />
                  </a>
                </li>
              ))}
            </ul>
          </Wrap>
        </section>
      ) : null}

      {faqs.length ? (
        <section id="preguntas" className="py-20 md:py-28" aria-labelledby="titulo-preguntas">
          <Wrap className="grid gap-x-20 gap-y-10 lg:grid-cols-[1fr_1.9fr]">
            <H2 id="titulo-preguntas" className="self-start lg:sticky lg:top-24">Preguntas frecuentes</H2>
            <div className="faq border-b border-line">
              {faqs.map((faq, i) => (
                <details key={i} name="preguntas" className="border-t border-line">
                  <summary className="flex items-start justify-between gap-6 py-5 text-lg leading-snug font-medium text-ink transition-colors duration-200 hover:text-brand">{plain(faq.question)}<IconPlus size={22} aria-hidden className="mt-0.5 shrink-0 text-muted" /></summary>
                  <p className="max-w-[65ch] pr-10 pb-6 whitespace-pre-line text-pretty text-text">{plain(faq.answer)}</p>
                </details>
              ))}
            </div>
          </Wrap>
        </section>
      ) : null}
    </>
  );
}
