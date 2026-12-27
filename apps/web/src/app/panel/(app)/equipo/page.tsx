'use client';
import { IconBrandWhatsapp, IconCopy, IconPlus } from '@tabler/icons-react';
import type { SessionUser } from '@athenea/contracts';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge, Button, Confirm, Failed, Field, Frame, Input, PageHeader, SkeletonRows, buttonClass } from '@/components/ui';
import { api } from '@/lib/api';
import { useSave } from '@/lib/hooks';
import type { PanelUser } from '@/lib/types';

export default function Team() {
  const { data, error, isPending, refetch } = useQuery({ queryKey: ['users'], queryFn: () => api<PanelUser[]>('/admin/users') });
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<SessionUser>('/auth/me') });
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', email: '' });
  const [link, setLink] = useState<{ name: string; url: string }>();
  const [suspending, setSuspending] = useState<PanelUser>();
  const show = (name: string, token: string) => setLink({ name, url: `${window.location.origin}/panel/clave#${token}` });
  const create = useSave(() => api<{ user: PanelUser; token: string }>('/admin/users', { method: 'POST', body: form }), { refresh: ['users'], onSuccess: ({ user, token }) => { setAdding(false); setForm({ name: '', email: '' }); show(user.name, token); } });
  const reset = useSave((u: PanelUser) => api<{ token: string }>(`/admin/users/${u.id}/reset-link`, { method: 'POST' }), { refresh: [], onSuccess: ({ token }, u) => show(u.name, token) });
  const status = useSave((u: PanelUser) => api(`/admin/users/${u.id}`, { method: 'PATCH', body: { status: u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' } }), { done: 'Acceso actualizado', refresh: ['users'], onSuccess: () => setSuspending(undefined) });
  return (
    <>
      <PageHeader title="Equipo" description="Quién puede entrar a este panel. Los distribuidores no necesitan cuenta."><Button variant="primary" onClick={() => setAdding(true)}><IconPlus size={16} />Agregar persona</Button></PageHeader>
      {link ? (
        <div role="status" className="mb-5 rounded-xl bg-brand-wash p-4">
          <p className="font-medium text-ink">Envía este enlace a {link.name}</p><p className="mt-0.5 text-muted">Con él define su contraseña. Sirve una sola vez, vence en 24 horas y no se volverá a mostrar.</p>
          <div className="mt-3 flex flex-wrap gap-2"><Input readOnly aria-label="Enlace de acceso" value={link.url} onFocus={(e) => e.target.select()} className="min-w-56 flex-1" />
            <Button onClick={() => void navigator.clipboard.writeText(link.url).then(() => toast.success('Enlace copiado'), () => toast.error('Selecciona el enlace y cópialo a mano'))}><IconCopy size={16} />Copiar</Button>
            <a className={buttonClass()} target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Hola ${link.name}, con este enlace defines tu contraseña del panel de ATHENEA+: ${link.url}`)}`}><IconBrandWhatsapp size={16} />WhatsApp</a><Button variant="ghost" onClick={() => setLink(undefined)}>Listo</Button></div>
        </div>
      ) : null}
      <Frame>
        {adding ? <form className="grid items-end gap-3 border-b border-line bg-wash p-4 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(e) => { e.preventDefault(); create.mutate(undefined); }}>
          <Field label="Nombre">{(p) => <Input {...p} required autoFocus maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}</Field>
          <Field label="Correo">{(p) => <Input {...p} required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />}</Field>
          <span className="flex gap-2"><Button variant="ghost" onClick={() => setAdding(false)}>Cancelar</Button><Button type="submit" variant="primary" loading={create.isPending}>Agregar</Button></span></form> : null}
        {error ? <Failed error={error} retry={() => void refetch()} /> : isPending ? <SkeletonRows rows={2} /> : <ul className="divide-y divide-line">{data.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"><span className="min-w-40 flex-1"><span className="block truncate font-medium text-ink">{u.name}{u.id === me.data?.id ? <span className="font-normal text-muted"> (tú)</span> : null}</span><span className="block truncate text-xs text-muted">{u.email}</span></span>
            <Badge tone={u.status === 'ACTIVE' ? 'ok' : 'idle'}>{u.status === 'ACTIVE' ? 'Con acceso' : 'Suspendida'}</Badge>
            {u.status === 'ACTIVE' ? <Button size="sm" loading={reset.isPending && reset.variables.id === u.id} onClick={() => reset.mutate(u)}>Enlace de contraseña</Button> : null}
            {u.id === me.data?.id ? null : <Button size="sm" variant={u.status === 'ACTIVE' ? 'danger' : 'secondary'} onClick={() => (u.status === 'ACTIVE' ? setSuspending(u) : status.mutate(u))}>{u.status === 'ACTIVE' ? 'Suspender' : 'Dar acceso'}</Button>}</li>))}</ul>}
      </Frame>
      <Confirm open={Boolean(suspending)} title={`¿Suspender a ${suspending?.name}?`} action="Suspender" loading={status.isPending} onClose={() => setSuspending(undefined)} onConfirm={() => suspending && status.mutate(suspending)}>Sale del panel de inmediato. Puedes devolverle el acceso cuando quieras.</Confirm>
    </>
  );
}
