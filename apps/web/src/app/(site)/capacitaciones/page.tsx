import { IconBrandWhatsapp } from '@tabler/icons-react';
import type { Metadata } from 'next';
import { Library } from '@/components/site/library';
import { Live } from '@/components/site/live';
import { PageHead, siteButton, Wrap } from '@/components/site/parts';
import { whatsappLink } from '@/lib/copy';
import { getCourses, getLive, getSite } from '@/lib/public-api';

export const revalidate = 300;
export const metadata: Metadata = { title: 'Capacitaciones', alternates: { canonical: '/capacitaciones' }, description: 'Sesiones en línea, videos y guías gratis para aprender a vender los productos de ATHENEA+.' };

export default async function CoursesPage() {
  const [courses, sessions, { contact }] = await Promise.all([getCourses(), getLive(), getSite()]);
  return (
    <>
      <PageHead title="Capacitaciones" description="Sesiones en línea, videos y guías para vender mejor. Gratis y sin registro." />
      <Wrap className="pt-10 pb-16 md:pt-14 md:pb-24">
        <Live sessions={sessions} made={Date.now()} />
        {courses.some((c) => c.lessons.length) ? <Library courses={courses} /> : (
          <div className="py-12 text-center"><p className="font-display text-piece text-ink">Estamos preparando los videos y las guías</p><a href={whatsappLink(contact.whatsapp, 'Hola ATHENEA+, quiero capacitarme para vender.')} target="_blank" rel="noopener" className={siteButton('ink', 'mt-7')}><IconBrandWhatsapp size={20} aria-hidden />Pedir una por WhatsApp</a></div>
        )}
      </Wrap>
    </>
  );
}
