import { parse as parseCsv } from 'csv-parse/sync';
import { readSheet } from 'read-excel-file/node';
import { storable } from '@athenea/contracts';
import { normalize, pathKey, slugify } from '../../platform/text.js';
import type { BulkColumns, BulkProduct } from '../catalog/index.js';

export const HEADERS = ['sku', 'nombre', 'categoria', 'descripcion', 'opcion', 'variante', 'precio', 'imagenes', 'estado', 'formulario'] as const;
type Header = (typeof HEADERS)[number];
const REQUIRED: Header[] = ['nombre', 'categoria', 'precio'];
export const MAX_ROWS = 150_000;
const MAX_ERRORS = 200;
export const DEFAULT_VARIANT = 'Único';
export const STATUS_LABELS = { activo: 'ACTIVE', borrador: 'DRAFT', archivado: 'ARCHIVED' } as const;

export interface RowError { row: number; column: string; message: string }
export interface ParsedImport { products: BulkProduct[]; columns: BulkColumns; errors: RowError[]; rows: number }

/** "$ 4.700", "4,700", "4700" y "4700.00" son 4700. Vacío o "Consultar" es null. Lo dudoso es undefined. */
export function parsePrice(raw: unknown): number | null | undefined {
  if (typeof raw === 'number') return valid(raw);
  const value = String(raw ?? '').replace(/\s|\$|cop/gi, '');
  if (value === '' || normalize(value) === 'consultar') return null;
  const whole = value.replace(/[.,]00?$/, '');
  if (/^\d+$/.test(whole)) return valid(Number(whole));
  if (/^\d{1,3}(\.\d{3})+$/.test(whole) || /^\d{1,3}(,\d{3})+$/.test(whole)) return valid(Number(whole.replace(/[.,]/g, '')));
  return undefined;
}
const valid = (n: number) => (Number.isInteger(n) && n >= 0 && n <= 100_000_000 ? n : undefined);

export async function readTable(file: Buffer, name: string): Promise<unknown[][]> {
  if (/\.xlsx$/i.test(name)) return (await readSheet(file)) as unknown[][];
  // Excel en español suele guardar CSV en Windows-1252 y separado por punto y coma
  let content: string;
  try { content = new TextDecoder('utf-8', { fatal: true }).decode(file); } catch { content = new TextDecoder('windows-1252').decode(file); }
  const firstLine = content.slice(0, content.indexOf('\n') >>> 0);
  const delimiter = [';', ',', '\t'].toSorted((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  return parseCsv(content, { delimiter, bom: true, relax_column_count: true, skip_empty_lines: true }) as string[][];
}

/** Una fila por variante. Filas con el mismo SKU forman un solo producto. */
export function parseTable(table: unknown[][]): ParsedImport {
  const errors: RowError[] = [];
  const header = (table[0] ?? []).map((h) => normalize(String(h ?? '')));
  const index = new Map(HEADERS.map((h) => [h, header.indexOf(h)] as const));
  const has = (h: Header) => index.get(h)! >= 0;
  const columns: BulkColumns = { description: has('descripcion'), optionName: has('opcion'), formUrl: has('formulario'), imageUrls: has('imagenes'), status: has('estado') };
  const missing = REQUIRED.filter((h) => !has(h));
  if (missing.length) return { products: [], columns, rows: 0, errors: missing.map((column) => ({ row: 1, column, message: 'Falta esta columna' })) };
  if (table.length - 1 > MAX_ROWS) {
    return { products: [], columns, rows: table.length - 1, errors: [{ row: 1, column: '', message: `Máximo ${MAX_ROWS} filas por archivo` }] };
  }

  const bySku = new Map<string, BulkProduct>();
  let rows = 0;
  for (const [i, cells] of table.slice(1).entries()) {
    const cell = (h: Header) => (has(h) ? cells[index.get(h)!] : undefined);
    const str = (h: Header) => storable(String(cell(h) ?? '')).trim();
    if (cells.every((c) => String(c ?? '').trim() === '')) continue;
    rows++;
    const row = i + 2;
    const fail = (column: string, message: string) => { if (errors.length < MAX_ERRORS) errors.push({ row, column, message }); };

    const name = str('nombre');
    const sku = str('sku') || slugify(name).toUpperCase();
    const price = parsePrice(cell('precio'));
    const label = str('variante') || DEFAULT_VARIANT;
    const categoryPath = str('categoria').split('>').map((s) => s.trim()).filter(Boolean);
    const imageUrls = str('imagenes').split(/[\s|]+/).filter(Boolean);
    const formUrl = str('formulario') || null;
    const state = normalize(str('estado')) || 'activo';
    const status = Object.hasOwn(STATUS_LABELS, state) ? STATUS_LABELS[state as keyof typeof STATUS_LABELS] : undefined;

    if (!name || name.length > 200) fail('nombre', name ? 'Máximo 200 caracteres' : 'Obligatorio');
    if (!/^[A-Za-z0-9._-]{1,80}$/.test(sku)) fail('sku', 'Solo letras, números, punto y guion (máximo 80)');
    if (!categoryPath.length || categoryPath.length > 10 || categoryPath.some((c) => c.length > 120 || !normalize(c))) fail('categoria', 'Escribe la categoría, por ejemplo: SERVICIOS DIGITALES > STREAMING');
    if (price === undefined) fail('precio', `No se entiende "${str('precio').slice(0, 30)}". Usa pesos enteros, por ejemplo 8000`);
    if (label.length > 160) fail('variante', 'Máximo 160 caracteres');
    if (str('descripcion').length > 10_000) fail('descripcion', 'Máximo 10.000 caracteres');
    if (str('opcion').length > 60) fail('opcion', 'Máximo 60 caracteres');
    if (imageUrls.length > 12 || imageUrls.some((u) => !/^https?:\/\//.test(u) || !URL.canParse(u))) fail('imagenes', 'Enlaces http(s) separados por espacio, máximo 12');
    if (formUrl && (!/^https?:\/\//.test(formUrl) || !URL.canParse(formUrl) || formUrl.length > 2000)) fail('formulario', 'Un solo enlace, que empiece por https://');
    if (!status) fail('estado', 'Usa: activo, borrador o archivado');

    const variant = { label, price: price ?? null };
    const existing = bySku.get(sku);
    if (!existing) {
      bySku.set(sku, { sku, name, categoryPath, description: str('descripcion') || null, optionName: str('opcion') || null, formUrl, imageUrls, status: status ?? 'DRAFT', variants: [variant] });
      continue;
    }
    if (existing.name !== name) fail('nombre', `El SKU ${sku} ya se usó con otro nombre: ${existing.name}`);
    if (pathKey(existing.categoryPath) !== pathKey(categoryPath)) fail('categoria', `El SKU ${sku} aparece en dos categorías`);
    if (existing.variants.some((v) => v.label.toLowerCase() === label.toLowerCase())) fail('variante', `Variante repetida en ${sku}: ${label}`);
    if (existing.variants.length >= 100) fail('variante', 'Máximo 100 variantes por producto');
    else existing.variants.push(variant);
  }
  if (rows === 0) errors.push({ row: 1, column: '', message: 'El archivo no tiene productos' });
  return { products: [...bySku.values()], columns, errors, rows };
}
