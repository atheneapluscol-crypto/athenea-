'use client';
import { CategoryInput } from '@athenea/contracts';
import { IconArrowLeft, IconChevronLeft, IconChevronRight, IconExternalLink, IconPlus, IconTrash } from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';
import { toast } from 'sonner';
import { api, query } from '@/lib/api';
import { plain, sentenceCase } from '@/lib/copy';
import { useDraft } from '@/lib/draft';
import { SITE_URL } from '@/lib/env';
import { count, plural } from '@/lib/format';
import { useCategories, useSave, useUnsavedGuard } from '@/lib/hooks';
import { descendants, flatten, onPage } from '@/lib/tree';
import type { Category, Counted, PStatus, ProductRow } from '@/lib/types';
import { Covers, WHY, useCategoryOrder } from './category-parts';
import { LeaveDialog, useSubmitKey } from './leave';
import { Photos } from './photos';
import { Picker } from './picker';
import { Badge, Button, Confirm, Failed, Field, Skeleton, Switch, Textarea, Thumb, buttonClass, cx } from './ui';

const REFRESH = ['categories', 'products', 'dashboard'];
interface Form { name: string; description: string; imageUrl: string | null; parentId: string; isActive: boolean }

export function CategoryEditor({ id, inside = '' }: { id?: string; inside?: string }) {
  const { data, error, refetch } = useCategories();
  if (error && !data) return <Failed error={error} retry={() => void refetch()} />;
  if (!data) return <div role="status" aria-label="Cargando" className="space-y-6"><Skeleton className="h-7 w-40" /><Skeleton className="h-12" /><Skeleton className="h-24" /><Skeleton className="h-48" /></div>;
  const category = data.find((c) => c.id === id);
  if (id && !category) return <Failed error={new Error('Esta categoría ya no existe.')} retry={() => void refetch()} />;
  return <Editor category={category} all={data} inside={data.some((c) => c.id === inside) ? inside : ''} />;
}

function Editor({ category, all, inside }: { category?: Category; all: Category[]; inside: string }) {
  const router = useRouter(), client = useQueryClient();
  const move = useCategoryOrder(all);
  const { saved, form, setForm, settle, dirty } = useDraft<Form>({ name: category?.name ?? '', description: category?.description ?? '', imageUrl: category?.imageUrl ?? null, parentId: category?.parentId ?? inside, isActive: category?.isActive ?? true });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [deleting, setDeleting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [leaving, setLeaving] = useState<string>();
  const goOn = useUnsavedGuard(dirty, setLeaving);
  useLayoutEffect(() => { window.scrollTo(0, 0); }, []);
  const patch = (change: Partial<Form>) => setForm((f) => ({ ...f, ...change }));
  const id = category?.id;

  const save = useSave(({ sent }: { sent: Form; to?: string }) => {
    const parentId = sent.parentId || null, siblings = all.filter((c) => c.parentId === parentId && c.id !== id);
    // Al llegar a otro sitio queda de última; si no se mudó, conserva su puesto de ahora
    const position = category && category.parentId === parentId ? category.position : Math.max(-1, ...siblings.map((c) => c.position)) + 1;
    return api<Category>(id ? `/admin/catalog/categories/${id}` : '/admin/catalog/categories', { method: id ? 'PUT' : 'POST', body: { ...sent, parentId, position, slug: category?.slug } });
  }, { refresh: REFRESH, onSuccess: (stored, { sent, to }) => {
    // Recién creada, su ficha se abre antes de que vuelva la lista
    if (!id) client.setQueryData<Category[]>(['categories'], (c) => c && [...c, { ...stored, published: 0, _count: { products: 0 } }]);
    settle(sent, sent);
    toast.success(id ? 'Cambios guardados' : 'Categoría creada');
    if (to) goOn(to);
    else if (!id) router.replace(`/panel/categorias/${stored.id}`);
  } });
  const remove = useSave(() => api(`/admin/catalog/categories/${id}`, { method: 'DELETE' }), { done: 'Categoría eliminada', refresh: REFRESH, onSuccess: () => router.replace('/panel/categorias') });
  const submit = (to?: string) => {
    if (save.isPending || uploading) return;
    const result = CategoryInput.safeParse({ ...form, parentId: form.parentId || null });
    const found: Record<string, string> = {};
    if (!result.success) for (const issue of result.error.issues) found[issue.path.join('.')] ??= issue.message;
    if (!form.name.trim()) found.name = 'Escribe el nombre';
    setErrors(found);
    if (Object.keys(found).length) {
      toast.error('Falta corregir algo antes de guardar');
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
    } else save.mutate({ sent: form, to });
  };
  useSubmitKey(() => { if (dirty && !leaving && !deleting) submit(); });

  const states = onPage(all), here = id ? states.get(id) : undefined;
  const why = here && WHY[here.state];
  const blocked = id ? descendants(all, id) : new Set<string>();
  const children = all.filter((c) => c.parentId === id), siblings = all.filter((c) => c.parentId === (category?.parentId ?? null));
  const at = siblings.findIndex((c) => c.id === id), parent = all.find((c) => c.id === category?.parentId);
  const used = Boolean(category && (category._count.products || children.length));
  const read = sentenceCase(form.name.trim());
  const step = (by: -1 | 1, label: string, Icon: typeof IconChevronLeft) => <Button variant="ghost" size="icon" aria-label={label} title={label} disabled={!siblings[at + by]} onClick={() => void move(id!, category!.parentId, by < 0 ? siblings[at - 1]!.id : siblings[at + 2]?.id ?? null)}><Icon size={18} /></Button>;
  return (
    <article inert={save.isPending && (!id || Boolean(save.variables.to))} className="@container min-w-0">
      <h1 className="sr-only">{saved.name || 'Nueva categoría'}</h1>
      <div className="mb-5 flex min-h-9 items-center gap-2">
        <Link href="/panel/categorias" aria-label="Volver a las categorías" className={cx(buttonClass({ variant: 'ghost', size: 'icon' }), '-ml-2 xl:hidden')}><IconArrowLeft size={18} /></Link>
        {here ? <Badge tone={here.state === 'shown' ? 'ok' : here.state === 'empty' || here.state === 'opening' ? 'warn' : 'idle'}>{why ?? 'En la página'}</Badge> : <p className="text-base font-semibold text-ink">{form.parentId ? 'Nueva categoría' : 'Nueva línea'}</p>}
        {here?.state === 'shown' || here?.state === 'opening' ? <a href={`/categoria/${category!.slug}`} target="_blank" rel="noopener" className={cx(buttonClass({ variant: 'ghost', size: 'sm' }), 'ml-auto')}><IconExternalLink size={16} aria-hidden />Ver en la página</a> : null}
      </div>

      <div className="space-y-9">
        <div className="grid gap-x-6 gap-y-4 @xl:grid-cols-2">
          <Field label="Nombre" error={errors.name} className="@xl:col-span-2" hint={read && read !== form.name.trim() ? <>En la página se lee <span className="font-medium text-ink">{read}</span></> : undefined}>
            {(p) => <Textarea {...p} rows={1} value={form.name} maxLength={120} autoFocus={!id} onChange={(e) => patch({ name: e.target.value.replace(/\n/g, ' ') })} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} className="field-sizing-content min-h-0! resize-none! py-2! text-lg! leading-snug font-semibold" />}
          </Field>
          <Field label="Dentro de">
            {(p) => <Picker id={p.id} label="Dentro de" value={form.parentId} onChange={(parentId) => patch({ parentId })} options={[{ value: '', label: 'Ninguna: es una línea', depth: 0 }, ...flatten(all).filter((i) => !blocked.has(i.category.id)).map(({ category: c, depth, path }) => ({ value: c.id, depth, label: sentenceCase(c.name), full: path.split(' › ').map(sentenceCase).join(' › ') }))]} />}
          </Field>
          {category && form.parentId === saved.parentId && siblings.length > 1 ? (
            <div role="group" aria-label="Puesto">
              <p className="mb-1.5 font-medium text-ink">Puesto</p>
              <div className="flex h-9 items-center gap-1 pointer-coarse:h-11">
                <span className="-ml-2.5 flex">{step(-1, 'Un puesto antes', IconChevronLeft)}</span>
                <span className="tnum" role="status">{at + 1} de {siblings.length}<span className="text-muted">{parent ? ` en ${sentenceCase(parent.name)}` : ' líneas'}</span></span>
                {step(1, 'Un puesto después', IconChevronRight)}
              </div>
            </div>
          ) : null}
          <div className="flex items-start gap-3 @xl:col-span-2">
            <span className="pt-px"><Switch checked={form.isActive} onChange={(isActive) => patch({ isActive })} label="Visible en la página" /></span>
            <p className="text-ink">Visible en la página<span className="block text-xs text-muted">{!form.isActive ? `Oculta${children.length ? ', con todo lo que tiene dentro' : ''}. Sus productos tampoco se ven.` : here?.state === 'above' ? 'Aun así no se ve, porque la línea donde está quedó oculta.' : here?.state === 'empty' ? 'Aparecerá sola cuando tenga un producto publicado.' : here?.state === 'opening' ? 'Ya sale, con el aviso de que se están subiendo los productos. Lo que publiques aparece ahí.' : 'Si la ocultas, tampoco se ven sus productos.'}</span></p>
          </div>
        </div>

        {category ? <Products category={category} published={here!.published} /> : null}

        {category ? (
          <section className={children.length ? undefined : 'flex flex-wrap items-center gap-x-3'}>
            <h2 className={cx('text-base', children.length > 0 && 'mb-3')}>Categorías dentro</h2>
            {children.length ? <Covers parent={category} inside={children} states={states} all={all} move={move} />
              : <><p className="mr-auto text-muted">Ninguna</p><Link href={`/panel/categorias/nueva?dentro=${category.id}`} className={cx(buttonClass({ variant: 'ghost', size: 'sm' }), '-mr-3')}><IconPlus size={16} aria-hidden />Agregar una</Link></>}
          </section>
        ) : null}

        <section>
          <h2 className="text-base">Al compartir el enlace</h2>
          <p className="mt-0.5 mb-4 text-muted">La foto y el texto que se ven en WhatsApp y en Google.</p>
          <div className="grid gap-x-8 gap-y-5 @xl:grid-cols-[11rem_minmax(0,1fr)]">
            <Photos onBusy={setUploading} max={1} alt="Foto de la categoría" value={form.imageUrl ? [form.imageUrl] : []} onChange={(update) => setForm((f) => ({ ...f, imageUrl: update(f.imageUrl ? [f.imageUrl] : [])[0] ?? null }))} />
            <div className="min-w-0 space-y-4">
              <Field label="Texto" error={errors.description} hint="Se alcanzan a ver unas 160 letras.">{(p) => <Textarea {...p} maxLength={2000} value={form.description} onChange={(e) => patch({ description: e.target.value })} placeholder="Qué encuentra el cliente aquí" className="field-sizing-content max-h-60 min-h-20!" />}</Field>
              <Shared name={read || 'Nombre de la categoría'} text={plain(form.description).slice(0, 160) || `${read || 'Categoría'} para vender con ATHENEA+: precios y plazos${here?.published ? ` de ${plural(here.published, 'producto', 'productos')}` : ''}.`} image={form.imageUrl} />
            </div>
          </div>
        </section>

        {category ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-5">
            <Button variant="ghost" className="-ml-3 hover:text-bad" disabled={used} onClick={() => setDeleting(true)}><IconTrash size={16} aria-hidden />Eliminar categoría</Button>
            {used ? <p className="text-muted">Para eliminarla, primero mueve lo que tiene dentro.</p> : null}
          </div>
        ) : null}
      </div>

      <div className="sticky bottom-0 z-20 mt-8 flex items-center gap-2 border-t border-line bg-sheet py-3 max-xl:-mx-5 max-xl:px-5 sm:max-xl:-mx-8 sm:max-xl:px-8">
        <p className="mr-auto" role="status">{dirty ? <span className="text-ink">Cambios sin guardar</span> : id ? <span className="text-muted">Todo guardado</span> : null}</p>
        {dirty && id ? <Button variant="ghost" onClick={() => { setForm(saved); setErrors({}); }}>Descartar</Button> : null}
        <Button variant="primary" loading={save.isPending || uploading} disabled={Boolean(id) && !dirty} title="Ctrl + Enter" onClick={() => submit()}>{id ? 'Guardar cambios' : form.parentId ? 'Crear categoría' : 'Crear línea'}</Button>
      </div>
      <LeaveDialog to={leaving} busy={save.isPending || uploading} name={saved.name || 'Esta categoría'} onStay={() => setLeaving(undefined)} onDiscard={(to) => { setLeaving(undefined); setForm(saved); goOn(to); }} onSave={(to) => { setLeaving(undefined); submit(to); }} />
      <Confirm open={deleting} title={`¿Eliminar ${saved.name}?`} action="Eliminar" loading={remove.isPending} onClose={() => setDeleting(false)} onConfirm={() => remove.mutate(undefined)}>No tiene nada dentro, así que nada más cambia.</Confirm>
    </article>
  );
}

/** Lo que vende la categoría, contando lo de adentro. */
function Products({ category: c, published }: { category: Category; published: number }) {
  const url = `/admin/catalog/products${query({ category: c.slug, pageSize: 8 })}`;
  const { data, error, refetch } = useQuery({ queryKey: ['products', 'inside', c.id], queryFn: () => api<Counted<ProductRow, PStatus>>(url) });
  const list = `/panel/productos?categoria=${c.slug}`, waiting = data?.counts.DRAFT ?? 0;
  return (
    <section>
      <div className="mb-3 flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-base">Productos</h2>
        <p className="tnum mr-auto text-muted">{count(published)} en la página{waiting ? `, ${count(waiting)} sin publicar` : ''}</p>
        {data?.total ? <Link href={list} className="inline-flex items-center gap-1 font-medium text-brand hover:text-ink">Ver {data.total > 1 ? `los ${count(data.total)}` : 'el producto'}<IconChevronRight size={16} aria-hidden /></Link> : null}
      </div>
      {error && !data ? <Failed error={error} retry={() => void refetch()} /> : <ul className="grid grid-cols-4 gap-2 @xl:grid-cols-8">
        {data ? data.items.map((p) => <li key={p.id}><Link href={`/panel/productos/${p.id}?categoria=${c.slug}`} title={p.name} aria-label={`Editar ${p.name}`} className="block rounded-xl"><Thumb src={p.imageUrls[0]} className="aspect-square w-full rounded-xl border-0! bg-canvas transition-shadow duration-150 hover:shadow-[0_0_0_2px_var(--color-ink)]" /></Link></li>)
          : Array.from({ length: 8 }, (_, i) => <li key={i}><Skeleton className="aspect-square rounded-xl" /></li>)}
        {data && data.total < 8 ? <li><Link href={`/panel/productos/nuevo?categoria=${c.slug}`} aria-label="Agregar un producto aquí" title="Agregar un producto aquí" className="grid aspect-square place-items-center rounded-xl border border-dashed border-ink/20 text-muted transition-colors duration-150 hover:border-brand hover:text-brand"><IconPlus size={20} aria-hidden /></Link></li> : null}
      </ul>}
    </section>
  );
}

/** El enlace como llega a un chat. */
function Shared({ name, text, image }: { name: string; text: string; image: string | null }) {
  return (
    <figure>
      <figcaption className="mb-1.5 font-medium text-ink">Así llega</figcaption>
      <div className="flex max-w-md gap-3 rounded-2xl rounded-tl-sm bg-canvas p-2">
        <Thumb src={image} className="size-20 rounded-xl border-0! bg-sheet" />
        <div className="min-w-0 flex-1 py-1 pr-2"><p className="truncate font-semibold text-ink">{name}</p><p className="line-clamp-2 text-xs text-text [overflow-wrap:anywhere]">{text}</p><p className="mt-0.5 truncate text-xs text-muted">{new URL(SITE_URL).host}</p></div>
      </div>
    </figure>
  );
}
