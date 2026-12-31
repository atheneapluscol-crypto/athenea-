'use client';
import { useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '@/lib/api';
import { joined } from '@/lib/progress';
import { Field, focusWrong } from './form';
import { siteButton } from './parts';

export const DOCUMENT_ERROR = 'Escribe el número, sin letras';
export const isDocument = (text: string) => /^\d{5,12}$/.test(text.replace(/[\s.]/g, ''));

/** Quien se registró en otro equipo: con su cédula se le abre todo aquí también. Sin cuentas ni claves. */
export function Already({ dark = false, onKnown }: { dark?: boolean; onKnown?: () => void }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const fail = (text: string) => { setError(text); focusWrong(form.current); };
  async function send(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!isDocument(value)) return fail(DOCUMENT_ERROR);
    setError(undefined); setBusy(true);
    try {
      const { registered } = await api<{ registered: boolean }>('/applicants/known', { method: 'POST', body: { document: value } });
      if (registered) { onKnown?.(); joined(); } else fail('No encontramos esa cédula. Revísala, o regístrate: toma pocos minutos.');
    } catch (e) { fail(e instanceof ApiError ? e.message : 'No pudimos revisarla. Intenta de nuevo.'); }
    setBusy(false);
  }
  if (!open) return <button type="button" onClick={() => setOpen(true)} className={`min-h-11 text-left font-medium ${dark ? 'text-white underline underline-offset-4 hover:text-cyan' : 'text-brand hover:text-ink hover:underline'}`}>Ya me registré en otro equipo</button>;
  return (
    <form ref={form} noValidate onSubmit={(e) => void send(e)} className={`w-full max-w-md ${dark ? 'rounded-2xl bg-white p-5 text-text' : ''}`}>
      <Field label="Tu cédula" autoFocus inputMode="numeric" autoComplete="off" maxLength={18} placeholder="1.234.567.890" value={value} error={error} onChange={(e) => setValue(e.target.value)} />
      <button type="submit" aria-busy={busy} disabled={busy} className={siteButton('ink', 'mt-4 max-sm:w-full')}>{busy ? 'Revisando…' : 'Entrar'}</button>
    </form>
  );
}
