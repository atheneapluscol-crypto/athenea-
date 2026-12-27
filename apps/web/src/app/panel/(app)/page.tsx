'use client';
import { IconChevronRight } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import type { OStatus, Order } from '@/lib/types';
import type { Counted } from '@/lib/types';
import Link from 'next/link';
import { Badge, Empty, Failed, Frame, LinkButton, PageHeader, Skeleton, cx } from '@/components/ui';
import { ORDER_STATUS, orderSummary } from '@/components/labels';
import { api } from '@/lib/api';
import { ago, cop, count, plural } from '@/lib/format';
import { useDashboard } from '@/lib/hooks';

export default function Overview() {
  const { data, error, refetch } = useDashboard();
  const recent = useQuery({ queryKey: ['orders', 'recent'], queryFn: () => api<Counted<Order, OStatus>>('/admin/orders?pageSize=6') });
  if (error) return <Failed error={error} retry={() => void refetch()} />;
  const p = data?.products;
  const top = data?.last30Days.topProducts ?? [];
  const max = top[0]?.count ?? 1;
  const figures = [
    { label: 'Consultas nuevas', value: data && count(data.orders.NEW), note: data && plural(data.orders.IN_PROGRESS, 'en conversación', 'en conversación'), href: '/panel/consultas?estado=NEW' },
    { label: 'Productos por revisar', value: p && count(p.DRAFT), note: p && `${count(p.ACTIVE)} publicados`, href: '/panel/productos?estado=DRAFT' },
    { label: 'Consultas en 30 días', value: data && count(data.last30Days.orders), note: data && plural(data.last30Days.sold, 'terminó en venta', 'terminaron en venta'), href: '/panel/consultas' },
    { label: 'Vendido en 30 días', value: data && cop(data.last30Days.soldTotal), note: 'Consultas marcadas como vendidas', href: '/panel/consultas?estado=COMPLETED' },
  ];
  const pending = p ? [
    { n: data!.referrals.NEW, text: plural(data!.referrals.NEW, 'referido por contactar', 'referidos por contactar'), href: '/panel/referidos?estado=NEW' },
    { n: p.DRAFT, text: plural(p.DRAFT, 'producto espera tu revisión', 'productos esperan tu revisión'), href: '/panel/productos?estado=DRAFT' },
    { n: p.noImage, text: plural(p.noImage, 'producto no tiene imagen', 'productos no tienen imagen'), href: '/panel/productos?falta=no_image' },
    { n: p.noPrice, text: plural(p.noPrice, 'producto dice "Consultar" en vez de precio', 'productos dicen "Consultar" en vez de precio'), href: '/panel/productos?falta=no_price' },
  ].filter((x) => x.n > 0) : [];
  return (
    <>
      <PageHeader title="Resumen" description="Lo que necesita tu atención hoy.">
        {p?.DRAFT ? <LinkButton href="/panel/productos/revisar" variant="primary">Revisar productos</LinkButton> : null}
      </PageHeader>
      <Frame className="grid grid-cols-2 divide-line max-xl:[&>*:nth-child(n+3)]:border-t xl:grid-cols-4 xl:divide-x">
        {figures.map((f) => (
          <Link key={f.label} href={f.href} className="border-line px-4 py-4 -outline-offset-2 transition-colors duration-150 hover:bg-wash max-xl:even:border-l sm:px-5">
            <span className="block text-muted">{f.label}</span>
            {f.value === undefined ? <Skeleton className="my-1.5 h-6 w-20" /> : <span className="tnum mt-0.5 block text-2xl font-semibold tracking-[-0.02em] text-ink">{f.value}</span>}
            <span className="mt-0.5 block min-h-4.5 text-xs text-muted">{f.note}</span>
          </Link>
        ))}
      </Frame>
      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section>
          <div className="mb-3 flex items-baseline justify-between"><h2 className="text-base">Últimas consultas</h2><Link href="/panel/consultas" className="text-brand hover:underline">Ver todas</Link></div>
          <Frame>
            {recent.data?.items.length ? (
              <ul className="divide-y divide-line">
                {recent.data.items.map((o) => (
                  <li key={o.id}>
                    <Link href={`/panel/consultas?q=${o.code}`} className="flex items-center gap-4 px-4 py-3 -outline-offset-2 transition-colors duration-150 hover:bg-wash">
                      <span className="min-w-0 flex-1"><span className="block truncate font-medium text-ink">{orderSummary(o)}</span><span className="tnum block text-xs text-muted">{o.code}{o.customerName ? `, ${o.customerName}` : ''}</span></span>
                      <span className="text-xs whitespace-nowrap text-muted max-sm:hidden">{ago(o.createdAt)}</span>
                      <Badge tone={ORDER_STATUS[o.status].tone}>{ORDER_STATUS[o.status].label}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : recent.isPending ? <div className="space-y-4 p-4">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-8" />)}</div>
              : <Empty title="Aún no hay consultas">Cuando alguien consulte un producto por WhatsApp desde la página, aparecerá aquí con su código.</Empty>}
          </Frame>
        </section>
        <div className="space-y-8">
          <section>
            <h2 className="mb-3 text-base">Por completar</h2>
            {pending.length ? (
              <ul className="divide-y divide-line border-y border-line">
                {pending.map((x) => <li key={x.href}><Link href={x.href} className="flex items-center justify-between gap-3 py-2.5 text-text hover:text-brand">{x.text}<IconChevronRight size={16} className="shrink-0 text-muted" aria-hidden /></Link></li>)}
              </ul>
            ) : <p className="text-muted">{p ? 'No hay nada pendiente.' : ' '}</p>}
          </section>
          {top.length ? (
            <section>
              <h2 className="text-base">Lo más consultado</h2><p className="mb-3 text-muted">Últimos 30 días</p>
              <ol className="space-y-2.5">
                {top.map((t) => (
                  <li key={t.name}>
                    <div className="flex justify-between gap-3"><span className="truncate">{t.name}</span><span className="tnum text-ink">{count(t.count)}</span></div>
                    <div className="mt-1 h-1 rounded-full bg-ink/6"><div className={cx('h-full rounded-full bg-brand')} style={{ width: `${(t.count / max) * 100}%` }} /></div>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}
