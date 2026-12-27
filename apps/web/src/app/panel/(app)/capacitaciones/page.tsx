'use client';
import { IconPlus } from '@tabler/icons-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Badge, Button, Empty, Failed, Field, Frame, Input, LinkButton, PageHeader, SkeletonRows, Thumb } from '@/components/ui';
import { useCourses } from '@/components/courses';
import { api } from '@/lib/api';
import { useSave } from '@/lib/hooks';
import { courseMeta } from '@/lib/training';
import type { Course } from '@/lib/types';

export default function Courses() {
  const router = useRouter();
  const { data, error, isPending, refetch } = useCourses();
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const create = useSave(() => api<Course>('/admin/training/courses', { method: 'POST', body: { title, position: data?.length ?? 0 } }), { refresh: ['courses'], onSuccess: (c) => router.push(`/panel/capacitaciones/${c.id}`) });
  return (
    <>
      <PageHeader title="Capacitaciones" description="Videos y guías, gratis y abiertos para cualquiera que entre a la página."><Button variant="primary" onClick={() => setCreating(true)}><IconPlus size={16} />Nueva capacitación</Button></PageHeader>
      <Frame>
        {creating ? (
          <form className="flex flex-wrap items-end gap-2 border-b border-line bg-wash p-4" onSubmit={(e) => { e.preventDefault(); create.mutate(undefined); }}>
            <Field label="Título" className="min-w-56 flex-1">{(p) => <Input {...p} required autoFocus maxLength={160} value={title} placeholder="Cómo vender tu primera cuenta" onChange={(e) => setTitle(e.target.value)} />}</Field>
            <Button variant="ghost" onClick={() => setCreating(false)}>Cancelar</Button><Button type="submit" variant="primary" loading={create.isPending}>Crear y agregar contenido</Button>
          </form>
        ) : null}
        {error ? <Failed error={error} retry={() => void refetch()} /> : isPending ? <SkeletonRows rows={4} /> : data.length ? (
          <ul className="divide-y divide-line">{data.map((c) => (
            <li key={c.id} className="flex items-center gap-4 px-4 py-3">
              <Thumb src={c.coverUrl} className="h-11 w-18" />
              <span className="min-w-0 flex-1"><span className="block truncate font-medium text-ink">{c.title}</span><span className="block text-xs text-muted">{courseMeta(c.lessons.map((l) => ({ kind: l.videoId ? 'video' : 'guide', durationSeconds: l.durationSeconds }))) || 'Sin contenido'}</span></span>
              <Badge tone={c.published ? 'ok' : 'warn'}>{c.published ? 'Publicada' : 'Borrador'}</Badge><LinkButton size="sm" href={`/panel/capacitaciones/${c.id}`} aria-label={`Editar ${c.title}`}>Editar</LinkButton>
            </li>))}</ul>
        ) : creating ? null : <Empty title="Crea tu primera capacitación" action={<Button variant="primary" onClick={() => setCreating(true)}>Crear capacitación</Button>}>Enseña a tus distribuidores a vender con videos y guías.</Empty>}
      </Frame>
    </>
  );
}
