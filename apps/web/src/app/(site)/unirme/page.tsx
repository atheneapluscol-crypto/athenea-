import type { Metadata } from 'next';
import { Contact } from '@/components/site/channels';
import { Join } from '@/components/site/join';
import { PageHead, siteButton, Wrap } from '@/components/site/parts';
import { getCourses, getSite } from '@/lib/public-api';
import { joining, optional } from '@/lib/training';

export const revalidate = 21600;
export const metadata: Metadata = { title: 'Únete a ATHENEA+', alternates: { canonical: '/unirme' }, description: 'Empieza a vender con ATHENEA+: mira una capacitación corta y regístrate. Gratis.' };

/** Lo que hace quien quiere vender. Todo pasa en su navegador; aquí solo va qué capacitación es y qué se pregunta. */
export default async function JoinPage() {
  const [all, { legal }] = await Promise.all([getCourses(), getSite()]), course = joining(all);
  return course
    ? <Join course={course} privacy={legal.privacy} more={optional(all).some((c) => c.lessons.length)} />
    : (
      <>
        <PageHead title="Únete a ATHENEA+" description="Estamos preparando la capacitación con la que se empieza. Mientras tanto, escríbenos y te contamos cómo vender." />
        <Wrap className="pt-8 pb-24"><Contact message="Hola ATHENEA+, quiero empezar a vender." className={siteButton('ink')}>Escríbenos</Contact></Wrap>
      </>
    );
}
