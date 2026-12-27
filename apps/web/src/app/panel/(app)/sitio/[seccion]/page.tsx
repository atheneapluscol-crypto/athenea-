'use client';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { SITE_FORMS } from '@/components/site-forms';
import { Empty, Failed, LinkButton, PageHeader, Skeleton, cx } from '@/components/ui';
import { useSite } from '@/lib/hooks';

const SECTIONS = [['portada', 'Portada'], ['anuncio', 'Barra de anuncios'], ['contacto', 'Contacto y horario'], ['preguntas', 'Preguntas'], ['gestiones', 'Centro de gestiones'], ['legales', 'Textos legales']] as const;

export default function SiteContent() {
  const { seccion } = useParams<{ seccion: string }>();
  const { data, error, refetch } = useSite();
  const Form = SITE_FORMS[seccion];
  return (
    <>
      <PageHeader title="Página web" description="Lo que guardes se ve en la página en menos de un minuto." />
      <nav aria-label="Secciones de la página" className="mb-7 flex gap-5 overflow-x-auto border-b border-line [scrollbar-width:none]">
        {SECTIONS.map(([slug, label]) => <Link key={slug} href={`/panel/sitio/${slug}`} aria-current={slug === seccion ? 'page' : undefined} className={cx('-mb-px border-b-2 pb-2.5 font-medium whitespace-nowrap -outline-offset-2 transition-colors duration-150', slug === seccion ? 'border-brand text-ink' : 'border-transparent text-muted hover:text-ink')}>{label}</Link>)}
      </nav>
      {!Form ? <Empty title="Esa sección no existe" action={<LinkButton href="/panel/sitio/portada">Ir a la portada</LinkButton>} /> : error ? <Failed error={error} retry={() => void refetch()} /> : data ? <Form key={seccion} site={data} /> : <Skeleton className="h-72" />}
    </>
  );
}
