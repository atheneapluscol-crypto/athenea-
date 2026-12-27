'use client';
import { IconAlertCircle, IconEye, IconEyeOff } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState, type ComponentProps, type FormEvent } from 'react';
import { api } from '@/lib/api';
import { GOOGLE_PROBLEMS, GoogleMark } from './google';
import { Button, Field, Input, buttonClass, cx } from './ui';

/** Con un ojo para ver lo escrito: equivocarse a ciegas es lo que más cuesta al entrar. */
export function PasswordInput(props: ComponentProps<'input'>) {
  const [seen, setSeen] = useState(false), I = seen ? IconEyeOff : IconEye;
  return (
    <span className="relative block">
      <Input {...props} type={seen ? 'text' : 'password'} spellCheck={false} autoCapitalize="none" className="h-11 pr-11!" />
      <button type="button" aria-label={seen ? 'Ocultar la contraseña' : 'Ver la contraseña'} title={seen ? 'Ocultar' : 'Ver'} onClick={() => setSeen(!seen)} className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-lg text-muted -outline-offset-2 transition-colors duration-150 hover:text-ink"><I size={18} aria-hidden /></button>
    </span>
  );
}

export function LoginForm({ google, back, notice, problem }: { google: boolean; back: string; notice?: string; problem?: string }) {
  const router = useRouter(), client = useQueryClient();
  const [error, setError] = useState<string>(), [busy, setBusy] = useState<'form' | 'google'>();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy('form'); setError(undefined);
    try { await api('/auth/login', { method: 'POST', body: Object.fromEntries(new FormData(e.currentTarget)) }); client.clear(); router.replace(back); }
    catch (cause) { setError((cause as Error).message); setBusy(undefined); }
  }
  const trouble = error ? undefined : problem && GOOGLE_PROBLEMS[problem];
  return (
    <>
      <h1 className="font-display text-2xl tracking-[-0.025em]">Entra a tu panel</h1>
      <p className="mt-1.5 text-muted">{notice ?? 'Productos, capacitaciones y consultas de ATHENEA+.'}</p>
      {trouble ? <p role="alert" className="mt-5 flex gap-2 rounded-lg bg-warn-wash px-3 py-2.5 text-warn"><IconAlertCircle size={18} aria-hidden className="mt-px shrink-0" />{trouble}{problem === 'otra' ? ' Entra con tu contraseña y conéctala desde tu cuenta.' : ''}</p> : null}
      {/* Por POST: si alguien envía antes de que cargue la página, la contraseña no queda en la dirección */}
      <form method="post" onSubmit={(e) => void submit(e)} onChange={() => setError(undefined)} className="mt-7 flex flex-col gap-4">
        <Field label="Correo">{(p) => <Input {...p} name="email" type="email" autoComplete="username" required autoFocus className="h-11" />}</Field>
        <Field label="Contraseña" error={error}>{(p) => <PasswordInput {...p} name="password" autoComplete="current-password" required />}</Field>
        <Button type="submit" variant="primary" loading={busy === 'form'} className="mt-2 h-11">Entrar</Button>
      </form>
      {google ? (
        <>
          <p className="my-5 flex items-center gap-3 text-xs text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">o</p>
          {/* Enlace corriente, no de Next: sale de la página */}
          <a href={`/api/auth/google?volver=${encodeURIComponent(back)}`} aria-busy={busy === 'google'} onClick={() => setBusy('google')} className={cx(buttonClass(), 'h-11 w-full gap-2.5', busy === 'google' && 'opacity-60')}><GoogleMark />{busy === 'google' ? 'Abriendo Google…' : 'Continuar con Google'}</a>
        </>
      ) : null}
      <p className="mt-7 text-xs text-muted">¿Olvidaste la contraseña? {google ? 'Entra con Google, o pídele' : 'Pídele'} un enlace nuevo a quien desarrolló la página.</p>
    </>
  );
}
