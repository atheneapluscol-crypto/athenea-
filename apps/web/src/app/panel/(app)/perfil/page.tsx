'use client';
import type { SessionUser } from '@athenea/contracts';
import { IconCamera } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { initials } from '@/components/avatar';
import { CodeInput } from '@/components/login';
import { PhotoCrop } from '@/components/photo-crop';
import { Button, Field, Input, cx } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { useUnsavedGuard } from '@/lib/hooks';
import { useMe } from '@/lib/taste';

const SINCE = new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric', timeZone: 'America/Bogota' });
const ROW = 'grid gap-x-10 gap-y-5 border-t border-line py-8 first:border-0 first:pt-0 @2xl:grid-cols-[12rem_minmax(0,1fr)]';

export default function Profile() {
  const { data: user } = useMe();
  return user ? <Sheet key={user.id} user={user} /> : null;
}

function Sheet({ user }: { user: SessionUser }) {
  const [name, setName] = useState(user.name);
  return (
    <>
      <h1 className="text-xl tracking-[-0.015em]">Perfil</h1>
      <div className="mt-6 grid gap-x-12 gap-y-9 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <Card user={user} name={name.trim() || user.name} />
        <div className="@container min-w-0 max-w-[46rem]"><Details user={user} name={name} onName={setName} /><Code /></div>
      </div>
    </>
  );
}

/** El carné: cambia mientras se escribe. */
function Card({ user, name }: { user: SessionUser; name: string }) {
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
        <div className="min-w-0"><p className="line-clamp-2 text-xl leading-tight font-semibold tracking-[-0.015em] [overflow-wrap:anywhere]">{name}</p><p className="mt-3 text-xs text-mist">Aquí desde {SINCE.format(new Date(user.since))}</p></div>
      </div>
      <input ref={file} type="file" accept="image/*" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => void pick(e.target.files?.[0])} />
      <p className="mt-3 flex gap-2"><Button size="sm" onClick={() => file.current?.click()}>{user.photo ? 'Cambiar foto' : 'Poner una foto'}</Button>{user.photo ? <Button size="sm" variant="ghost" loading={save.isPending && save.variables === null} onClick={() => save.mutate(null)}>Quitar</Button> : null}</p>
      {image ? <PhotoCrop image={image} saving={save.isPending} onClose={close} onSave={(jpg) => save.mutate(jpg)} /> : null}
    </div>
  );
}

function Details({ user, name, onName }: { user: SessionUser; name: string; onName: (v: string) => void }) {
  const client = useQueryClient(), [error, setError] = useState<string>(), [saving, setSaving] = useState(false);
  const dirty = name.trim() !== user.name;
  useUnsavedGuard(dirty);
  const change = (v: string) => { onName(v); setError(undefined); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Escribe tu nombre');
    setSaving(true);
    try {
      const me = await api<SessionUser>('/auth/profile', { method: 'PUT', body: { name } });
      client.setQueryData<SessionUser>(['me'], (old) => old && { ...old, name: me.name });
      onName(me.name); toast.success('Perfil guardado');
    } catch (cause) { toast.error((cause as Error).message); }
    setSaving(false);
  };
  return (
    <form method="post" noValidate onSubmit={(e) => void submit(e)} className={ROW}>
      <h2 className="text-base">Tus datos</h2>
      <div className="flex max-w-md flex-col gap-4">
        <Field label="Nombre" error={error}>{(p) => <Input {...p} name="name" autoComplete="name" maxLength={80} value={name} onChange={(e) => change(e.target.value)} />}</Field>
        <p className="flex gap-2"><Button type="submit" variant={dirty ? 'primary' : 'secondary'} disabled={!dirty} loading={saving}>Guardar cambios</Button>{dirty ? <Button variant="ghost" onClick={() => change(user.name)}>Descartar</Button> : null}</p>
      </div>
    </form>
  );
}

/** El código nuevo lo inventa el sistema y se ve una sola vez, aquí. */
function Code() {
  const [current, setCurrent] = useState(''), [error, setError] = useState<string>(), [saving, setSaving] = useState(false), [fresh, setFresh] = useState<string>();
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setSaving(true);
    try { setFresh((await api<{ code: string }>('/auth/code', { method: 'POST', body: { current } })).code); setCurrent(''); }
    catch (cause) { if (cause instanceof ApiError && cause.status === 401) setError(cause.message); else toast.error((cause as Error).message); }
    setSaving(false);
  };
  return (
    <form method="post" noValidate onSubmit={(e) => void submit(e)} className={ROW}>
      <div><h2 className="text-base">Código de acceso</h2><p className="mt-1 text-muted">Es lo único que se pide para entrar. Si crees que alguien más lo tiene, crea otro.</p></div>
      {fresh ? (
        <div role="status" className="flex max-w-md flex-col gap-4">
          <p className="text-muted">Este es tu código nuevo. Guárdalo ahora, porque no se vuelve a mostrar. El anterior ya no sirve y se cerró la sesión en los demás equipos.</p>
          <p className="tnum rounded-xl border border-line bg-wash px-4 py-3 text-lg font-semibold tracking-[0.06em] text-ink select-all">{fresh}</p>
          <p className="flex gap-2"><Button variant="primary" onClick={() => void navigator.clipboard.writeText(fresh).then(() => toast.success('Código copiado'))}>Copiar código</Button><Button variant="ghost" onClick={() => setFresh(undefined)}>Ya lo guardé</Button></p>
        </div>
      ) : (
        <div className="flex max-w-md flex-col gap-4">
          <Field label="Código actual" error={error} hint="Para confirmar que eres tú quien lo cambia.">{(p) => <CodeInput {...p} className="h-9" name="current" value={current} onChange={(e) => { setCurrent(e.target.value); setError(undefined); }} />}</Field>
          <p><Button type="submit" variant={current ? 'primary' : 'secondary'} disabled={!current} loading={saving}>Crear código nuevo</Button></p>
        </div>
      )}
    </form>
  );
}
