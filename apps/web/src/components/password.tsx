'use client';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { Button, Dialog, Field, Input } from './ui';

export function PasswordDialog({ onClose }: { onClose: () => void }) {
  const [errors, setErrors] = useState<{ current?: string; again?: string }>({}), [saving, setSaving] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const { current, password, again } = Object.fromEntries(new FormData(e.currentTarget));
    if (password !== again) return setErrors({ again: 'Las contraseñas no coinciden' });
    setSaving(true); setErrors({});
    try { await api('/auth/password', { method: 'POST', body: { current, password } }); toast.success('Contraseña cambiada', { description: 'Se cerró la sesión en los demás equipos.' }); onClose(); }
    catch (cause) { setSaving(false); if (cause instanceof ApiError && cause.status === 401) setErrors({ current: cause.message }); else toast.error((cause as Error).message); }
  };
  return (
    <Dialog open title="Cambiar la contraseña" onClose={onClose} actions={<><Button onClick={onClose}>Cancelar</Button><Button type="submit" form="cambiar-clave" variant="primary" loading={saving}>Cambiar</Button></>}>
      <form id="cambiar-clave" onSubmit={(e) => void submit(e)} onChange={() => setErrors({})} className="mt-4 flex flex-col gap-4 text-text">
        <Field label="Contraseña actual" error={errors.current}>{(p) => <Input {...p} name="current" type="password" autoComplete="current-password" maxLength={128} required autoFocus />}</Field>
        <Field label="Contraseña nueva" hint="Mínimo 8 caracteres">{(p) => <Input {...p} name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required />}</Field>
        <Field label="Repítela" error={errors.again}>{(p) => <Input {...p} name="again" type="password" autoComplete="new-password" maxLength={128} required />}</Field>
      </form>
    </Dialog>
  );
}
