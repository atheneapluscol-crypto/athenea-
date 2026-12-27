# Diseño

Dos superficies: el **panel** (claro y denso) y el **sitio público** (la noche de la portada). Comparten `ink`, `brand` y Geist.

## Panel

**Escena:** el dueño, de día, en un computador de oficina, revisando decenas de productos seguidos; a ratos, una consulta rápida desde el celular. Por eso es claro, sobrio y denso sin apretar.

**Composición:** menú sobre un lienzo gris azulado y una sola hoja blanca con el trabajo. Dentro de la hoja, líneas finas en vez de tarjetas sueltas.

**Color** (tokens en `apps/web/src/app/globals.css`)
- `ink`, azul marino del emblema: texto y acción principal.
- `brand`, azul del emblema: foco, selección y enlaces. Nunca decoración.
- Verde, ámbar y rojo solo para estados.

**Reglas**
- Una acción principal por vista o por fila. Oscura si hay algo pendiente, clara si no.
- Una familia tipográfica (Geist). Números tabulares en precios y conteos.
- Los estados se dicen con palabra y color, nunca solo con color.
- Filtros, pestañas y página viven en la URL.
- Movimiento de 150 a 200 ms y solo para indicar un cambio de estado.
- Diálogos solo para confirmar lo que no se puede deshacer.

## Sitio público

**Escena:** un revendedor en el celular, entre un cliente y otro, que busca algo puntual y escribe por WhatsApp. Por eso la portada impresiona y todo lo demás va directo.

**Composición:** noche en la portada, el encabezado de cada página y el cierre; blanco en el contenido. Las listas llevan líneas finas, no tarjetas. El azul pleno (`azure`) es solo de las capacitaciones.

**Color** (en `globals.css`): `night` y `night-up`, fondos; `cyan`, la acción principal sobre noche; `mist`, texto secundario sobre noche; `ice`, fondo claro alterno. Sobre blanco la acción principal es `ink`.

**Letra:** Space Grotesk en títulos, la misma del lema del logo. Geist en lo demás.

**Portada** (`components/site/wordmark.tsx` y `app/(site)/hero.css`)
- Cada pieza se escribe en su estado final; la animación solo dice de dónde viene. Sin animación, la portada aparece armada.
- Dura unos 5 s, corre una vez por carga y no se repite al volver desde otra página. Nada queda en bucle.
- `public/brand/wordmark.svg` es el mismo logo sin animación. Si cambia uno, cambia el otro.

**Reglas**
- La portada no muestra productos.
- Los textos del dueño se guardan tal cual. El sitio pasa a frase los nombres de categoría en mayúsculas y quita los emojis de títulos, preguntas y descripciones de categoría (`lib/copy.ts`).
- Una línea, capacitación o gestión sin contenido no se muestra, ni en el menú.
