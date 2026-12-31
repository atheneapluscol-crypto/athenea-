'use client';
import { ProductInput } from '@athenea/contracts';
import { IconArchive, IconArrowLeft, IconCheck, IconChevronLeft, IconChevronRight, IconExternalLink, IconPencil, IconTrash } from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type SetStateAction } from 'react';
import { toast } from 'sonner';
import { ApiError, api } from '@/lib/api';
import { sentenceCase } from '@/lib/copy';
import { useDraft } from '@/lib/draft';
import { ago, count } from '@/lib/format';
import { useCategories, useSave, useUnsavedGuard } from '@/lib/hooks';
import { merge, rebase, type Clash } from '@/lib/merge';
import { productName } from '@/lib/product';
import { neighbours, useProductHref, useProductList } from '@/lib/product-list';
import { useMe } from '@/lib/taste';
import { useTaken, useThere } from '@/lib/together';
import { flatten } from '@/lib/tree';
import type { PStatus, ProductFull } from '@/lib/types';
import { fromSaved, isSingle, newVariant, toSaved, type Variant } from '@/lib/variants';
import { PRODUCT_STATUS } from './labels';
import { Picker } from './picker';
import { LeaveDialog, useSubmitKey } from './leave';
import { Photos } from './photos';
import { ProductPrices } from './product-prices';
import { Prose } from './site/prose';
import { Faces, first } from './together';
import { Badge, Button, Confirm, Failed, Field, Input, Skeleton, Textarea, buttonClass, cx } from './ui';

interface Form { sku: string; name: string; description: string; categoryId: string; optionName: string; formUrl: string; imageUrls: string[]; status: PStatus; position: number; variants: Variant[] }
const EMPTY: Form = { sku: '', name: '', description: '', categoryId: '', optionName: '', formUrl: '', imageUrls: [], status: 'DRAFT', position: 0, variants: [newVariant('Único')] };
const toForm = (p: ProductFull): Form => ({
  sku: p.sku, name: p.name, description: p.description ?? '', categoryId: p.categoryId, optionName: p.optionName ?? '', formUrl: p.formUrl ?? '', imageUrls: p.imageUrls, status: p.status, position: p.position, variants: p.variants.map(fromSaved),
});
const toBody = (f: Form, more: { seen?: string; reviewed?: boolean } = {}) => ({ ...f, ...more, sku: f.sku || undefined, formUrl: f.formUrl.trim() || null, variants: f.variants.map(toSaved) });
const load = (id: string) => ({ queryKey: ['product', id], queryFn: () => api<ProductFull>(`/admin/catalog/products/${id}`), staleTime: 15_000 });
const REFRESH = ['products', 'dashboard', 'categories'];

export function ProductEditor({ id }: { id?: string }) {
  const { data, error, refetch, isStale, isFetchedAfterMount } = useQuery({ ...load(id ?? ''), enabled: Boolean(id), refetchOnWindowFocus: false });
  // Se empieza a editar con lo último guardado. Lo que otro guarde después se suma en el editor, sin borrar lo que se lleva escrito
  const [product, setProduct] = useState<ProductFull>();
  if (!product && data && (isFetchedAfterMount || !isStale)) setProduct(data);
  // Desde una categoría se crea ya dentro de ella: hay que saber cuál es antes de empezar
  const categories = useCategories(), inside = useSearchParams().get('categoria');
  if (error && !product) return <Failed error={error} retry={() => void refetch()} />;
  if (id ? !product : inside && categories.isPending) return <div role="status" aria-label="Cargando" className="space-y-6"><Skeleton className="h-7 w-32" /><div className="grid gap-8 sm:grid-cols-[14rem_1fr]"><Skeleton className="aspect-square w-full" /><div className="space-y-4"><Skeleton className="h-9 w-3/4" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div></div></div>;
  return <Editor product={product} latest={data} gone={error instanceof ApiError && error.status === 404} />;
}

function Editor({ product, latest = product, gone = false }: { product?: ProductFull; latest?: ProductFull; gone?: boolean }) {
  const id = product?.id;
  const router = useRouter(), client = useQueryClient();
  const categories = useCategories();
  const href = useProductHref();
  const { items, total, filters } = useProductList();
  const { saved, setSaved, form, setForm, settle, dirty } = useDraft<Form>(() => (product ? toForm(product) : { ...EMPTY, categoryId: categories.data?.find((c) => c.slug === filters.category)?.id ?? '' }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [deleting, setDeleting] = useState(false);
  const [leaving, setLeaving] = useState<string>();
  const [clashes, setClashes] = useState<Clash[]>([]);
  /** Las veces que se ha guardado desde aquí: después de cada una, la descripción vuelve a leerse como en la página. */
  const [round, setRound] = useState(0);
  /** De cuándo es lo que se está editando. */
  const [seen, setSeen] = useState(product?.updatedAt);
  const me = useMe().data, there = useThere(`/panel/productos/${id}`, me?.id), taken = useTaken(me?.id);
  const [uploading, setUploading] = useState(false);
  const goOn = useUnsavedGuard(dirty, setLeaving);
  const patch = (change: Partial<Form>) => setForm((f) => ({ ...f, ...change }));
  const inside = (at: number, change: Partial<Variant>) => setForm((f) => ({ ...f, variants: f.variants.map((v, i) => (i === at ? { ...v, ...change } : v)) }));

  // Sin revisar, sin foto, sin precio y los borradores son colas: al resolver uno se pasa al siguiente
  const draft = saved.status === 'DRAFT';
  const queue = Boolean(id) && (filters.status === 'DRAFT' || Boolean(filters.issue));
  const { at, prev, next } = neighbours(items, id ?? '', queue, taken);
  const nextId = next?.id;
  // El siguiente ya viene en camino: al publicar aparece de una vez
  useEffect(() => { if (nextId) void client.prefetchQuery(load(nextId)); }, [client, nextId]);
  useLayoutEffect(() => { window.scrollTo(0, 0); }, []);
  const advance = () => router.push(next ? href(next.id) : href());

  const save = useSave(
    async ({ form: sent, reviewed }: { was: Form; form: Form; to?: string; reviewed?: boolean }) => {
      try { return await api<ProductFull>(id ? `/admin/catalog/products/${id}` : '/admin/catalog/products', { method: id ? 'PUT' : 'POST', body: toBody(sent, { seen, reviewed }) }); }
      catch (cause) {
        // Otro guardó un instante antes: lo suyo se trae, se suma a lo escrito y se vuelve a guardar a sabiendas
        if (cause instanceof ApiError && cause.status === 409 && seen) await client.refetchQueries({ queryKey: ['product', id] });
        throw cause;
      }
    },
    { refresh: REFRESH, onSuccess: (stored, { was, form: sent, to }) => {
      client.setQueryData(['product', stored.id], stored);
      const kept = toForm(stored);
      if (settle(was, kept, (written) => rebase(sent, { ...written, status: sent.status }, kept))) setRound((n) => n + 1);
      setSeen(stored.updatedAt);
      toast.success(sent.status === 'ARCHIVED' && saved.status !== 'ARCHIVED' ? 'Producto archivado' : sent.status === 'ACTIVE' && saved.status !== 'ACTIVE' ? 'Producto publicado' : 'Cambios guardados');
      if (to) goOn(to);
      else if (queue && sent.status !== 'DRAFT') advance();
      else if (!id) router.replace(href(stored.id));
    } },
  );
  const remove = useSave(() => api(`/admin/catalog/products/${id}`, { method: 'DELETE' }), { done: 'Producto eliminado', refresh: REFRESH, onSuccess: () => (queue ? advance() : router.replace(href())) });

  const review = useSave((reviewed: boolean) => api<ProductFull>(`/admin/catalog/products/${id}/review`, { method: 'PUT', body: { reviewed } }), { refresh: REFRESH, onSuccess: (stored, reviewed) => {
    client.setQueryData(['product', stored.id], stored);
    if (reviewed && queue) advance();
  } });

  // Lo que otro guarda mientras tanto llega solo, y se suma. Una foto propia también cambia de dirección cuando el servidor la prepara
  const news = latest && seen && !save.isPending && (Date.parse(latest.updatedAt) > Date.parse(seen) || (latest.updatedAt === seen && String(latest.imageUrls) !== String(saved.imageUrls))) ? latest : undefined;
  if (news) {
    const theirs = toForm(news), named = categories.data, result = merge(saved, form, theirs, (field, f) => (field === 'categoryId' ? sentenceCase(named?.find((c) => c.id === f.categoryId)?.name ?? 'Otra') : field === 'imageUrls' ? (f.imageUrls.length ? `${f.imageUrls.length} ${f.imageUrls.length > 1 ? 'fotos' : 'foto'}` : 'Sin foto') : field === 'status' ? PRODUCT_STATUS[f.status].label : String(f[field]) || 'Vacío'));
    setSaved(theirs); setForm(result.form); setSeen(news.updatedAt);
    // Lo que ya estaba por decidir y nadie volvió a tocar, sigue por decidir
    setClashes((old) => [...result.clashes, ...old.filter((c) => !result.clashes.some((n) => n.key === c.key))]);
  }
  const by = latest?.updatedBy, told = useRef(seen);
  useEffect(() => { if (seen === told.current) return; told.current = seen; if (by && by !== me?.name) toast.info(`${first(by)} guardó cambios en este producto`, { id: 'otro', description: 'Ya los estás viendo.' }); }, [seen, by, me?.name]);
  const decide = (clash: Clash, take: boolean) => { if (take) setForm(clash.take); setClashes((all) => all.filter((c) => c !== clash)); };

  const submit = useCallback((status: PStatus = form.status, to?: string, reviewed?: boolean) => {
    if (save.isPending || uploading) return;
    if (clashes.length) { toast.error('Elige primero con cuál versión quedarte'); document.getElementById('decidir')?.scrollIntoView({ block: 'center' }); return; }
    const sent = { ...form, status };
    const result = ProductInput.safeParse(toBody(sent));
    const found: Record<string, string> = {};
    if (!sent.name.trim()) found.name = 'Escribe el nombre';
    if (!sent.categoryId) found.categoryId = 'Elige una categoría';
    if (!result.success) for (const issue of result.error.issues) {
      const path = issue.path.join('.');
      found[path] ??= path === 'formUrl' ? 'Pega el enlace completo, con https://' : /^variants\.\d+\.label$/.test(path) ? 'Escribe el nombre de la opción' : /^variants\.\d+\.price$/.test(path) ? 'Máximo $ 100.000.000' : issue.message;
    }
    setErrors(found);
    if (Object.keys(found).length) {
      toast.error('Falta corregir algo antes de guardar');
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    save.mutate({ was: form, form: sent, to, reviewed });
  }, [form, save, clashes, uploading]);

  const main = draft ? 'ACTIVE' as const : form.status, reviewing = queue && filters.issue === 'no_review', reviewed = latest?.reviewedAt ? latest : undefined;
  // Publicar un borrador es darlo por revisado. En la cola de revisión, seguir también
  const go = () => { if (reviewing && !draft && !dirty && !clashes.length) review.mutate(true); else submit(main, undefined, draft || reviewing || undefined); };
  useSubmitKey(() => { if (!leaving && !deleting && !gone) go(); });

  // Cuando al guardar se pasa a otra parte, lo que se escribiera en ese instante se perdería: no se deja
  const goes = save.isPending && (!id || Boolean(save.variables.to) || (queue && save.variables.form.status !== 'DRAFT'));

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
    <article inert={goes} className="@container min-w-0">
      <h1 className="sr-only">{saved.name || 'Nuevo producto'}</h1>
      <div className="mb-5 flex min-h-9 items-center gap-2">
        <Link href={href()} scroll={false} aria-label="Volver al catálogo" className={cx(buttonClass({ variant: 'ghost', size: 'icon' }), '-ml-2 xl:hidden')}><IconArrowLeft size={18} /></Link>
        {id ? <span role="status"><Badge tone={state.tone}>{queue && draft && filters.status === 'DRAFT' ? `Quedan ${count(total)} borradores` : state.label}</Badge></span> : <p className="text-base font-semibold text-ink">Nuevo producto</p>}
        {queue && filters.issue ? <p className="tnum text-muted">{filters.issue === 'no_image' ? `${count(total)} sin foto` : filters.issue === 'no_price' ? `${count(total)} sin precio` : `Quedan ${count(total)} por revisar`}</p> : null}
        <Faces people={there} />
        <span className="ml-auto flex items-center">
          {product && saved.status === 'ACTIVE' ? <a href={`/producto/${product.slug}`} target="_blank" rel="noopener" className={buttonClass({ variant: 'ghost', size: 'sm' })}><IconExternalLink size={16} aria-hidden /><span className="max-sm:sr-only">Ver en la página</span></a> : null}
          {id && at >= 0 ? <>{step(prev, 'Producto anterior', IconChevronLeft)}<span className="tnum text-muted max-sm:hidden">{count(at + 1)} de {count(total)}</span>{step(items[at + 1], 'Producto siguiente', IconChevronRight)}</> : null}
        </span>
      </div>

      {gone ? <p role="alert" className="mb-6 rounded-xl bg-bad-wash px-4 py-3 text-bad">Alguien eliminó este producto mientras lo tenías abierto. Ya no se puede guardar.</p> : null}
      {clashes.length ? <Decide clashes={clashes} who={by ? first(by) : 'La otra persona'} onSettle={decide} /> : null}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-6 @xl:grid-cols-[13.5rem_minmax(0,1fr)] @3xl:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="@xl:sticky @xl:top-6 @xl:self-start"><Photos onBusy={setUploading} value={form.imageUrls} onChange={(update) => setForm((f) => ({ ...f, imageUrls: update(f.imageUrls) }))} /></div>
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
          <Field label="Formulario" error={errors.formUrl} hint="Para planes de telefonía, bancos y trámites. En la página sale como un botón, en lugar de la cantidad.">{(p) => <Input {...p} type="url" inputMode="url" value={form.formUrl} maxLength={2000} placeholder="https://docs.google.com/forms/…" onChange={(e) => patch({ formUrl: e.target.value })} />}</Field>
          <Description key={round} value={form.description} error={errors.description} onChange={(description) => patch({ description })} />
          <div className="border-t border-line pt-5">
            <h2 className="text-base">Datos internos</h2><p className="mt-0.5 text-muted">Solo se ven aquí. En la página no salen.</p>
            <div className={cx('mt-4 grid items-start gap-4', isSingle(form.variants) && '@lg:grid-cols-3')}>
              <Field label="Código (SKU)" error={errors.sku} hint={id ? 'La carga masiva reconoce el producto por este código. Si lo cambias, creará otro.' : 'Si lo dejas vacío, se crea solo.'}>{(p) => <Input {...p} value={form.sku} maxLength={80} onChange={(e) => patch({ sku: e.target.value })} />}</Field>
              {isSingle(form.variants) ? <><Field label="Proveedor" error={errors['variants.0.supplier']}>{(p) => <Input {...p} value={form.variants[0]!.supplier} maxLength={80} onChange={(e) => inside(0, { supplier: e.target.value })} />}</Field>
                <Field label="Bodega" error={errors['variants.0.warehouse']}>{(p) => <Input {...p} value={form.variants[0]!.warehouse} maxLength={160} onChange={(e) => inside(0, { warehouse: e.target.value })} />}</Field></> : null}
            </div>
            {!isSingle(form.variants) && form.variants.some((v) => v.sku || v.supplier || v.warehouse) ? <Offers variants={form.variants} own={form.sku} errors={errors} onChange={inside} /> : null}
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
        {id && !draft && !reviewing ? <Button variant="ghost" aria-pressed={Boolean(reviewed)} loading={review.isPending} title={reviewed ? `Revisado por ${reviewed.reviewedBy}, ${ago(reviewed.reviewedAt!)}` : 'Para saber cuáles ya se miraron. No cambia nada en la página'} className={reviewed ? 'text-ok!' : undefined} onClick={() => review.mutate(!reviewed)}><IconCheck size={17} aria-hidden />{reviewed ? <>Revisado<span className="max-sm:hidden"> por {first(reviewed.reviewedBy ?? '')}</span></> : 'Marcar revisado'}</Button> : null}
        {queue && next ? <Link href={href(next.id)} className={buttonClass({ variant: 'ghost' })}>Saltar</Link> : null}
        {draft ? <Button disabled={!dirty && Boolean(id)} onClick={() => submit('DRAFT')}><span>Guardar<span className="max-sm:hidden"> borrador</span></span></Button> : null}
        {saved.status === 'ARCHIVED' ? <Button onClick={() => submit('ACTIVE')}>Volver a publicar</Button> : null}
        <Button variant="primary" className="max-sm:ml-auto" loading={save.isPending || uploading || (reviewing && review.isPending)} disabled={gone || (!draft && !dirty && !reviewing)} title="Ctrl + Enter" onClick={go}>{draft ? (queue && next ? 'Publicar y seguir' : 'Publicar') : reviewing ? (next ? 'Revisado y seguir' : 'Marcar revisado') : queue && next ? 'Guardar y seguir' : 'Guardar cambios'}</Button>
      </div>

      <LeaveDialog to={leaving} busy={save.isPending || uploading} name={saved.name || 'Este producto'} onStay={() => setLeaving(undefined)} onDiscard={(to) => { setLeaving(undefined); setForm(saved); goOn(to); }} onSave={(to) => { setLeaving(undefined); submit(form.status, to); }} />
      <Confirm open={deleting} title={`¿Eliminar ${saved.name}?`} action="Eliminar" loading={remove.isPending} onClose={() => setDeleting(false)} onConfirm={() => remove.mutate(undefined)}>Desaparece de la página y no se puede recuperar. Si solo quieres dejar de venderlo, archívalo. Las consultas anteriores se conservan.</Confirm>
    </article>
  );
}

/** De quién es cada opción: la página solo dice Opción 1, Opción 2… */
function Offers({ variants, own, errors, onChange }: { variants: Variant[]; own: string; errors: Record<string, string>; onChange: (at: number, change: Partial<Variant>) => void }) {
  const COLUMNS = [['supplier', 'Proveedor', 80], ['warehouse', 'Bodega', 160], ['sku', 'SKU', 80]] as const;
  return (
    <div className="mt-5">
      <h3 className="text-sm font-medium text-ink">De quién es cada opción</h3>
      <div aria-hidden className="mt-2 hidden grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1.2fr)_7.5rem] gap-2 text-xs text-muted @lg:grid"><span />{COLUMNS.map(([, title]) => <span key={title}>{title}</span>)}</div>
      <ul className="mt-1.5 space-y-2 max-@lg:space-y-4">
        {variants.map((v, i) => { const name = v.label.trim() || `Opción ${i + 1}`; return (
          <li key={v.key} className="grid items-center gap-2 @lg:grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1.2fr)_7.5rem]"><span className="truncate font-medium text-ink">{name}</span>
            {COLUMNS.map(([part, title, most]) => <Input key={part} aria-label={`${title} de ${name}`} aria-invalid={errors[`variants.${i}.${part}`] ? true : undefined} title={v[part]} value={v[part]} maxLength={most} placeholder={part === 'sku' ? own || 'El del producto' : title} onChange={(e) => onChange(i, { [part]: e.target.value })} />)}</li>); })}
      </ul>
    </div>
  );
}

/** Los dos cambiaron lo mismo: se ve lo de cada uno y se elige, uno por uno. */
function Decide({ clashes, who, onSettle }: { clashes: Clash[]; who: string; onSettle: (clash: Clash, take: boolean) => void }) {
  return (
    <section id="decidir" role="alert" aria-label="Cambios que chocan" className="mb-6 rounded-xl bg-warn-wash p-4">
      <h2 className="text-base text-warn">{who} cambió lo mismo que tú</h2>
      <p className="mt-0.5 text-text">Elige con cuál quedarte. Lo demás que guardó ya está sumado.</p>
      <ul className="mt-3 space-y-2">
        {clashes.map((c) => (
          <li key={c.key} className="grid items-center gap-x-4 gap-y-2 rounded-lg bg-sheet p-3 @xl:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)]">
            <p className="font-medium text-ink">{c.label}</p>
            {([['Lo tuyo', c.mine, false, 'Dejar lo mío'], [`Lo de ${who}`, c.theirs, true, `Usar lo de ${who}`]] as const).map(([title, value, take, action]) => (
              <div key={title} className="flex min-w-0 items-center justify-between gap-3">
                <p className="min-w-0"><span className="block text-xs text-muted">{title}</span><span className="tnum line-clamp-3 text-ink [overflow-wrap:anywhere]">{value}</span></p>
                <Button size="sm" className="shrink-0" onClick={() => onSettle(c, take)}>{action}</Button>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </section>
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
