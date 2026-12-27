import type { Metadata } from 'next';
import { CourseRow } from '@/components/site/course-row';
import { PageHead, siteButton, Wrap } from '@/components/site/parts';
import { whatsappLink } from '@/lib/copy';
import { getCourses, getSite } from '@/lib/public-api';

export const revalidate = 30;
export const metadata: Metadata = { title: 'Capacitaciones', alternates: { canonical: '/capacitaciones' }, description: 'Capacitaciones gratuitas para aprender a vender los productos de ATHENEA+.' };

export default async function CoursesPage() {
  const [courses, { contact }] = await Promise.all([getCourses(), getSite()]);
  return (
    <>
      <PageHead title="Capacitaciones" description="Gratis y sin registro. Entra a la que necesites y avanza a tu ritmo." />
      <Wrap className="py-12 md:py-16">
        {courses.length ? <ul className="border-b border-line">{courses.map((c) => <CourseRow key={c.id} course={c} />)}</ul> : (
          <div className="py-12 text-center"><p className="font-display text-2xl font-medium tracking-[-0.02em] text-ink">Estamos preparando las capacitaciones</p><a href={whatsappLink(contact.whatsapp, 'Hola ATHENEA+, quiero capacitarme para vender.')} target="_blank" rel="noopener" className={siteButton('ink', 'mt-7')}>Pedir una por WhatsApp</a></div>
        )}
      </Wrap>
    </>
  );
}
