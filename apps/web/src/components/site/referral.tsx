'use client';
import type { ReferralReceipt } from '@athenea/contracts';
import { IconUserPlus } from '@tabler/icons-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '@/lib/api';
import { REFERRAL_BONUS } from '@/lib/format';
import { Contact } from './channels';
import { Consent, Field, PHONE_ERROR, focusWrong, phoneDigits, type Errors } from './form';
import { siteButton } from './parts';

const ME = 'athenea-referidor';
const EMPTY = { name: '', phone: '', city: '', note: '' };
/** Lo que se puede avisar sin ir al servidor. Él lo revisa todo de nuevo. */
function check(me: { name: string; phone: string }, form: typeof EMPTY, consent: boolean): Errors {
  const errors: Errors = {}, phone = PHONE_ERROR;
  if (!me.name.trim()) errors.referrerName = 'Escribe tu nombre';
  if (phoneDigits(me.phone).length !== 10) errors.referrerPhone = phone;
  if (!form.name.trim()) errors.name = 'Escribe su nombre';
  if (phoneDigits(form.phone).length !== 10) errors.phone = phone;
  else if (phoneDigits(form.phone) === phoneDigits(me.phone)) errors.phone = 'Es el mismo número que el tuyo';
  if (!consent) errors.consent = 'Confirma que esa persona está de acuerdo';
  return errors;
}

/** Un distribuidor presenta a alguien. Sus propios datos quedan en su equipo: el siguiente referido es más corto. */
export function ReferralForm() {
  const [me, setMe] = useState({ name: '', phone: '' });
  const [form, setForm] = useState(EMPTY);
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [state, setState] = useState<'idle' | 'sending' | { error: string }>('idle');
  const [done, setDone] = useState<ReferralReceipt & { name: string }>();
  const node = useRef<HTMLFormElement>(null), receipt = useRef<HTMLHeadingElement>(null);
  useEffect(() => { try { const kept = JSON.parse(localStorage.getItem(ME) ?? 'null') as typeof me | null; if (kept?.name && kept.phone) setMe({ name: String(kept.name), phone: String(kept.phone) }); } catch { /* Sin memoria del navegador se escribe de nuevo */ } }, []);
  useEffect(() => { if (done) receipt.current?.focus(); }, [done]);

  const fail = (found: Errors) => { setErrors(found); focusWrong(node.current); };
  async function send(e: FormEvent) {
    e.preventDefault();
    const found = check(me, form, consent);
    if (Object.keys(found).length) return fail(found);
    setErrors({}); setState('sending');
    try {
      const result = await api<ReferralReceipt>('/referrals', { method: 'POST', body: { referrerName: me.name, referrerPhone: me.phone, ...form, consent } });
      try { localStorage.setItem(ME, JSON.stringify(me)); } catch { /* No pasa nada */ }
      setDone({ ...result, name: form.name.trim() }); setState('idle');
    } catch (error) {
      const known = error instanceof ApiError ? error : undefined;
      if (known?.issues.length) { setState('idle'); return fail(Object.fromEntries(known.issues.map((i) => [i.path, /phone/i.test(i.path) ? 'Revisa este número' : i.message]))); }
      setState({ error: known?.message ?? 'No pudimos guardar el registro. Intenta de nuevo.' });
    }
  }
  const again = () => { setDone(undefined); setForm(EMPTY); setConsent(false); };

  if (done) {
    return (
      <div className="receipt">
        <h2 ref={receipt} tabIndex={-1} className="max-w-[20ch] font-display text-part text-balance text-ink outline-none">{done.already ? `Ya habías registrado a ${done.name}` : `${done.name} quedó en la lista`}</h2>
        <p className="mt-4 max-w-[48ch] text-lead text-pretty">{done.already ? 'El registro es el mismo de antes, con el mismo código.' : `Lo contactamos por WhatsApp. Ganas ${REFERRAL_BONUS} por cada venta de telecomunicaciones, de hogar o de empresas, que haga. Guarda el código para preguntar cómo va.`}</p>
        <p className="mt-8">Código</p>
        <p className="font-display text-part text-brand select-all">{done.code}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Contact message={done.message} className={siteButton('ink')}>Avisar por chat</Contact>
          <button type="button" onClick={again} className={siteButton('outline')}><IconUserPlus size={20} aria-hidden />Registrar a otra persona</button>
        </div>
      </div>
    );
  }
  const mine = (key: keyof typeof me) => ({ value: me[key], error: errors[key === 'name' ? 'referrerName' : 'referrerPhone'], onChange: (e: { target: { value: string } }) => setMe({ ...me, [key]: e.target.value }) });
  const theirs = (key: keyof typeof EMPTY) => ({ value: form[key], error: errors[key], onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }) });
  return (
    <form ref={node} noValidate onSubmit={(e) => void send(e)} className="space-y-10">
      <fieldset>
        <legend className="mb-5 font-display text-piece text-ink">Tú</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Tu nombre" autoComplete="name" maxLength={120} {...mine('name')} />
          <Field label="Tu WhatsApp" type="tel" inputMode="tel" autoComplete="tel" maxLength={24} placeholder="300 123 4567" {...mine('phone')} />
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-5 font-display text-piece text-ink">La persona que presentas</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Su nombre" autoComplete="off" maxLength={120} {...theirs('name')} />
          <Field label="Su WhatsApp" type="tel" inputMode="tel" autoComplete="off" maxLength={24} placeholder="310 123 4567" {...theirs('phone')} />
          <Field label="Ciudad" optional autoComplete="off" maxLength={80} {...theirs('city')} />
          <Field label="Qué le interesa vender" optional area maxLength={500} className="sm:col-span-2" {...theirs('note')} />
        </div>
      </fieldset>
      <div>
        <Consent checked={consent} error={errors.consent} onChange={setConsent}>Esta persona sabe que comparto sus datos y aceptó que ATHENEA+ la contacte, según la <Link href="/politica-privacidad" target="_blank" className="text-brand underline underline-offset-3 hover:text-ink">política de privacidad</Link>.</Consent>
        <button type="submit" disabled={state === 'sending'} aria-busy={state === 'sending'} className={siteButton('ink', 'mt-7 w-full sm:w-auto')}><IconUserPlus size={20} aria-hidden />{state === 'sending' ? 'Guardando…' : 'Registrar referido'}</button>
        <p role="alert" className="mt-3 text-sm text-bad">{typeof state === 'object' ? state.error : ''}</p>
      </div>
    </form>
  );
}
