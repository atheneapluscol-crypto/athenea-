import { createHash } from 'node:crypto';

/** "Música & Más" -> "musica mas". Sirve para buscar sin tildes ni mayúsculas. */
export const normalize = (value: string) =>
  value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export const slugify = (value: string, max = 80) =>
  normalize(value).replaceAll(' ', '-').slice(0, max).replace(/-+$/, '') || 'item';

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

export const formatCop = (value: number | bigint) => `$ ${value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
