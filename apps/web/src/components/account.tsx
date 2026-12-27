'use client';
import type { AuthOptions, SessionUser } from '@athenea/contracts';
import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { useSave } from '@/lib/hooks';
import { GoogleMark } from './google';
import { Button, Dialog, Field, Input } from './ui';

/** Con qué se entra al panel: la contraseña y, si está activado, Google. */
export function AccountDialog({ user, onClose }: { user: SessionUser; onClose: () => void }) {
  const { data: options } = useQuery({ queryKey: ['auth-options'], queryFn: () => api<AuthOptions>('/auth/options'), staleTime: Infinity });
  const [errors, setErrors] = useState<{ current?: string; again?: string }>({}), [saving, setSaving] = useState(false);
  const connect = useSave(() => api<{ url: string }>('/auth/google', { method: 'POST' }), { refresh: [], onSuccess: ({ url }) => window.location.assign(url) });
  const disconnect = useSave(() => api('/auth/google', { method: 'DELETE' }), { done: 'Google desconectado', refresh: ['me'] });
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const { current, password, again } = Object.fromEntries(new FormData(e.currentTarget));
    if (password !== again) return setErrors({ again: 'Las contraseñas no coinciden' });
    setSaving(true); setErrors({});
    try { await api('/auth/password', { method: 'POST', body: { current, password } }); toast.success('Contraseña cambiada', { description: 'Se cerró la sesión en los demás equipos.' }); onClose(); }
    catch (cause) { setSaving(false); if (cause instanceof ApiError && cause.status === 401) setErrors({ current: cause.message }); else toast.error((cause as Error).message); }
  };
  return (
    <Dialog open title="Tu cuenta" onClose={onClose} actions={<><Button onClick={onClose}>Cerrar</Button><Button type="submit" form="cambiar-clave" variant="primary" loading={saving}>Cambiar contraseña</Button></>}>
      {options?.google ? (
        <div className="mt-4 flex items-center gap-3 border-y border-line py-3.5">
          <GoogleMark className="size-5 shrink-0" />
          <p className="min-w-0 flex-1 text-ink"><span className="block font-medium">{user.google ? 'Entras con Google' : 'Entrar con Google'}</span><span className="block truncate text-xs text-muted">{user.google ?? 'Sin escribir la contraseña'}</span></p>
          {user.google ? <Button size="sm" loading={disconnect.isPending} onClick={() => disconnect.mutate(undefined)}>Desconectar</Button> : <Button size="sm" loading={connect.isPending || connect.isSuccess} onClick={() => connect.mutate(undefined)}>Conectar</Button>}
        </div>
      ) : null}
      <form id="cambiar-clave" onSubmit={(e) => void submit(e)} onChange={() => setErrors({})} className="mt-4 flex flex-col gap-4 text-text">
        <Field label="Contraseña actual" error={errors.current}>{(p) => <Input {...p} name="current" type="password" autoComplete="current-password" maxLength={128} required />}</Field>
        <Field label="Contraseña nueva" hint="Mínimo 8 caracteres">{(p) => <Input {...p} name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required />}</Field>
        <Field label="Repítela" error={errors.again}>{(p) => <Input {...p} name="again" type="password" autoComplete="new-password" maxLength={128} required />}</Field>
      </form>
    </Dialog>
  );
}
