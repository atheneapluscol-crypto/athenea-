'use client';
import { ProductInput } from '@athenea/contracts';
import { IconArchive, IconArrowLeft, IconChevronLeft, IconChevronRight, IconExternalLink, IconPencil, IconTrash } from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type SetStateAction } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { sentenceCase } from '@/lib/copy';
import { count } from '@/lib/format';
import { useCategories, useSave, useUnsavedGuard } from '@/lib/hooks';
import { productName } from '@/lib/product';
import { neighbours, useProductHref, useProductList } from '@/lib/product-list';
import { flatten } from '@/lib/tree';
import type { PStatus, ProductFull } from '@/lib/types';
import { fromSaved, newVariant, toSaved, type Variant } from '@/lib/variants';
import { PRODUCT_STATUS } from './labels';
import { Picker } from './picker';
import { ProductPhotos } from './product-photos';
import { ProductPrices } from './product-prices';
import { Prose } from './site/prose';
import { Badge, Button, Confirm, Dialog, Failed, Field, Input, Skeleton, Textarea, buttonClass, cx } from './ui';

interface Form { sku: string; name: string; description: string; categoryId: string; optionName: string; imageUrls: string[]; status: PStatus; position: number; variants: Variant[] }
const EMPTY: Form = { sku: '', name: '', description: '', categoryId: '', optionName: '', imageUrls: [], status: 'DRAFT', position: 0, variants: [newVariant('Único')] };
const toForm = (p: ProductFull): Form => ({
  sku: p.sku, name: p.name, description: p.description ?? '', categoryId: p.categoryId, optionName: p.optionName ?? '', imageUrls: p.imageUrls, status: p.status, position: p.position, variants: p.variants.map(fromSaved),
});
const toBody = (f: Form) => ({ ...f, sku: f.sku || undefined, variants: f.variants.map(toSaved) });
const load = (id: string) => ({ queryKey: ['product', id], queryFn: () => api<ProductFull>(`/admin/catalog/products/${id}`), staleTime: 15_000 });
const REFRESH = ['products', 'dashboard', 'categories'];

export function ProductEditor({ id }: { id?: string }) {
  const { data, error, refetch, isStale, isFetchedAfterMount } = useQuery({ ...load(id ?? ''), enabled: Boolean(id), refetchOnWindowFocus: false });
  // Se empieza a editar con lo último guardado y después nada lo cambia por debajo
  const [product, setProduct] = useState<ProductFull>();
  if (!product && data && (isFetchedAfterMount || !isStale)) setProduct(data);
  if (error && !product) return <Failed error={error} retry={() => void refetch()} />;
  if (id && !product) return <div role="status" aria-label="Cargando" className="space-y-6"><Skeleton className="h-7 w-32" /><div className="grid gap-8 sm:grid-cols-[14rem_1fr]"><Skeleton className="aspect-square w-full" /><div className="space-y-4"><Skeleton className="h-9 w-3/4" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div></div></div>;
  return <Editor product={product} />;
}

function Editor({ product }: { product?: ProductFull }) {
  const id = product?.id;
  const router = useRouter(), client = useQueryClient();
  const categories = useCategories();
  const href = useProductHref();
  const { items, total, filters } = useProductList();
  const [initial] = useState(() => (product ? toForm(product) : EMPTY));
  const [saved, setSaved] = useState(initial);
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [deleting, setDeleting] = useState(false);
  const [leaving, setLeaving] = useState<string>();
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  useUnsavedGuard(dirty, setLeaving);
  const patch = (change: Partial<Form>) => setForm((f) => ({ ...f, ...change }));

  // Por revisar, sin foto y sin precio son colas: al resolver uno se pasa al siguiente
  const draft = saved.status === 'DRAFT';
  const queue = Boolean(id) && (filters.status === 'DRAFT' || Boolean(filters.issue));
  const { at, prev, next } = neighbours(items, id ?? '', queue);
  const nextId = next?.id;
  // El siguiente ya viene en camino: al publicar aparece de una vez
  useEffect(() => { if (nextId) void client.prefetchQuery(load(nextId)); }, [client, nextId]);
  useLayoutEffect(() => { window.scrollTo(0, 0); }, []);
  const advance = () => router.push(next ? href(next.id) : href());

  const save = useSave(
    ({ form: sent }: { form: Form; to?: string }) => api<ProductFull>(id ? `/admin/catalog/products/${id}` : '/admin/catalog/products', { method: id ? 'PUT' : 'POST', body: toBody(sent) }),
    { refresh: REFRESH, onSuccess: (stored, { form: sent, to }) => {
      client.setQueryData(['product', stored.id], stored);
      setSaved(sent); setForm(sent);
      toast.success(sent.status === 'ARCHIVED' && saved.status !== 'ARCHIVED' ? 'Producto archivado' : sent.status === 'ACTIVE' && saved.status !== 'ACTIVE' ? 'Producto publicado' : 'Cambios guardados');
      if (to) router.push(to);
      else if (queue && sent.status !== 'DRAFT') advance();
      else if (!id) router.replace(href(stored.id));
    } },
  );
  const remove = useSave(() => api(`/admin/catalog/products/${id}`, { method: 'DELETE' }), { done: 'Producto eliminado', refresh: REFRESH, onSuccess: () => (queue ? advance() : router.replace(href())) });

  const submit = useCallback((status: PStatus = form.status, to?: string) => {
    if (save.isPending) return;
    const sent = { ...form, status };
    const result = ProductInput.safeParse(toBody(sent));
    const found: Record<string, string> = {};
    if (!sent.name.trim()) found.name = 'Escribe el nombre';
    if (!sent.categoryId) found.categoryId = 'Elige una categoría';
    if (!result.success) for (const issue of result.error.issues) {
      const path = issue.path.join('.');
      found[path] ??= /^variants\.\d+\.label$/.test(path) ? 'Escribe el nombre de la opción' : /^variants\.\d+\.price$/.test(path) ? 'Máximo $ 100.000.000' : issue.message;
    }
    setErrors(found);
    if (Object.keys(found).length) {
      toast.error('Falta corregir algo antes de guardar');
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    save.mutate({ form: sent, to });
  }, [form, save]);

  const main = draft ? 'ACTIVE' as const : form.status;
  const shortcut = useRef(() => submit(main));
  useEffect(() => { shortcut.current = () => { if (!leaving && !deleting) submit(main); }; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); shortcut.current(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const read = productName(form.name);
  const priced = form.variants.filter((v) => v.price !== null).length;
  const missing = [
    form.imageUrls.length ? null : 'la foto',
    priced === form.variants.length ? null : priced ? `${form.variants.length - priced} de ${form.variants.length} precios` : 'el precio',
    form.description.trim() ? null : 'la descripción',
  ].filter((x) => x !== null);
  const soldOut = form.variants.every((v) => !v.available);
  const state = PRODUCT_STATUS[saved.status];
  const step = (to: { id: string } | undefined, label: string, Icon: typeof IconChevronLeft) => (to
    ? <Link href={href(to.id)} aria-label={label} title={label} className={buttonClass({ variant: 'ghost', size: 'icon' })}><Icon size={18} /></Link>
    : <span aria-hidden className="grid size-9 place-items-center text-line-strong"><Icon size={18} /></span>);

  return (
    <article className="@container min-w-0">
      <h1 className="sr-only">{saved.name || 'Nuevo producto'}</h1>
      <div className="mb-5 flex min-h-9 items-center gap-2">
        <Link href={href()} scroll={false} aria-label="Volver al catálogo" className={cx(buttonClass({ variant: 'ghost', size: 'icon' }), '-ml-2 xl:hidden')}><IconArrowLeft size={18} /></Link>
        {id ? <span role="status"><Badge tone={state.tone}>{queue && draft && filters.status === 'DRAFT' ? `Quedan ${count(total)} por revisar` : state.label}</Badge></span> : <p className="text-base font-semibold text-ink">Nuevo producto</p>}
        {queue && filters.issue ? <p className="tnum text-muted">{filters.issue === 'no_image' ? `${count(total)} sin foto` : `${count(total)} sin precio`}</p> : null}
        <span className="ml-auto flex items-center">
          {product && saved.status === 'ACTIVE' ? <a href={`/producto/${product.slug}`} target="_blank" rel="noopener" className={buttonClass({ variant: 'ghost', size: 'sm' })}><IconExternalLink size={16} aria-hidden /><span className="max-sm:sr-only">Ver en la página</span></a> : null}
          {id && at >= 0 ? <>{step(prev, 'Producto anterior', IconChevronLeft)}<span className="tnum text-muted max-sm:hidden">{count(at + 1)} de {count(total)}</span>{step(items[at + 1], 'Producto siguiente', IconChevronRight)}</> : null}
        </span>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-6 @xl:grid-cols-[13.5rem_minmax(0,1fr)] @3xl:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="@xl:sticky @xl:top-6 @xl:self-start"><ProductPhotos value={form.imageUrls} onChange={(update) => setForm((f) => ({ ...f, imageUrls: update(f.imageUrls) }))} /></div>
        <div className="space-y-8">
          <div>
            <Field label="Nombre" error={errors.name} hint={read.full && read.full !== form.name.trim() ? <>En la página se lee <span className="font-medium text-ink">{read.title}</span>{read.detail ? `, ${read.detail}` : ''}</> : undefined}>
              {(p) => <Textarea {...p} rows={1} value={form.name} maxLength={200} autoFocus={!id} onChange={(e) => patch({ name: e.target.value.replace(/\n/g, ' ') })} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} className="field-sizing-content min-h-0! resize-none! py-2! text-lg! leading-snug font-semibold" />}
            </Field>
            <Field label="Categoría" error={errors.categoryId} className="mt-4">
              {(p) => <Picker id={p.id} label="Categoría" invalid={p['aria-invalid']} placeholder="Elige una categoría" value={form.categoryId} onChange={(categoryId) => patch({ categoryId })} options={flatten(categories.data ?? []).map(({ category: c, depth, path }) => ({ value: c.id, depth, label: sentenceCase(c.name), full: path.split(' › ').map(sentenceCase).join(' › ') }))} />}
            </Field>
          </div>
          <ProductPrices variants={form.variants} reason={form.optionName} errors={errors} onReason={(optionName) => patch({ optionName })} onChange={(change: SetStateAction<Variant[]>) => setForm((f) => ({ ...f, variants: typeof change === 'function' ? change(f.variants) : change }))} />
          <Description key={String(saved === initial)} value={form.description} error={errors.description} onChange={(description) => patch({ description })} />
          <div className="border-t border-line pt-5">
            <Field label="Código (SKU)" error={errors.sku} hint={id ? 'La carga masiva reconoce el producto por este código. Si lo cambias, creará otro.' : 'Si lo dejas vacío, se crea solo.'} className="max-w-96">{(p) => <Input {...p} value={form.sku} maxLength={80} onChange={(e) => patch({ sku: e.target.value })} />}</Field>
            {id ? <div className="mt-5 -ml-3 flex flex-wrap gap-1">
              {saved.status === 'ARCHIVED' ? null : <Button variant="ghost" onClick={() => submit('ARCHIVED')}><IconArchive size={16} aria-hidden />Archivar</Button>}
              <Button variant="ghost" className="hover:text-bad" onClick={() => setDeleting(true)}><IconTrash size={16} aria-hidden />Eliminar producto</Button>
            </div> : null}
          </div>
        </div>
      </div>

      <div className="sticky bottom-0 z-20 mt-8 flex flex-wrap items-center gap-2 border-t border-line bg-sheet py-3 max-xl:-mx-5 max-xl:px-5 sm:max-xl:-mx-8 sm:max-xl:px-8">
        <p className="mr-auto min-w-0 max-sm:w-full" role="status">
          {dirty ? <span className="text-ink">Cambios sin guardar</span> : null}{dirty && missing.length ? <span className="text-muted"> · </span> : null}
          {missing.length ? <span className="text-warn">Falta {missing.length > 1 ? `${missing.slice(0, -1).join(', ')} y ${missing.at(-1)}` : missing[0]}</span> : dirty ? null : <span className="text-muted">{soldOut ? 'Todo está agotado' : 'Está completo'}</span>}
        </p>
        {queue && next ? <Link href={href(next.id)} className={buttonClass({ variant: 'ghost' })}>Saltar</Link> : null}
        {draft ? <Button disabled={!dirty && Boolean(id)} onClick={() => submit('DRAFT')}><span>Guardar<span className="max-sm:hidden"> borrador</span></span></Button> : null}
        {saved.status === 'ARCHIVED' ? <Button onClick={() => submit('ACTIVE')}>Volver a publicar</Button> : null}
        <Button variant="primary" className="max-sm:ml-auto" loading={save.isPending} disabled={!draft && !dirty} title="Ctrl + Enter" onClick={() => submit(main)}>{draft ? (queue && next ? 'Publicar y seguir' : 'Publicar') : queue && next ? 'Guardar y seguir' : 'Guardar cambios'}</Button>
      </div>

      <Dialog open={Boolean(leaving)} title="Tienes cambios sin guardar" onClose={() => setLeaving(undefined)} actions={<>
        <Button variant="ghost" className="mr-auto -ml-3" onClick={() => setLeaving(undefined)}>Quedarme</Button>
        <Button onClick={() => { const to = leaving!; setLeaving(undefined); setForm(saved); router.push(to); }}>Descartar</Button>
        <Button variant="primary" autoFocus onClick={() => { const to = leaving!; setLeaving(undefined); submit(form.status, to); }}>Guardar y salir</Button>
      </>}>{saved.name || 'Este producto'} todavía no tiene lo último que escribiste.</Dialog>
      <Confirm open={deleting} title={`¿Eliminar ${saved.name}?`} action="Eliminar" loading={remove.isPending} onClose={() => setDeleting(false)} onConfirm={() => { setForm(saved); remove.mutate(undefined); }}>Desaparece de la página y no se puede recuperar. Si solo quieres dejar de venderlo, archívalo. Las consultas anteriores se conservan.</Confirm>
    </article>
  );
}

/** Se lee como en la página y se escribe al tocarla. */
function Description({ value, error, onChange }: { value: string; error?: string; onChange: (value: string) => void }) {
  const [writing, setWriting] = useState(!value.trim());
  const [all, setAll] = useState(false);
  const id = useId();
  const long = value.length > 600;
  const area = useRef<HTMLTextAreaElement>(null);
  return (
    <section>
      <div className="mb-2 flex min-h-9 items-center justify-between gap-3">
        <h2 className="text-base"><label htmlFor={writing ? id : undefined}>Descripción</label></h2>
        {writing ? value.trim() ? <Button size="sm" variant="ghost" className="-mr-3" onClick={() => setWriting(false)}>Ver como queda</Button> : null
          : <Button size="sm" variant="ghost" className="-mr-3" onClick={() => { setWriting(true); requestAnimationFrame(() => area.current?.focus()); }}><IconPencil size={16} aria-hidden />Editar texto</Button>}
      </div>
      {writing ? <Textarea ref={area} id={id} aria-invalid={error ? true : undefined} maxLength={10_000} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Qué incluye, cuánto dura, condiciones de garantía…" className="field-sizing-content max-h-[60vh] min-h-28!" /> : (
        <div className="relative">
          <div className={cx('[&_h3]:text-sm [&_h3]:font-semibold [&_section:not(:first-child)]:mt-5', long && !all && 'max-h-52 overflow-hidden mask-b-from-50%')}><Prose text={value} /></div>
          {long ? <Button size="sm" variant="ghost" className="mt-1 -ml-3 text-brand!" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Ver menos' : 'Ver todo'}</Button> : null}
        </div>
      )}
      {error ? <p role="alert" className="mt-1.5 text-xs text-bad">{error}</p> : null}
    </section>
  );
}
