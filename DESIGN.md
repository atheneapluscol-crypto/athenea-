# Diseño del panel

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
