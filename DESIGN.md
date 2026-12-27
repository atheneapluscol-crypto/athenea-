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

**Composición:** noche en la portada, el encabezado de cada página, el puesto del producto y el cierre; blanco en el contenido. El azul pleno (`azure`) es solo de las capacitaciones.
- **Líneas de negocio:** mosaico, con las piezas anchas de noche y las pequeñas en `ice`. Cada una lleva su figura facetada (`components/site/glyphs.tsx`), hecha con los colores del logo. No usa los pósters de las categorías: traen fechas y textos que ya no se leen a ese tamaño. Esas imágenes salen al compartir el enlace de la categoría.
- **Catálogo:** árbol de categorías a la izquierda en computador, dos filas de pastillas en celular. La tarjeta enmarca la foto y dice nombre, detalle, precio y plazos sin tener que abrirla; el precio más bajo manda y el más alto acompaña.
- **Producto:** la foto como en una vitrina, con su propia luz y su reflejo, y al lado una hoja blanca con el precio, los plazos y WhatsApp. Cada plazo lleva su precio a la vista. En celular el precio y el botón quedan a mano.
- **Capacitaciones:** una biblioteca de videos y guías que se filtra. El video se reconoce por su miniatura; la guía, por la hoja dibujada. Por dentro (`components/site/classroom.tsx`), lo primero es el contenido: el video sobre la noche con la lista al lado, o la guía como una hoja blanca que sale de ella y se lee ahí mismo, también si es un PDF.
- **Textos y preguntas:** líneas finas, no tarjetas. Una descripción larga se pliega por títulos; quedan abiertos el primero y los que llevan a un formulario.

**Color** (en `globals.css`): `night` y `night-up`, fondos; `cyan`, la acción principal sobre noche; `mist`, texto secundario sobre noche; `ice`, fondo claro alterno. Sobre blanco la acción principal es `ink`.

**Letra:** Space Grotesk en títulos, la misma del lema del logo. Geist en lo demás.

**Portada** (`components/site/wordmark.tsx` y `app/(site)/hero.css`)
- Cada pieza se escribe en su estado final; la animación solo dice de dónde viene. Sin animación, la portada aparece armada.
- La entrada (`hw-*`) dura unos 5 s, corre una vez por carga y no se repite al volver desde otra página.
- Después la portada sigue viva (`hv-*`, en elementos con clase `live`): la luz va de la estrella al "+", las señales corren por la cuadrícula y el fondo respira. Es sutil y lenta, nunca un video ni la entrada repetida.
- Esa vida va en capas propias, solo con `transform` y `opacity`, fuera del SVG del logo: animar dentro del SVG costaba casi el triple. Se detiene al salir de la vista y no existe con movimiento reducido.
- `public/brand/wordmark.svg` es el mismo logo sin animación. Si cambia uno, cambia el otro.

**Reglas**
- La portada no muestra productos.
- Las tarjetas de producto y de capacitación no crecen ni acercan la foto al pasar el cursor: cambian el borde, la sombra y el color del título. En el mosaico de líneas de negocio la figura sí se asoma (`.tile-glyph`): es parte de su gracia.
- Los menús desplegables son propios (`sort-menu.tsx`), no los del sistema, y se manejan con el teclado.
- Los textos del dueño se guardan tal cual. El sitio pasa a frase los nombres en mayúsculas, separa el detalle del nombre, ordena las descripciones en títulos y listas, y quita los emojis (`lib/copy.ts`, `lib/product.ts`).
- Una línea, capacitación o gestión sin contenido no se muestra, ni en el menú.
