import { createHash, randomInt } from 'node:crypto';

/** "Música & Más" -> "musica mas". Sirve para buscar sin tildes ni mayúsculas. */
export const normalize = (value: string) =>
  value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export const slugify = (value: string, max = 80) =>
  normalize(value).replaceAll(' ', '-').slice(0, max).replace(/-+$/, '') || 'item';

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

export const formatCop = (value: number | bigint) => `$ ${value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;

// Sin 0/O ni 1/I/L: el código se dicta y se escribe a mano
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const shortCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
/** Compara rutas de categorías sin importar tildes, mayúsculas ni espacios de más. */
export const pathKey = (path: string[]) => path.map(normalize).join('>');
