'use client';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, Field, Frame, Input } from '@/components/ui';
import { api } from '@/lib/api';

export default function Login() {
  const router = useRouter();
  const client = useQueryClient();
  const params = useSearchParams();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true); setError(undefined);
    try {
      await api('/auth/login', { method: 'POST', body: Object.fromEntries(new FormData(e.currentTarget)) });
      client.clear();
      const back = params.get('volver');
      // Solo rutas del panel: un enlace manipulado no puede llevar a otro sitio
      router.replace(back && /^\/panel(\/|\?|$)/.test(back) ? back : '/panel');
    } catch (cause) { setError((cause as Error).message); setLoading(false); }
  }
  return (
    <Frame className="p-6 shadow-sheet">
      <h1 className="text-xl">Entrar al panel</h1>
      <p className="mt-1 text-muted">{params.has('listo') ? 'Contraseña guardada. Ya puedes entrar.' : 'Desde aquí se maneja la página de ATHENEA+.'}</p>
      <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
        <Field label="Correo">{(p) => <Input {...p} name="email" type="email" autoComplete="username" required autoFocus />}</Field>
        <Field label="Contraseña" error={error}>{(p) => <Input {...p} name="password" type="password" autoComplete="current-password" required />}</Field>
        <Button type="submit" variant="primary" loading={loading} className="mt-1">Entrar</Button>
      </form>
      <p className="mt-5 text-xs text-muted">¿Olvidaste la contraseña? Pídele un enlace nuevo a quien desarrolló la página.</p>
    </Frame>
  );
}
