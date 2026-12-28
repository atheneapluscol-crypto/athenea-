'use client';
import { IconGripVertical, IconPlus } from '@tabler/icons-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CourseCover, Figures, NONE, PieceThumb, away, contents, pieceMeta, useCourseOrder, useCourses, useLessonOrder, useStats } from '@/components/course-parts';
import { Badge, Button, Dialog, Empty, Failed, Field, Input, Skeleton, cx } from '@/components/ui';
import { api } from '@/lib/api';
import { useDrag } from '@/lib/arrange';
import { plural } from '@/lib/format';
import { useSave } from '@/lib/hooks';
import type { Course } from '@/lib/types';
import type { CourseStats } from '@athenea/contracts';

export default function Courses() {
  const router = useRouter();
  const { data, error, isPending, refetch } = useCourses(), { data: stats } = useStats();
  const all = data ?? [], drag = useDrag('course', all.map((c) => c.id), useCourseOrder(all));
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const create = useSave(() => api<Course>('/admin/training/courses', { method: 'POST', body: { title } }), { refresh: ['courses'], onSuccess: (c) => router.push(`/panel/capacitaciones/${c.id}`) });
  const add = <Button variant="primary" onClick={() => setCreating(true)}><IconPlus size={16} aria-hidden />Nueva capacitación</Button>;
  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-xl tracking-[-0.015em]">Capacitaciones</h1>
          {all.length && stats ? <p className="tnum mt-1 text-muted">{stats.people ? `${plural(stats.people, 'persona ha', 'personas han')} visto alguna.` : 'Nadie ha entrado todavía.'}<span className="pointer-coarse:hidden"> Arrastra para cambiar el orden de la página.</span></p> : null}
        </div>
        {all.length ? add : null}
      </header>
      {error ? <Failed error={error} retry={() => void refetch()} /> : isPending ? (
        <div role="status" aria-label="Cargando" className="mt-6 space-y-8">{[0, 1].map((i) => <div key={i} className="grid gap-6 border-t border-line pt-6 md:grid-cols-[15rem_1fr]"><Skeleton className="aspect-video" /><Skeleton className="h-36" /></div>)}</div>
      ) : all.length ? (
        <ol className="mt-6" {...drag.zone}>{all.map((c, i) => <Row key={c.id} course={c} stats={stats?.courses[c.id] ?? NONE} drag={drag} last={i === all.length - 1} />)}</ol>
      ) : <Empty title="Crea la primera capacitación" action={add}>Reúne videos y guías sobre un tema. Son gratis y cualquiera puede verlas en la página.</Empty>}
      <Dialog open={creating} title="Nueva capacitación" onClose={() => setCreating(false)} actions={<><Button variant="ghost" onClick={() => setCreating(false)}>Cancelar</Button><Button type="submit" form="nueva" variant="primary" loading={create.isPending}>Crear</Button></>}>
        <form id="nueva" onSubmit={(e) => { e.preventDefault(); if (title.trim()) create.mutate(undefined); }}>
          <Field label="Título" hint="Queda en borrador hasta que la publiques.">{(p) => <Input {...p} required autoFocus maxLength={160} value={title} placeholder="Cómo vender tu primera cuenta" onChange={(e) => setTitle(e.target.value)} />}</Field>
        </form>
      </Dialog>
    </>
  );
}

function Row({ course: c, stats, drag, last }: { course: Course; stats: CourseStats; drag: ReturnType<typeof useDrag>; last: boolean }) {
  const why = away(c), href = `/panel/capacitaciones/${c.id}`;
  const pieces = useDrag(`piece-${c.id}`, c.lessons.map((l) => l.id), useLessonOrder(c), true);
  const mark = (on: boolean, end: boolean) => cx(on && 'before:absolute before:top-0 before:-left-[0.4375rem] before:h-24 before:w-[3px] before:rounded-full before:bg-brand', end && 'after:absolute after:top-0 after:-right-[0.4375rem] after:h-24 after:w-[3px] after:rounded-full after:bg-brand');
  return (
    <li data-drag={c.id} className={cx('relative grid gap-x-8 gap-y-5 border-t border-line py-7 md:grid-cols-[15rem_minmax(0,1fr)]', drag.before === c.id && 'before:absolute before:inset-x-0 before:-top-0.5 before:h-[3px] before:rounded-full before:bg-brand', drag.before === null && last && 'after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:rounded-full after:bg-brand')}>
      <Link href={href} {...drag.item(c.id)} aria-label={`Abrir ${c.title}`} className="group relative block cursor-grab self-start rounded-xl active:cursor-grabbing max-md:max-w-60">
        <CourseCover course={c} className={cx('w-full rounded-xl transition-shadow duration-150 group-hover:shadow-[0_0_0_2px_var(--color-ink)]', !c.published && 'opacity-55')} />
        <IconGripVertical size={18} aria-hidden className="absolute top-0 -left-5 text-muted opacity-0 transition-opacity duration-150 group-hover:opacity-100 max-md:hidden" />
      </Link>
      <div className="min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
          <div className="min-w-0 max-w-[36rem] flex-[1_1_16rem]"><h2 className="text-lg leading-snug [overflow-wrap:anywhere]"><Link href={href} className="rounded hover:text-brand">{c.title}</Link></h2><p className="tnum mt-0.5 mb-2 text-muted">{contents(c)}</p>{why || c.initial ? <span className="flex flex-wrap gap-1.5">{c.initial ? <Badge tone="info">Capacitación inicial</Badge> : null}{why ? <Badge tone={c.published ? 'warn' : 'idle'}>{why}</Badge> : null}</span> : null}</div>
          {c.lessons.length || stats.people ? <Figures stats={stats} /> : null}
        </div>
        <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(8.25rem,1fr))] gap-x-3 gap-y-4" {...pieces.zone}>
          {c.lessons.map((l, i) => (
            <li key={l.id} data-drag={l.id} className={cx('relative min-w-0', mark(pieces.before === l.id, pieces.before === null && i === c.lessons.length - 1))}>
              <Link href={`${href}/${l.id}`} {...pieces.item(l.id)} className="group block cursor-grab rounded-lg active:cursor-grabbing">
                <PieceThumb lesson={l} className="w-full transition-shadow duration-150 group-hover:shadow-[0_0_0_2px_var(--color-ink)]" />
                <span className="mt-1.5 line-clamp-2 leading-tight font-medium text-ink [overflow-wrap:anywhere]">{l.title}</span><span className="tnum mt-0.5 block text-xs text-muted">{pieceMeta(l)}</span>
              </Link>
            </li>
          ))}
          <li className={cx('relative', !c.lessons.length && 'col-span-full flex flex-wrap gap-2')}>
            {c.lessons.length ? <Link href={`${href}/nuevo-video`} aria-label={`Agregar un video o una guía a ${c.title}`} className="flex aspect-video w-full items-center justify-center gap-1 rounded-lg border border-dashed border-ink/20 text-muted transition-colors duration-150 hover:border-brand hover:text-brand"><IconPlus size={18} aria-hidden />Agregar</Link>
              : <><Link href={`${href}/nuevo-video`} className={DASHED}><IconPlus size={16} aria-hidden />Agregar video</Link><Link href={`${href}/nueva-guia`} className={DASHED}><IconPlus size={16} aria-hidden />Agregar guía</Link></>}
          </li>
        </ul>
      </div>
    </li>
  );
}
const DASHED = 'flex h-10 items-center gap-1.5 rounded-xl border border-dashed border-ink/20 px-3.5 text-muted transition-colors duration-150 hover:border-brand hover:text-brand';
