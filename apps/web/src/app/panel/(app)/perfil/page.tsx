'use client';
import type { SessionUser } from '@athenea/contracts';
import { IconCamera } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { initials } from '@/components/avatar';
import { PasswordInput } from '@/components/login';
import { PhotoCrop } from '@/components/photo-crop';
import { Button, Field, Input, cx } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { useUnsavedGuard, without } from '@/lib/hooks';
import { useMe } from '@/lib/taste';

const SINCE = new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric', timeZone: 'America/Bogota' });
const ROW = 'grid gap-x-10 gap-y-5 border-t border-line py-8 first:border-0 first:pt-0 @2xl:grid-cols-[12rem_minmax(0,1fr)]';

export default function Profile() {
  const { data: user } = useMe();
  return user ? <Sheet key={user.id} user={user} /> : null;
}

function Sheet({ user }: { user: SessionUser }) {
  const [name, setName] = useState(user.name), [email, setEmail] = useState(user.email);
  return (
    <>
      <h1 className="text-xl tracking-[-0.015em]">Perfil</h1>
      <div className="mt-6 grid gap-x-12 gap-y-9 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <Card user={user} name={name.trim() || user.name} email={email.trim() || user.email} />
        <div className="@container min-w-0 max-w-[46rem]"><Details user={user} name={name} email={email} onName={setName} onEmail={setEmail} /><Password /></div>
      </div>
    </>
  );
}

/** El carné: cambia mientras se escribe. */
function Card({ user, name, email }: { user: SessionUser; name: string; email: string }) {
  const client = useQueryClient(), file = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<HTMLImageElement>(), [over, setOver] = useState(false);
  const save = useMutation({
    mutationFn: (jpg: string | null) => (jpg === null ? api<SessionUser>('/auth/photo', { method: 'DELETE' }) : api<SessionUser>('/auth/photo', { method: 'PUT', body: { image: jpg } })),
    onSuccess: (me, jpg) => { client.setQueryData<SessionUser>(['me'], (old) => old && { ...old, photo: me.photo }); close(); toast.success(jpg ? 'Foto guardada' : 'Foto quitada'); },
    onError: (e) => toast.error(e.message),
  });
  const close = () => setImage((old) => { if (old) URL.revokeObjectURL(old.src); return undefined; });
  const pick = async (chosen?: File) => {
    if (file.current) file.current.value = '';
    if (!chosen) return;
    const next = new Image(); next.src = URL.createObjectURL(chosen);
    try { await next.decode(); setImage(next); } catch { URL.revokeObjectURL(next.src); toast.error('Esa imagen no abre. Prueba con una JPG o PNG.'); }
  };
  return (
    <div className="self-start max-lg:flex max-lg:flex-wrap max-lg:items-end max-lg:gap-5 lg:sticky lg:top-8">
      <div onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void pick(e.dataTransfer.files[0]); }}
        className="entry relative isolate flex aspect-[4/5] w-full max-w-[17rem] flex-col justify-between overflow-hidden rounded-2xl p-6 text-white shadow-sheet">
        <span aria-hidden className="weave absolute inset-0 -z-10 text-azure [mask-image:radial-gradient(85%_70%_at_100%_0,#000,transparent)]" />
        <p className="text-lg font-semibold tracking-[-0.01em]">ATHENEA<span className="text-cyan">+</span></p>
        <button type="button" onClick={() => file.current?.click()} aria-label={user.photo ? 'Cambiar la foto' : 'Poner una foto'} className={cx('group relative size-32 self-start overflow-hidden rounded-3xl bg-white/10 outline-white transition-shadow duration-150', over ? 'shadow-[0_0_0_3px_var(--color-cyan)]' : 'shadow-[0_0_0_1px_rgb(255_255_255/0.16)]')}>
          {user.photo ? <img src={`/api${user.photo}`} alt="" className="size-full object-cover" /> : <span className="grid size-full place-items-center text-[2.75rem] font-semibold tracking-[-0.03em]">{initials(name)}</span>}
          <span aria-hidden className="absolute right-2 bottom-2 grid size-8 place-items-center rounded-full bg-night/80 transition-colors duration-150 group-hover:bg-night"><IconCamera size={17} /></span>
        </button>
        <div className="min-w-0"><p className="line-clamp-2 text-xl leading-tight font-semibold tracking-[-0.015em] [overflow-wrap:anywhere]">{name}</p><p className="mt-1 truncate text-mist" title={email}>{email}</p><p className="mt-3 text-xs text-mist">Aquí desde {SINCE.format(new Date(user.since))}</p></div>
      </div>
      <input ref={file} type="file" accept="image/*" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => void pick(e.target.files?.[0])} />
      <p className="mt-3 flex gap-2"><Button size="sm" onClick={() => file.current?.click()}>{user.photo ? 'Cambiar foto' : 'Poner una foto'}</Button>{user.photo ? <Button size="sm" variant="ghost" loading={save.isPending && save.variables === null} onClick={() => save.mutate(null)}>Quitar</Button> : null}</p>
      {image ? <PhotoCrop image={image} saving={save.isPending} onClose={close} onSave={(jpg) => save.mutate(jpg)} /> : null}
    </div>
  );
}

function Details({ user, name, email, onName, onEmail }: { user: SessionUser; name: string; email: string; onName: (v: string) => void; onEmail: (v: string) => void }) {
  const client = useQueryClient(), [errors, setErrors] = useState<Record<string, string>>({}), [current, setCurrent] = useState(''), [saving, setSaving] = useState(false);
  const moved = email.trim().toLowerCase() !== user.email, dirty = moved || name.trim() !== user.name;
  useUnsavedGuard(dirty);
  const touch = (key: string) => setErrors((e) => without(e, { [key]: '' }));
  const reset = () => { onName(user.name); onEmail(user.email); setCurrent(''); setErrors({}); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErrors({ name: 'Escribe tu nombre' });
    setSaving(true); setErrors({});
    try {
      const me = await api<SessionUser>('/auth/profile', { method: 'PUT', body: { name, email, ...(moved ? { current } : {}) } });
      client.setQueryData<SessionUser>(['me'], (old) => old && { ...old, name: me.name, email: me.email });
      onName(me.name); onEmail(me.email); setCurrent('');
      toast.success('Perfil guardado', moved ? { description: `Desde ahora entras con ${me.email}` } : undefined);
    } catch (cause) {
      const error = cause as ApiError;
      if (error.status === 401) setErrors({ current: error.message }); else if (error.issues?.some((i) => i.path === 'email')) setErrors({ email: 'Escribe un correo válido' }); else if (error.status === 409) setErrors({ email: 'Ese correo ya está en uso' }); else toast.error(error.message);
    }
    setSaving(false);
  };
  return (
    <form method="post" noValidate onSubmit={(e) => void submit(e)} className={ROW}>
      <h2 className="text-base">Tus datos</h2>
      <div className="flex max-w-md flex-col gap-4">
        <Field label="Nombre" error={errors.name}>{(p) => <Input {...p} name="name" autoComplete="name" maxLength={80} value={name} onChange={(e) => { onName(e.target.value); touch('name'); }} />}</Field>
        <Field label="Correo" error={errors.email} hint="Con este correo entras al panel.">{(p) => <Input {...p} name="email" type="email" autoComplete="username" maxLength={254} value={email} onChange={(e) => { onEmail(e.target.value); touch('email'); }} />}</Field>
        {moved ? <Field label="Contraseña actual" error={errors.current} hint="Para confirmar que eres tú quien cambia el correo.">{(p) => <PasswordInput {...p} className="h-9" name="current" autoComplete="current-password" maxLength={128} value={current} onChange={(e) => { setCurrent(e.target.value); touch('current'); }} />}</Field> : null}
        <p className="flex gap-2"><Button type="submit" variant={dirty ? 'primary' : 'secondary'} disabled={!dirty || (moved && !current)} loading={saving}>Guardar cambios</Button>{dirty ? <Button variant="ghost" onClick={reset}>Descartar</Button> : null}</p>
      </div>
    </form>
  );
}

function Password() {
  const [errors, setErrors] = useState<{ current?: string; password?: string; again?: string }>({}), [saving, setSaving] = useState(false), [ready, setReady] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget, { current, password, again } = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (password!.length < 8) return setErrors({ password: 'Usa al menos 8 caracteres' });
    if (password !== again) return setErrors({ again: 'Las contraseñas no coinciden' });
    setSaving(true); setErrors({});
    try { await api('/auth/password', { method: 'POST', body: { current, password } }); form.reset(); setReady(false); toast.success('Contraseña cambiada', { description: 'Se cerró la sesión en los demás equipos.' }); }
    catch (cause) { if (cause instanceof ApiError && cause.status === 401) setErrors({ current: cause.message }); else toast.error((cause as Error).message); }
    setSaving(false);
  };
  return (
    <form method="post" noValidate onSubmit={(e) => void submit(e)} onChange={(e) => { setErrors({}); setReady([...new FormData(e.currentTarget).values()].every(Boolean)); }} className={ROW}>
      <div><h2 className="text-base">Contraseña</h2><p className="mt-1 text-muted">Al cambiarla se cierra la sesión en los demás equipos.</p></div>
      <div className="flex max-w-md flex-col gap-4">
        <Field label="Contraseña actual" error={errors.current}>{(p) => <PasswordInput {...p} className="h-9" name="current" autoComplete="current-password" maxLength={128} />}</Field>
        <Field label="Contraseña nueva" error={errors.password} hint="Mínimo 8 caracteres">{(p) => <PasswordInput {...p} className="h-9" name="password" autoComplete="new-password" maxLength={128} />}</Field>
        <Field label="Repítela" error={errors.again}>{(p) => <PasswordInput {...p} className="h-9" name="again" autoComplete="new-password" maxLength={128} />}</Field>
        <p><Button type="submit" variant={ready ? 'primary' : 'secondary'} disabled={!ready} loading={saving}>Cambiar contraseña</Button></p>
      </div>
    </form>
  );
}
