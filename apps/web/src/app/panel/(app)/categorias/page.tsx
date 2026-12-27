'use client';
import { IconArrowDown, IconArrowUp, IconPlus } from '@tabler/icons-react';
import { useState } from 'react';
import { ImageInput } from '@/components/image-input';
import { Badge, Button, Confirm, Empty, Failed, Field, Frame, Input, LinkButton, PageHeader, Select, SkeletonRows, Switch, Textarea, Thumb, cx } from '@/components/ui';
import { api } from '@/lib/api';
import { count, plural } from '@/lib/format';
import { useCategories, useSave } from '@/lib/hooks';
import { descendants, flatten, type TreeItem } from '@/lib/tree';
import type { Category } from '@/lib/types';

const REFRESH = ['categories', 'products'];
const toBody = ({ name, slug, description, imageUrl, parentId, position, isActive }: Category) => ({ name, slug, description, imageUrl, parentId, position, isActive });

export default function Categories() {
  const { data, error, isPending, refetch } = useCategories();
  const [editing, setEditing] = useState<string>();
  const items = flatten(data ?? []);
  const move = useSave(async ({ item, by }: { item: TreeItem; by: number }) => {
    const siblings = items.filter((i) => i.category.parentId === item.category.parentId).map((i) => i.category);
    const from = siblings.indexOf(item.category);
    siblings.splice(from + by, 0, ...siblings.splice(from, 1));
    for (const [position, c] of siblings.entries()) if (c.position !== position) await api(`/admin/catalog/categories/${c.id}`, { method: 'PUT', body: toBody({ ...c, position }) });
  }, { refresh: REFRESH });
  const siblingsOf = (item: TreeItem) => items.filter((i) => i.category.parentId === item.category.parentId);
  return (
    <>
      <PageHeader title="Categorías" description="El orden de esta lista es el orden de la página. Ocultar una categoría oculta también lo que tiene dentro.">
        <Button variant="primary" onClick={() => setEditing('new')}><IconPlus size={16} />Nueva categoría</Button>
      </PageHeader>
      <Frame>
        {editing === 'new' ? <Editor categories={data ?? []} close={() => setEditing(undefined)} /> : null}
        {error ? <Failed error={error} retry={() => void refetch()} /> : isPending ? <SkeletonRows /> : items.length ? (
          <ul className="divide-y divide-line">
            {items.map((item) => {
              const { category: c, depth, total } = item;
              const siblings = siblingsOf(item);
              const index = siblings.indexOf(item);
              return editing === c.id ? <li key={c.id}><Editor category={c} categories={data} close={() => setEditing(undefined)} /></li> : (
                <li key={c.id} className="flex items-center gap-3 px-4 py-2 transition-colors duration-150 hover:bg-wash" style={{ paddingLeft: `${1 + depth * 1.75}rem` }}>
                  <Thumb src={c.imageUrl} className="size-9" />
                  <span className="min-w-0 flex-1"><span className={cx('block truncate font-medium', c.isActive ? 'text-ink' : 'text-muted')}>{c.name}</span><span className="tnum block text-xs text-muted">{plural(total, 'producto', 'productos')}</span></span>
                  {c.isActive ? null : <Badge tone="idle">Oculta</Badge>}
                  <span className="flex max-sm:hidden">
                    <Button variant="ghost" size="icon" aria-label={`Subir ${c.name}`} disabled={index === 0 || move.isPending} onClick={() => move.mutate({ item, by: -1 })}><IconArrowUp size={16} /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Bajar ${c.name}`} disabled={index === siblings.length - 1 || move.isPending} onClick={() => move.mutate({ item, by: 1 })}><IconArrowDown size={16} /></Button>
                  </span>
                  <LinkButton href={`/panel/productos?categoria=${c.slug}`} variant="ghost" size="sm" className="max-md:hidden">Ver productos</LinkButton>
                  <Button size="sm" aria-label={`Editar ${c.name}`} onClick={() => setEditing(c.id)}>Editar</Button>
                </li>
              );
            })}
          </ul>
        ) : <Empty title="No hay categorías">Crea la primera o súbelas junto con los productos en el Excel.</Empty>}
      </Frame>
    </>
  );
}

function Editor({ category, categories, close }: { category?: Category; categories: Category[]; close: () => void }) {
  const [form, setForm] = useState({ name: category?.name ?? '', description: category?.description ?? '', imageUrl: category?.imageUrl ?? null, parentId: category?.parentId ?? '', isActive: category?.isActive ?? true });
  const [deleting, setDeleting] = useState(false);
  const save = useSave(() => api(category ? `/admin/catalog/categories/${category.id}` : '/admin/catalog/categories', {
    method: category ? 'PUT' : 'POST', body: { ...form, parentId: form.parentId || null, slug: category?.slug, position: category?.position ?? categories.length },
  }), { done: category ? 'Categoría guardada' : 'Categoría creada', refresh: REFRESH, onSuccess: close });
  const remove = useSave(() => api(`/admin/catalog/categories/${category?.id}`, { method: 'DELETE' }), { done: 'Categoría eliminada', refresh: REFRESH, onSuccess: close });
  const blocked = category ? descendants(categories, category.id) : new Set<string>();
  const used = category && (category._count.products > 0 || blocked.size > 1);
  return (
    <form className="space-y-4 border-b border-line bg-wash p-4 sm:p-5" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined); }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre">{(p) => <Input {...p} required maxLength={120} autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}</Field>
        <Field label="Dentro de">{(p) => <Select {...p} value={form.parentId} onChange={(e) => setForm({ ...form, parentId: e.target.value })}><option value="">Ninguna, es principal</option>{flatten(categories).filter((i) => !blocked.has(i.category.id)).map(({ category: c, path }) => <option key={c.id} value={c.id}>{path}</option>)}</Select>}</Field>
        <Field label="Descripción" className="sm:col-span-2">{(p) => <Textarea {...p} maxLength={2000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />}</Field>
      </div>
      <div><p className="mb-1.5 font-medium text-ink">Imagen</p><p className="-mt-1 mb-2 text-xs text-muted">Se ve cuando alguien comparte el enlace de la categoría.</p><ImageInput max={1} value={form.imageUrl ? [form.imageUrl] : []} onChange={(update) => setForm((f) => ({ ...f, imageUrl: update(f.imageUrl ? [f.imageUrl] : [])[0] ?? null }))} /></div>
      <div className="flex items-center gap-2.5"><Switch checked={form.isActive} onChange={(isActive) => setForm({ ...form, isActive })} label="Visible en la página" />Visible en la página</div>
      <div className="flex flex-wrap items-center gap-2">
        {category ? <Button variant="danger" disabled={used} onClick={() => setDeleting(true)}>Eliminar</Button> : null}
        {used ? <span className="text-xs text-muted">Para eliminarla, mueve antes sus {count(category._count.products)} productos y subcategorías.</span> : null}
        <span className="ml-auto flex gap-2"><Button variant="ghost" onClick={close}>Cancelar</Button><Button type="submit" variant="primary" loading={save.isPending}>Guardar</Button></span>
      </div>
      <Confirm open={deleting} title={`¿Eliminar ${category?.name}?`} action="Eliminar" loading={remove.isPending} onClose={() => setDeleting(false)} onConfirm={() => remove.mutate(undefined)}>No tiene productos, así que nada más cambia.</Confirm>
    </form>
  );
}
