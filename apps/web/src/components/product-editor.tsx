'use client';
import { IconAlertTriangle, IconCheck, IconPlus, IconTrash } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { ProductInput } from '@athenea/contracts';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { count, parseCop, priceRange } from '@/lib/format';
import { useCategories, useSave, useUnsavedGuard } from '@/lib/hooks';
import { flatten } from '@/lib/tree';
import type { PStatus, ProductFull } from '@/lib/types';
import { ImageInput } from './image-input';
import { PRODUCT_STATUS } from './labels';
import { Badge, Button, Confirm, Failed, Field, Input, PageHeader, Section, Select, Skeleton, Switch, Textarea, Thumb, cx } from './ui';

type Variant = { key: string; label: string; price: number | null; available: boolean };
interface Form { sku: string; name: string; description: string; categoryId: string; optionName: string; imageUrls: string[]; status: PStatus; position: number; variants: Variant[] }

const newVariant = (label = ''): Variant => ({ key: crypto.randomUUID(), label, price: null, available: true });
const EMPTY: Form = { sku: '', name: '', description: '', categoryId: '', optionName: '', imageUrls: [], status: 'DRAFT', position: 0, variants: [newVariant('Único')] };
const toForm = (p: ProductFull): Form => ({
  sku: p.sku, name: p.name, description: p.description ?? '', categoryId: p.categoryId, optionName: p.optionName ?? '', imageUrls: p.imageUrls, status: p.status, position: p.position,
  variants: p.variants.map(({ id, label, price, available }) => ({ key: id, label, price, available })),
});
const toBody = (f: Form) => ({ ...f, sku: f.sku || undefined, variants: f.variants.map(({ key: _, ...v }) => v) });
export interface Review { remaining: number; onPublished: () => void; onSkip: () => void }

export function ProductEditor({ id, review }: { id?: string; review?: Review }) {
  const { data, error, refetch } = useQuery({ queryKey: ['product', id], queryFn: () => api<ProductFull>(`/admin/catalog/products/${id}`), enabled: Boolean(id), staleTime: 0, gcTime: 0, refetchOnWindowFocus: false });
  if (error) return <Failed error={error} retry={() => void refetch()} />;
  if (id && !data) return <div role="status" aria-label="Cargando" className="space-y-5"><Skeleton className="h-8 w-72" /><Skeleton className="h-64" /><Skeleton className="h-40" /></div>;
  return <Editor id={id} initial={data ? toForm(data) : EMPTY} review={review} />;
}

function Editor({ id, initial, review }: { id?: string; initial: Form; review?: Review }) {
  const router = useRouter();
  const categories = useCategories();
  const [saved, setSaved] = useState(initial);
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [deleting, setDeleting] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);
  const patch = (change: Partial<Form>) => setForm((f) => ({ ...f, ...change }));
  const patchVariant = (key: string, change: Partial<Variant>) => setForm((f) => ({ ...f, variants: f.variants.map((v) => (v.key === key ? { ...v, ...change } : v)) }));

  const save = useSave(
    (next: Form) => api<ProductFull>(id ? `/admin/catalog/products/${id}` : '/admin/catalog/products', { method: id ? 'PUT' : 'POST', body: toBody(next) }),
    { refresh: ['products', 'dashboard', 'categories'], onSuccess: (product, next) => {
      setSaved(next); setForm(next);
      toast.success(next.status === 'ACTIVE' && saved.status !== 'ACTIVE' ? 'Producto publicado' : 'Cambios guardados');
      if (review && next.status !== 'DRAFT') review.onPublished();
      else if (!id) router.replace(`/panel/productos/${product.id}`);
    } },
  );
  const remove = useSave(() => api(`/admin/catalog/products/${id}`, { method: 'DELETE' }), { done: 'Producto eliminado', refresh: ['products', 'dashboard', 'categories'], onSuccess: () => { if (review) review.onPublished(); else router.replace('/panel/productos'); } });

  const submit = useCallback((status: PStatus = form.status) => {
    if (save.isPending) return;
    const next = { ...form, status };
    const result = ProductInput.safeParse(toBody(next));
    const found: Record<string, string> = {};
    if (!next.name.trim()) found.name = 'Escribe el nombre';
    if (!next.categoryId) found.categoryId = 'Elige una categoría';
    if (!result.success) for (const issue of result.error.issues) {
      const path = issue.path.join('.');
      const label = /^variants\.\d+\.label$/.test(path) ? 'Escribe el nombre de la opción' : /^variants\.\d+\.price$/.test(path) ? 'Máximo $ 100.000.000' : issue.message;
      found[path] ??= label;
    }
    setErrors(found);
    if (Object.keys(found).length) {
      toast.error('Falta corregir algo antes de guardar');
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    save.mutate(next);
  }, [form, save]);

  const main = review || form.status === 'DRAFT' ? 'ACTIVE' as const : form.status;
  const shortcut = useRef(() => submit(main));
  useEffect(() => { shortcut.current = () => submit(main); });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); shortcut.current(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const prices = form.variants.filter((v) => v.available && v.price !== null).map((v) => v.price!);
  const checks = [
    { ok: form.imageUrls.length > 0, yes: 'Tiene imagen', no: 'Falta la imagen' },
    { ok: form.variants.every((v) => v.price !== null), yes: 'Tiene precio', no: prices.length ? 'Hay opciones sin precio: dirán "Consultar"' : 'Sin precio: dirá "Consultar"' },
    { ok: form.description.trim().length > 0, yes: 'Tiene descripción', no: 'Falta la descripción' },
    { ok: form.variants.some((v) => v.available), yes: 'Tiene opciones disponibles', no: 'Todo está agotado' },
  ];
  const category = categories.data?.find((c) => c.id === form.categoryId);
  return (
    <>
      {review ? (
        <PageHeader title="Revisar productos" description={`Quedan ${count(review.remaining)} por revisar. Corrige lo que haga falta y publica; el siguiente aparece solo.`} back={{ href: '/panel/productos?estado=DRAFT', label: 'Salir de la revisión' }} />
      ) : <PageHeader title={saved.name || 'Nuevo producto'} back={{ href: '/panel/productos', label: 'Productos' }}><Badge tone={PRODUCT_STATUS[saved.status].tone}>{PRODUCT_STATUS[saved.status].label}</Badge></PageHeader>}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="space-y-7">
          <Section title="Información">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nombre" error={errors.name} className="sm:col-span-2">{(p) => <Input {...p} value={form.name} maxLength={200} onChange={(e) => patch({ name: e.target.value })} autoFocus={!id} />}</Field>
              <Field label="Categoría" error={errors.categoryId}>{(p) => (
                <Select {...p} value={form.categoryId} onChange={(e) => patch({ categoryId: e.target.value })}>
                  <option value="" disabled>Elige una categoría</option>{flatten(categories.data ?? []).map(({ category: c, path }) => <option key={c.id} value={c.id}>{path}</option>)}
                </Select>)}</Field>
              <Field label="SKU" error={errors.sku} hint={id ? 'Si lo cambias, la próxima carga masiva creará otro producto.' : 'Si lo dejas vacío, se crea solo.'}>{(p) => <Input {...p} value={form.sku} maxLength={80} onChange={(e) => patch({ sku: e.target.value })} />}</Field>
              <Field label="Descripción" error={errors.description} className="sm:col-span-2">{(p) => <Textarea {...p} rows={5} maxLength={10_000} value={form.description} onChange={(e) => patch({ description: e.target.value })} placeholder="Qué incluye, cuánto dura, condiciones de garantía…" />}</Field>
            </div>
          </Section>

          <Section title="Opciones y precios" description={'Una fila por cada duración, cantidad o plan. Si dejas el precio vacío, la página dirá "Consultar".'}>
            <Field label="¿Qué cambia entre las opciones?" className="mb-4 sm:max-w-64">{(p) => <Input {...p} value={form.optionName} maxLength={60} placeholder="Duración" onChange={(e) => patch({ optionName: e.target.value })} />}</Field>
            <ul className="divide-y divide-line border-y border-line">
              {form.variants.map((v, i) => (
                <li key={v.key} className="grid grid-cols-[minmax(0,1fr)_7.5rem_auto] items-start gap-2 py-2 sm:grid-cols-[minmax(0,1fr)_9rem_8.5rem_auto]">
                  <div><Input aria-label={`Opción ${i + 1}`} aria-invalid={errors[`variants.${i}.label`] ? true : undefined} value={v.label} maxLength={160} placeholder="30 días" onChange={(e) => patchVariant(v.key, { label: e.target.value })} />{errors[`variants.${i}.label`] ? <p className="mt-1 text-xs text-bad">{errors[`variants.${i}.label`]}</p> : null}</div>
                  <div className="relative">
                    <span className="pointer-events-none absolute top-2 left-2.5 text-muted" aria-hidden>$</span>
                    <Input aria-label={`Precio de ${v.label || `la opción ${i + 1}`}`} aria-invalid={errors[`variants.${i}.price`] ? true : undefined} inputMode="numeric" className="tnum pl-6 text-right" placeholder="Consultar" value={v.price === null ? '' : count(v.price)} onChange={(e) => patchVariant(v.key, { price: parseCop(e.target.value.slice(0, 13)) })} />
                    {errors[`variants.${i}.price`] ? <p className="mt-1 text-xs text-bad">{errors[`variants.${i}.price`]}</p> : null}
                  </div>
                  <div className="flex h-9 items-center gap-2 max-sm:order-last max-sm:col-span-3 sm:pl-2"><Switch checked={v.available} onChange={(available) => patchVariant(v.key, { available })} label={`${v.label || `Opción ${i + 1}`} disponible`} /><span className={v.available ? '' : 'text-muted'}>{v.available ? 'Disponible' : 'Agotado'}</span></div>
                  <Button variant="ghost" size="icon" aria-label={`Quitar ${v.label || `opción ${i + 1}`}`} disabled={form.variants.length === 1} onClick={() => setForm((f) => ({ ...f, variants: f.variants.filter((x) => x.key !== v.key) }))}><IconTrash size={16} /></Button>
                </li>
              ))}
            </ul>
            {errors.variants ? <p className="mt-2 text-xs text-bad" role="alert">{errors.variants}</p> : null}
            <Button size="sm" variant="ghost" className="mt-2 -ml-3 text-brand!" disabled={form.variants.length >= 100} onClick={() => setForm((f) => ({ ...f, variants: [...f.variants, newVariant()] }))}><IconPlus size={15} />Agregar opción</Button>
          </Section>

          <Section title="Imágenes" description="La primera es la que se ve en el catálogo."><ImageInput value={form.imageUrls} onChange={(update) => setForm((f) => ({ ...f, imageUrls: update(f.imageUrls) }))} /></Section>
          {id ? <Section title="Eliminar" description="Si solo quieres dejar de venderlo, archívalo: podrás recuperarlo." action={<Button variant="danger" onClick={() => setDeleting(true)}>Eliminar producto</Button>}>{null}</Section> : null}
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start" aria-label="Vista previa">
          <h2 className="mb-2 text-muted">Así se verá</h2>
          <div className="overflow-hidden rounded-xl border border-line">
            <Thumb src={form.imageUrls[0]} className="aspect-square w-full rounded-none border-0 border-b" />
            <div className="p-4"><p className="truncate text-xs text-muted">{category?.name ?? 'Sin categoría'}</p><p className="mt-0.5 font-medium text-ink [overflow-wrap:anywhere]">{form.name || 'Nombre del producto'}</p><p className="tnum mt-1.5 text-base font-semibold text-ink">{prices.length ? priceRange(Math.min(...prices), Math.max(...prices)) : 'Consultar'}</p></div>
          </div>
          <ul className="mt-4 space-y-1.5">
            {checks.map((c) => <li key={c.yes} className={cx('flex gap-2', c.ok ? 'text-muted' : 'text-warn')}>{c.ok ? <IconCheck size={16} className="mt-px shrink-0 text-ok" aria-hidden /> : <IconAlertTriangle size={16} className="mt-px shrink-0" aria-hidden />}{c.ok ? c.yes : c.no}</li>)}
          </ul>
        </aside>
      </div>

      <div className="sticky bottom-0 z-10 -mx-5 mt-8 flex flex-wrap items-center gap-2 border-t border-line bg-sheet px-5 py-3 sm:-mx-8 sm:px-8">
        {review ? <Button variant="ghost" onClick={() => { if (!dirty || window.confirm('Tienes cambios sin guardar. ¿Saltar y perderlos?')) review.onSkip(); }}>Saltar<span className="max-sm:hidden"> por ahora</span></Button> : id && form.status !== 'ARCHIVED' ? <Button variant="ghost" onClick={() => submit('ARCHIVED')}>Archivar</Button> : null}
        <span className="mr-auto text-muted max-sm:hidden" role="status">{dirty ? 'Cambios sin guardar' : ''}</span>
        {review || form.status === 'DRAFT' ? <Button className="max-sm:ml-auto" disabled={!dirty && Boolean(id)} onClick={() => submit('DRAFT')}>Guardar<span className="max-sm:hidden"> borrador</span></Button> : null}
        {form.status === 'ARCHIVED' ? <Button onClick={() => submit('ACTIVE')}>Volver a publicar</Button> : null}
        {review || form.status === 'DRAFT' ? <Button variant="primary" loading={save.isPending} title="Ctrl + Enter" onClick={() => submit('ACTIVE')}>{review ? 'Publicar y seguir' : 'Publicar'}</Button>
          : <Button variant="primary" loading={save.isPending} disabled={!dirty} title="Ctrl + Enter" onClick={() => submit()}>Guardar cambios</Button>}
      </div>
      <Confirm open={deleting} title={`¿Eliminar ${saved.name}?`} action="Eliminar" loading={remove.isPending} onClose={() => setDeleting(false)} onConfirm={() => remove.mutate(undefined)}>Desaparece de la página y no se puede recuperar. Las consultas anteriores se conservan.</Confirm>
    </>
  );
}
