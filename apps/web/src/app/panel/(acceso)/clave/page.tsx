'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, Field, Frame, Input } from '@/components/ui';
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
    <Frame className="p-6 shadow-sheet">
      <h1 className="text-xl">Define tu contraseña</h1>
      <p className="mt-1 text-muted">El enlace sirve una sola vez.</p>
      <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
        <Field label="Contraseña nueva" hint="Mínimo 8 caracteres">{(p) => <Input {...p} name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required autoFocus />}</Field>
        <Field label="Repítela" error={error}>{(p) => <Input {...p} name="again" type="password" autoComplete="new-password" required />}</Field>
        <Button type="submit" variant="primary" loading={loading} className="mt-1">Guardar contraseña</Button>
      </form>
    </Frame>
  );
}
