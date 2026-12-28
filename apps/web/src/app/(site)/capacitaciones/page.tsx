import { IconArrowDown } from '@tabler/icons-react';
import type { Metadata } from 'next';
import { Contact } from '@/components/site/channels';
import { Library } from '@/components/site/library';
import { Live } from '@/components/site/live';
import { JoinGate, Members } from '@/components/site/members';
import { PageHead, siteButton, Wrap } from '@/components/site/parts';
import { getCourses, getLive } from '@/lib/public-api';
import { joining, optional } from '@/lib/training';

export const revalidate = 21600;
export const metadata: Metadata = { title: 'Capacitaciones', alternates: { canonical: '/capacitaciones' }, description: 'Sesiones en línea, videos y guías gratis para aprender a vender los productos de ATHENEA+.' };

export default async function CoursesPage() {
  const [all, sessions] = await Promise.all([getCourses(), getLive()]);
  // La inicial también queda ahí para quien ya la hizo, después de las demás
  const join = joining(all), courses = [...optional(all), ...(join ? [join] : [])];
  const library = courses.some((c) => c.lessons.length), live = sessions.length > 0;
  const content = (
    <Wrap className="pt-8 pb-16 md:pt-10 md:pb-24">
      {live && library ? <p className="mb-8"><a href="#videos" className={siteButton('outline')}>Ir a videos y guías<IconArrowDown size={20} aria-hidden /></a></p> : null}
      <Live sessions={sessions} made={Date.now()} />
      {library ? <Library courses={courses} /> : (
        <div className="py-12 text-center"><p className="font-display text-piece text-ink">Estamos preparando los videos y las guías</p><Contact message="Hola ATHENEA+, quiero capacitarme para vender." className={siteButton('ink', 'mt-7')}>Pedir una por chat</Contact></div>
      )}
    </Wrap>
  );
  return (
    <>
      <PageHead title="Capacitaciones" description={`${live ? 'Sesiones en vivo con el equipo de ATHENEA+, videos y guías.' : 'Videos y guías para vender mejor.'} Opcionales y gratis${join ? ', para quienes ya hacen parte' : ''}.`} />
      {join ? <Members otherwise={<JoinGate />}>{content}</Members> : content}
    </>
  );
}
