import type { ImportJob, OStatus, Order, PStatus, RStatus } from '@/lib/types';
import type { Tone } from './ui';

type Label = { label: string; tone: Tone };
export const PRODUCT_STATUS: Record<PStatus, Label> = {
  DRAFT: { label: 'Por revisar', tone: 'warn' }, ACTIVE: { label: 'Publicado', tone: 'ok' }, ARCHIVED: { label: 'Archivado', tone: 'idle' },
};
export const ORDER_STATUS: Record<OStatus, Label> = {
  NEW: { label: 'Nueva', tone: 'info' }, IN_PROGRESS: { label: 'En conversación', tone: 'warn' }, COMPLETED: { label: 'Vendida', tone: 'ok' }, CANCELLED: { label: 'No se dio', tone: 'idle' },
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
