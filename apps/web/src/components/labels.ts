import type { ImportJob, Order, PStatus, RStatus } from '@/lib/types';
import type { Tone } from './ui';

type Label = { label: string; tone: Tone };
export const PRODUCT_STATUS: Record<PStatus, Label> = {
  DRAFT: { label: 'Borrador', tone: 'warn' }, ACTIVE: { label: 'Publicado', tone: 'ok' }, ARCHIVED: { label: 'Archivado', tone: 'idle' },
};
export const REFERRAL_STATUS: Record<RStatus, Label> = {
  NEW: { label: 'Nuevo', tone: 'info' }, CONTACTED: { label: 'Contactado', tone: 'warn' }, JOINED: { label: 'Ya vende', tone: 'ok' }, DISCARDED: { label: 'No se dio', tone: 'idle' },
};
export const IMPORT_STATUS: Record<ImportJob['status'], Label> = {
  INVALID: { label: 'Con errores', tone: 'bad' }, READY: { label: 'Sin aplicar', tone: 'info' }, QUEUED: { label: 'Aplicando', tone: 'warn' }, DONE: { label: 'Aplicada', tone: 'ok' }, FAILED: { label: 'Falló', tone: 'bad' },
};
export const orderSummary = (o: Order) => {
  const [first, ...rest] = o.items;
  return first ? `${first.quantity > 1 ? `${first.quantity} x ` : ''}${first.productName}${rest.length ? ` y ${rest.length} más` : ''}` : 'Sin productos';
};

export const STATUSES: { value: PStatus | ''; label: string }[] = [
  { value: '', label: 'Todos' }, { value: 'DRAFT', label: 'Borradores' }, { value: 'ACTIVE', label: 'Publicados' }, { value: 'ARCHIVED', label: 'Archivados' },
];
export const ISSUES = [{ value: '', label: 'Sin filtrar' }, { value: 'no_image', label: 'Sin foto' }, { value: 'no_price', label: 'Sin precio' }, { value: 'no_review', label: 'Sin revisar' }];
export const SORTS = [
  { value: '', label: 'Orden del catálogo' }, { value: 'newest', label: 'Más nuevos' }, { value: 'name', label: 'Nombre' }, { value: 'price_asc', label: 'Menor precio' }, { value: 'price_desc', label: 'Mayor precio' },
];
