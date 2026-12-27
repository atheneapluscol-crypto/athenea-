'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { PasswordInput } from '@/components/login';
import { Button, Field } from '@/components/ui';
import { api } from '@/lib/api';

export default function SetPassword() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    if (form.get('password') !== form.get('again')) return setError('Las contraseñas no coinciden');
    setLoading(true); setError(undefined);
    try {
      // El token viaja tras el #: no llega a los registros de ningún servidor
      await api('/auth/reset-password', { method: 'POST', body: { token: window.location.hash.slice(1), password: form.get('password') } });
      router.replace('/panel/entrar?listo');
    } catch (cause) { setError((cause as Error).message); setLoading(false); }
  }
  return (
    <>
      <h1 className="font-display text-2xl tracking-[-0.025em]">Define tu contraseña</h1>
      <p className="mt-1.5 text-muted">El enlace sirve una sola vez.</p>
      <form method="post" onSubmit={submit} className="mt-7 flex flex-col gap-4">
        <Field label="Contraseña nueva" hint="Mínimo 8 caracteres">{(p) => <PasswordInput {...p} name="password" autoComplete="new-password" minLength={8} maxLength={128} required autoFocus />}</Field>
        <Field label="Repítela" error={error}>{(p) => <PasswordInput {...p} name="again" autoComplete="new-password" required />}</Field>
        <Button type="submit" variant="primary" loading={loading} className="mt-2 h-11">Guardar contraseña</Button>
      </form>
    </>
  );
}
