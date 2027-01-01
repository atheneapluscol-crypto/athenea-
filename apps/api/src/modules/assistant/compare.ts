import { Prisma } from '../../generated/prisma/client.js';

/** Un proveedor que pierde más de la mitad de lo suyo, y no son dos o tres, casi nunca es verdad: suele ser la lista. */
const FEW = 10;

/** Los pasos para dejar en `found` todo lo que es distinto entre el catálogo y la lista. Van por separado y la lista entra por tandas: cada uno es corto, y así ninguno se acerca al tope por consulta aunque el catálogo crezca.
 * Solo se miran las opciones que tienen proveedor: lo que se vende por su cuenta no sale de Dropi.
 * `gone`: los códigos que Dropi ya no publica. Que algo falte en la lista no dice nada: pudo quedar a medias. `stock`: cuántas quedan, si la lista no lo trae.
 */
export const differences = (list: string[], gone: string[], stock?: Record<string, number>) => [
  // Compilar la consulta en frío toma segundos, y aquí no ahorra nada
  Prisma.sql`SET LOCAL jit = off`,
  Prisma.sql`SET LOCAL work_mem = '64MB'`,
  Prisma.sql`CREATE TEMP TABLE found (kind text, sku text, name text, supplier text, product_id uuid, before jsonb, after jsonb, odd boolean, row jsonb) ON COMMIT DROP`,
  Prisma.sql`CREATE TEMP TABLE list (sku text, name text, search text, supplier text, warehouse text, price int, stock int, row jsonb) ON COMMIT DROP`,
  ...list.map((part) => Prisma.sql`
    INSERT INTO list SELECT x->>'sku', x->>'name', x->>'search', v->>'supplier', v->>'warehouse', (v->>'price')::int, (v->>'stock')::int, x
    FROM jsonb_array_elements(${part}::jsonb) x, LATERAL (SELECT x->'variants'->0 AS v) o`),
  ...(stock ? [Prisma.sql`UPDATE list SET stock = s.value::int FROM jsonb_each_text(${JSON.stringify(stock)}::jsonb) s WHERE s.key = list.sku`] : []),
  Prisma.sql`CREATE TEMP TABLE retired ON COMMIT DROP AS SELECT DISTINCT sku FROM jsonb_array_elements_text(${JSON.stringify(gone)}::jsonb) x(sku)`,
  Prisma.sql`
    CREATE TEMP TABLE mine ON COMMIT DROP AS
    SELECT coalesce(v.sku, p.sku) AS sku, p.id AS product_id, p.name, p.search_text AS search, p.status::text AS status, v.price, v.available, v.supplier, v.warehouse,
      count(*) OVER (PARTITION BY coalesce(v.sku, p.sku)) AS twins, count(*) FILTER (WHERE p.status = 'ACTIVE') OVER (PARTITION BY v.supplier) AS offered
    FROM variants v JOIN products p ON p.id = v.product_id WHERE v.supplier IS NOT NULL`,
  Prisma.sql`ANALYZE list (sku, search, supplier, warehouse, price, stock), mine`,
  Prisma.sql`
  INSERT INTO found
  WITH pair AS MATERIALIZED (
      SELECT m.*, l.sku IS NOT NULL AS there, l.name AS new_name, l.search AS new_search, l.supplier AS new_supplier, l.warehouse AS new_warehouse, l.price AS new_price, l.stock
      FROM mine m LEFT JOIN list l ON l.sku = m.sku WHERE m.twins = 1),
    missing AS (SELECT *, count(*) OVER (PARTITION BY supplier) AS lost FROM pair WHERE NOT there AND status = 'ACTIVE' AND sku IN (SELECT sku FROM retired))
  SELECT 'gone' AS kind, sku, name, supplier, product_id, '{}'::jsonb AS before, '{}'::jsonb AS after, lost > ${FEW} AND lost * 2 > offered AS odd, NULL::jsonb AS row FROM missing
  UNION ALL SELECT 'sold_out', sku, name, supplier, product_id, '{}', '{}', false, NULL FROM pair WHERE status = 'ACTIVE' AND available AND stock = 0
  UNION ALL SELECT 'price', sku, name, supplier, product_id, jsonb_build_object('price', price), jsonb_build_object('price', new_price), price > 0 AND (new_price > price * 1.5 OR new_price < price * 0.5), NULL
    FROM pair WHERE status = 'ACTIVE' AND new_price IS NOT NULL AND new_price IS DISTINCT FROM price
  UNION ALL SELECT 'moved', sku, name, supplier, product_id, jsonb_build_object('supplier', supplier, 'warehouse', warehouse), jsonb_build_object('supplier', new_supplier, 'warehouse', new_warehouse), false, NULL
    FROM pair WHERE status = 'ACTIVE' AND new_supplier IS NOT NULL AND (new_supplier <> supplier OR (new_warehouse IS NOT NULL AND new_warehouse IS DISTINCT FROM warehouse))
  UNION ALL SELECT 'renamed', p.sku, p.name, p.supplier, product_id, jsonb_build_object('name', p.name), jsonb_build_object('name', new_name), false, l.row FROM pair p JOIN list l ON l.sku = p.sku WHERE status = 'ACTIVE' AND new_search <> p.search
  -- Vuelve lo que estaba agotado, y lo que se ocultó porque se había acabado. Lo que archivó una persona se queda archivado
  UNION ALL SELECT 'back', sku, name, supplier, product_id, '{}', '{}', false, NULL FROM pair b
    WHERE there AND stock IS DISTINCT FROM 0 AND ((status = 'ACTIVE' AND NOT available AND stock > 0) OR (status = 'ARCHIVED' AND
      (SELECT c.kind FROM supply_changes c WHERE c.sku = b.sku AND c.state = 'APPLIED' AND c.kind IN ('gone', 'back') ORDER BY c.decided_at DESC LIMIT 1) = 'gone'))`,
  // La misma oferta con otro SKU no es nueva
  Prisma.sql`
  INSERT INTO found
  SELECT DISTINCT ON (search, supplier, warehouse, price) 'new', sku, name, coalesce(supplier, ''), NULL::uuid, '{}'::jsonb, jsonb_build_object('price', price, 'warehouse', warehouse), row ? 'odd', row FROM list l
    WHERE stock IS DISTINCT FROM 0 AND NOT EXISTS (SELECT 1 FROM products p WHERE p.sku = l.sku) AND NOT EXISTS (SELECT 1 FROM variants v WHERE v.sku = l.sku)
      AND NOT EXISTS (SELECT 1 FROM mine m WHERE m.search = l.search AND m.supplier = l.supplier AND m.warehouse IS NOT DISTINCT FROM l.warehouse AND m.price IS NOT DISTINCT FROM l.price)
    ORDER BY search, supplier, warehouse, price, sku`,
];

/** De qué se volvió a saber con esta lista. De lo demás sigue valiendo lo de antes. */
export const REVIEWED = Prisma.sql`(c.sku IN (SELECT sku FROM list) OR c.sku IN (SELECT sku FROM retired))`;
/** Cuántas están igual y cuántas no se proponen: las que no están en la página por agotadas o repetidas. */
export const TALLY = Prisma.sql`
  SELECT count(*)::int AS rows, (count(*) FILTER (WHERE here AND NOT told))::int AS same, (count(*) FILTER (WHERE NOT here AND NOT told))::int AS out, (SELECT count(*)::int FROM found) AS found
  FROM (SELECT l.sku IN (SELECT sku FROM mine WHERE sku IS NOT NULL) AS here, l.sku IN (SELECT sku FROM found) AS told FROM list l) x`;
