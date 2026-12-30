'use client';
import { IconChevronRight } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import type { Order } from '@/lib/types';
import type { Block, Page } from '@athenea/contracts';
import Link from 'next/link';
import { Empty, Failed, Frame, LinkButton, PageHeader, Skeleton } from '@/components/ui';
import { orderSummary } from '@/components/labels';
import { Business } from '@/components/trend';
import { api } from '@/lib/api';
import { ago, count, plural } from '@/lib/format';
import { useDashboard } from '@/lib/hooks';
import { paired, useTaste, visible } from '@/lib/taste';
import type { ReactNode } from 'react';

export default function Overview() {
  const taste = useTaste();
  const { data, error, refetch } = useDashboard();
  const recent = useQuery({ queryKey: ['orders', 'recent'], queryFn: () => api<Page<Order>>('/admin/orders?pageSize=6') });
  if (error) return <Failed error={error} retry={() => void refetch()} />;
  const p = data?.products;
  const figures = [
    { label: 'Consultas hoy', value: data && count(data.orders.TODAY), note: 'Desde la página', href: '/panel/consultas?periodo=TODAY' },
    { label: 'Consultas en 7 días', value: data && count(data.orders.WEEK), note: data && `${count(data.orders.ALL)} desde el comienzo`, href: '/panel/consultas?periodo=WEEK' },
    { label: 'Productos por revisar', value: p && count(p.noReview), note: p && `${count(p.DRAFT + p.ACTIVE - p.noReview)} de ${count(p.DRAFT + p.ACTIVE)} revisados`, href: '/panel/productos?falta=no_review' },
    { label: 'Referidos nuevos', value: data && count(data.referrals.NEW), note: data && plural(data.referrals.JOINED, 'ya vende', 'ya venden'), href: '/panel/referidos?estado=NEW' },
  ];
  const pending = p ? [
    { n: data!.applicants.NEW, text: plural(data!.applicants.NEW, 'aspirante por contactar', 'aspirantes por contactar'), href: '/panel/aspirantes?estado=NEW' },
    { n: data!.referrals.NEW, text: plural(data!.referrals.NEW, 'referido por contactar', 'referidos por contactar'), href: '/panel/referidos?estado=NEW' },
    { n: p.DRAFT, text: plural(p.DRAFT, 'borrador sin publicar', 'borradores sin publicar'), href: '/panel/productos?estado=DRAFT' },
    { n: p.noImage, text: plural(p.noImage, 'producto no tiene imagen', 'productos no tienen imagen'), href: '/panel/productos?falta=no_image' },
    { n: p.noPrice, text: plural(p.noPrice, 'producto dice "Consultar" en vez de precio', 'productos dicen "Consultar" en vez de precio'), href: '/panel/productos?falta=no_price' },
  ].filter((x) => x.n > 0) : [];
  const blocks = visible(taste.blocks, taste.blocksHidden), wide = (b: Block) => (!paired(blocks, b) ? 'col-span-full' : b === 'consultas' ? 'xl:col-span-2' : undefined);
  const parts: Record<Block, ReactNode> = {
    cifras: (
      <Frame key="cifras" className="col-span-full grid grid-cols-2 divide-line max-xl:[&>*:nth-child(n+3)]:border-t xl:grid-cols-4 xl:divide-x">
        {figures.map((f) => (
          <Link key={f.label} href={f.href} className="border-line px-4 py-4 -outline-offset-2 transition-colors duration-150 hover:bg-wash max-xl:even:border-l sm:px-5">
            <span className="block text-muted">{f.label}</span>
            {f.value === undefined ? <Skeleton className="my-1.5 h-6 w-20" /> : <span className="tnum mt-0.5 block text-2xl font-semibold tracking-[-0.02em] text-ink">{f.value}</span>}
            <span className="mt-0.5 block min-h-4.5 text-xs text-muted">{f.note}</span>
          </Link>
        ))}
      </Frame>
    ),
    grafico: <Business key="grafico" />,
    consultas: (
      <section key="consultas" className={wide('consultas')}>
        <div className="mb-3 flex items-baseline justify-between"><h2 className="text-base">Últimas consultas</h2><Link href="/panel/consultas" className="text-brand hover:underline">Ver todas</Link></div>
        <Frame>
          {recent.data?.items.length ? (
            <ul className="divide-y divide-line">
              {recent.data.items.map((o) => (
                <li key={o.id}>
                  <Link href={`/panel/consultas?q=${o.code}`} className="flex items-center gap-4 px-4 py-3 -outline-offset-2 transition-colors duration-150 hover:bg-wash">
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium text-ink">{orderSummary(o)}</span><span className="tnum block text-xs text-muted">{o.code}</span></span>
                    <span className="text-xs whitespace-nowrap text-muted">{ago(o.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : recent.isPending ? <div className="space-y-4 p-4">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-8" />)}</div>
            : recent.error ? <Failed error={recent.error} retry={() => void recent.refetch()} /> : <Empty title="Aún no hay consultas">Cuando alguien consulte un producto desde la página, aparecerá aquí con su código.</Empty>}
        </Frame>
      </section>
    ),
    pendientes: (
      <section key="pendientes" className={wide('pendientes')}>
        <h2 className="mb-3 text-base">Por completar</h2>
        {pending.length ? (
          <ul className="divide-y divide-line border-y border-line">
            {pending.map((x) => <li key={x.href}><Link href={x.href} className="flex items-center justify-between gap-3 py-2.5 text-text hover:text-brand">{x.text}<IconChevronRight size={16} className="shrink-0 text-muted" aria-hidden /></Link></li>)}
          </ul>
        ) : <p className="text-muted">{p ? 'No hay nada pendiente.' : ' '}</p>}
      </section>
    ),
  };
  return (
    <>
      <PageHeader title="Resumen" description="Cómo va el negocio y qué está pendiente.">
        {p?.noReview ? <LinkButton href="/panel/productos/revisar" variant="primary">Revisar productos</LinkButton> : null}
      </PageHeader>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-5 gap-y-8 xl:grid-cols-3">{blocks.map((b) => parts[b])}</div>
      {blocks.length ? null : <Empty title="El Resumen está vacío" action={<LinkButton href="/panel/personalizacion">Elegir qué ver</LinkButton>}>Ocultaste todas sus partes.</Empty>}
    </>
  );
}
