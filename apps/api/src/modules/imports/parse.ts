import { parse as parseCsv } from 'csv-parse/sync';
import { readSheet } from 'read-excel-file/node';
import { storable } from '@athenea/contracts';
import { normalize, pathKey, slugify } from '../../platform/text.js';
import type { BulkColumns, BulkProduct } from '../catalog/index.js';
import { groupStore, type Stocked } from './store.js';

export const HEADERS = ['sku', 'nombre', 'categoria', 'descripcion', 'opcion', 'variante', 'precio', 'imagenes', 'estado', 'formulario', 'bodega', 'proveedor', 'sku opcion'] as const;
/** En la plantilla de la Tienda, `bodega` es la ciudad y esta, cómo se llama. */
const PLACE = 'nombre bodega';
/** Cuántas unidades quedan. Solo la trae la lista del bot, para el asistente. */
const STOCK = 'existencias';
type Header = (typeof HEADERS)[number] | typeof PLACE | typeof STOCK;
/** Otras formas de llamar a la misma columna. */
const ALSO: Partial<Record<string, string>> = { imagenes: 'imagen' };
const REQUIRED: Header[] = ['nombre', 'categoria', 'precio'];
export const MAX_ROWS = 150_000;
const MAX_ERRORS = 200;
export const DEFAULT_VARIANT = 'Único';
export const STATUS_LABELS = { activo: 'ACTIVE', borrador: 'DRAFT', archivado: 'ARCHIVED' } as const;

export interface RowError { row: number; column: string; message: string }
/** `store`: es la plantilla de la Tienda. `same`: filas que repetían otra en todo menos en el SKU. */
export interface ParsedImport { same: number; products: BulkProduct[]; columns: BulkColumns; errors: RowError[]; rows: number; store: boolean }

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
const SKU = /^[A-Za-z0-9._-]{1,80}$/;
/** "Bodega Norte · BOGOTA". Si una ya dice lo de la otra, o es "Sin bodega", va una sola. */
function place(city: string, name: string): string | null {
  const [a, b] = [normalize(city), normalize(name)];
  if (!a || !b || b.includes(a) || a === 'sin bodega') return name || city || null;
  return b === 'sin bodega' ? city : `${name} · ${city}`;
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

/**
 * Una fila por variante. Filas con el mismo SKU forman un solo producto.
 * La plantilla de la Tienda (SKU, CATEGORIA, NOMBRE, BODEGA, PRECIO, NOMBRE BODEGA, PROVEEDOR) trae la bodega y ni variantes ni estado. En ella cada categoría
 * es una sección de la línea `line`, cada fila es lo que ofrece un proveedor, y las que se llaman igual son un solo producto con varias opciones.
 * `stocked`: lo que ya hay en el catálogo. `loose`: cada fila por su lado, sin juntar las que se llaman igual.
 */
export function parseTable(table: unknown[][], line = 'TIENDA', stocked?: Stocked, loose = false): ParsedImport {
  const errors: RowError[] = [];
  const header = (table[0] ?? []).map((h) => normalize(String(h ?? '')));
  const index = new Map([...HEADERS, PLACE, STOCK].map((h) => [h, header.findIndex((name) => name === h || name === ALSO[h as keyof typeof ALSO])] as const));
  const has = (h: Header) => index.get(h)! >= 0;
  const store = has('bodega') && !has('variante') && !has('estado');
  const columns: BulkColumns = { variants: has('variante'), warehouse: has('bodega'), supplier: has('proveedor'), optionSku: has('sku opcion'), description: has('descripcion'), optionName: has('opcion'), formUrl: has('formulario'), status: has('estado') };
  const missing = REQUIRED.filter((h) => !has(h));
  if (missing.length) return { same: 0, products: [], columns, store, rows: 0, errors: missing.map((column) => ({ row: 1, column, message: 'Falta esta columna' })) };
  if (table.length - 1 > MAX_ROWS) {
    return { same: 0, products: [], columns, store, rows: table.length - 1, errors: [{ row: 1, column: '', message: `Máximo ${MAX_ROWS} filas por archivo` }] };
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
    const written = str('categoria').split('>').map((s) => s.trim()).filter(Boolean);
    // Las demás categorías están en mayúsculas, y la página las escribe como se leen: con su tilde y sin gritar
    const categoryPath = store && written.length ? [...(normalize(written[0]!) === normalize(line) ? [] : [line]), ...written].map((s) => s.toLocaleUpperCase('es')) : written;
    const warehouse = place(str('bodega'), str(PLACE)), supplier = str('proveedor') || null, optionSku = has('variante') ? str('sku opcion') || null : sku;
    const imageUrls = str('imagenes').split(/[\s|]+/).filter(Boolean);
    const formUrl = str('formulario') || null;
    const state = normalize(str('estado')) || 'activo';
    const status = Object.hasOwn(STATUS_LABELS, state) ? STATUS_LABELS[state as keyof typeof STATUS_LABELS] : undefined;

    if (!name || name.length > 200) fail('nombre', name ? 'Máximo 200 caracteres' : 'Obligatorio');
    if (!SKU.test(sku)) fail('sku', 'Solo letras, números, punto y guion (máximo 80)');
    if (!categoryPath.length || categoryPath.length > 10 || categoryPath.some((c) => c.length > 120 || !normalize(c))) fail('categoria', 'Escribe la categoría, por ejemplo: SERVICIOS DIGITALES > STREAMING');
    if (price === undefined) fail('precio', `No se entiende "${str('precio').slice(0, 30)}". Usa pesos enteros, por ejemplo 8000`);
    if (label.length > 160) fail('variante', 'Máximo 160 caracteres');
    if (str('descripcion').length > 10_000) fail('descripcion', 'Máximo 10.000 caracteres');
    if (str('opcion').length > 60) fail('opcion', 'Máximo 60 caracteres');
    if (imageUrls.length > 12 || imageUrls.some((u) => !/^https?:\/\//.test(u) || !URL.canParse(u))) fail('imagenes', 'Enlaces http(s) separados por espacio, máximo 12');
    if (formUrl && (!/^https?:\/\//.test(formUrl) || !URL.canParse(formUrl) || formUrl.length > 2000)) fail('formulario', 'Un solo enlace, que empiece por https://');
    if (warehouse && warehouse.length > 160) fail('bodega', 'Máximo 160 caracteres');
    if (supplier && supplier.length > 80) fail('proveedor', 'Máximo 80 caracteres');
    if (optionSku && !SKU.test(optionSku)) fail('sku opcion', 'Solo letras, números, punto y guion (máximo 80)');
    if (!status) fail('estado', 'Usa: activo, borrador o archivado');

    const variant = { label, price: price ?? null, sku: optionSku === sku && has('variante') ? null : optionSku, supplier, warehouse, ...(has(STOCK) && cell(STOCK) ? { stock: Math.max(0, Math.trunc(Number(cell(STOCK)) || 0)) } : {}) };
    const existing = bySku.get(sku);
    if (!existing) {
      bySku.set(sku, { sku, name, categoryPath, description: str('descripcion') || null, optionName: str('opcion') || null, formUrl, imageUrls, status: status ?? 'DRAFT', variants: [variant] });
      continue;
    }
    if (!has('variante')) { fail('sku', `El SKU ${sku} está en más de una fila`); continue; }
    if (existing.name !== name) fail('nombre', `El SKU ${sku} ya se usó con otro nombre: ${existing.name}`);
    if (pathKey(existing.categoryPath) !== pathKey(categoryPath)) fail('categoria', `El SKU ${sku} aparece en dos categorías`);
    if (existing.variants.some((v) => v.label.toLowerCase() === label.toLowerCase())) fail('variante', `Variante repetida en ${sku}: ${label}`);
    if (existing.variants.length >= 100) fail('variante', 'Máximo 100 variantes por producto');
    else existing.variants.push(variant);
  }
  if (rows === 0) errors.push({ row: 1, column: '', message: 'El archivo no tiene productos' });
  if (!store || loose) return { same: 0, products: [...bySku.values()], columns, errors, rows, store };
  return { ...groupStore([...bySku.values()], stocked), columns, errors, rows, store };
}
