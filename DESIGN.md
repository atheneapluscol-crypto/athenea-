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
- Productos es una mesa de trabajo, no una tabla: el catálogo se recorre con fotos y por línea de negocio, y al abrir uno la lista queda al lado (desde 1280 px). Por revisar, sin foto y sin precio son colas: se guarda y aparece el siguiente. Solo se marca lo que se sale de lo normal; "Publicado" no se anuncia.
- Categorías es el catálogo en estantes: cada línea con lo que tiene dentro como portadas, en el orden de la página. Se arrastra para ordenar o mudar, se guarda al soltar y se puede deshacer; en la ficha se hace lo mismo con botones, para celular y teclado. Lo que no sale en la página va en gris y dice por qué.
- Capacitaciones muestra cada una con su portada, sus videos y guías como se reconocen en la página, y tres cifras: personas, cuántas terminaron y la calificación. En la ficha, cada pieza dice cuánta gente entró y cuánta terminó (`brand` claro y pleno en la misma barra), y cada pregunta de la encuesta lleva debajo sus respuestas: se edita y se lee en el mismo sitio. Un video se pega y trae su título y su duración.
- Sesiones en línea funciona como un calendario de trabajo (`components/agenda`), por mes, semana o día. Un espacio vacío se toca o se traza para crear; lo que hay se arrastra a otro día u hora y se estira de abajo para alargarlo, de a 15 minutos, siempre con "Deshacer". Con el dedo hay que dejarlo quieto un momento, para que la página se siga desplazando. Tocar algo abre su tarjeta pegada a él, con lo que más se hace (entrar, copiar o pegar el enlace); la ficha completa va al lado. En celular la tarjeta sale desde abajo y el mes lleva al día. Todo lo que se arrastra se puede hacer también desde la ficha.
- Carga masiva (`import-review.tsx`): antes de subir una lista se ve cada producto como va a quedar en la página, con su figura si falta la foto. Debajo de una línea fina va lo interno (SKU, y el proveedor o cuántas opciones tiene). Lo que ofrecen varios es una sola tarjeta, y en su ficha se ve quién ofrece cada opción y a cuánto. El color de aviso queda para lo que toca decidir: sin precio, o una opción que vale más del doble que otra, y ahí mismo se separan. Lo que se decide de a muchos se puede deshacer. Las categorías que se crean se dicen una vez, no en cada ficha. Las fotos se sueltan sobre un producto o todas juntas; lo que no coincidió se nombra.
- En el calendario, las sesiones van en `brand` claro y salen en la página; los pendientes, en blanco con casilla, y solo se ven en el panel. Ámbar es solo para lo que urge: una sesión a menos de siete días sin enlace, o un pendiente atrasado. Lo que se está escribiendo va en `ink`, ya en su lugar. En una serie semanal, cambiar o eliminar pregunta si es solo esa o también las que siguen; arrastrar mueve solo esa. Atajos: M, S, D, T, J, K y C.
- La entrada (`panel/(acceso)`) es la misma hoja del panel partida en dos: a la izquierda la noche con el emblema en cuadros (`entry-art.tsx`), a la derecha el formulario, solo. La trama es la del gráfico del Resumen: abre como columnas de un gráfico y tres de ellas quedan como las del templo del logo. Se arma una vez en cuatro segundos y después apenas respira; con movimiento reducido sale ya armada. El emblema no se repite en la esquina. Siempre oscura y azul, aunque en Personalización se elija otro tema o color; solo respeta el tamaño de letra. Sin registro ni otras formas de entrar.
- Perfil es un carné (la misma noche de la entrada, con su trama) que cambia mientras se escribe, junto a sus datos y su contraseña. Cambiar el correo pide la contraseña ahí mismo.
- Personalización se edita sobre el panel dibujado en pequeño: el menú y el Resumen con sus piezas reales, que se arrastran para ordenar y se ocultan con el ojo. Todo se ve y se guarda al instante, con "Volver a como venía" y "Deshacer". Solo cambia cómo se ve y se organiza el panel, nunca la página pública ni el negocio.
- El cambio de tema se extiende como agua (`lib/drop.ts`): un círculo que nace en lo elegido y cubre toda la página, con ondas tenues por dentro que se apagan. Sin color propio ni borde grueso: solo los dos temas. Es el único movimiento grande del panel, porque pasa muy de vez en cuando. Con movimiento reducido, cambia sin más.
- Elegir entre pocas opciones se hace viendo lo que cada una produce (temas, tamaños, gráfico, calendario), no con una lista ni con tres palabras en una barra. En una barra de opciones, lo elegido va en `lift`, que se distingue del fondo en los dos temas.
- El panel tiene tema claro y oscuro, seis colores y tres tamaños. Por eso ningún componente escribe un color: usa los tokens. Sobre `ink`, `brand` y `ok` el texto va en `sheet`, no en blanco, porque en el tema oscuro esos fondos son claros. Los colores se eligieron lejos del verde, el ámbar y el rojo, que son de los estados. `mark` es el + del nombre y no cambia. Lo que mida en píxeles para que quepa texto debe contar con la letra grande.
- La ficha se edita con la forma que verá el cliente: foto primero, una casilla por plazo con su precio y la descripción ya ordenada. Las opciones de nombre largo van en renglones.
- Los menús son propios (`picker.tsx`): con muchas opciones se busca escribiendo. Nada de `select` del sistema en lo que se rediseñe.
- Los avisos salen arriba al centro: abajo están los botones de guardar. En el calendario, abajo, para no tapar los nombres de los días.
- Un gráfico por pregunta (`trend-chart.tsx`): un solo color, `brand`, y `ink` en lo señalado. La trama de cuadros es textura; la altura de la columna es el dato exacto. Se lee también con el teclado y siempre dice contra qué se compara.
- El asistente es un búho, el de Atenea (`components/owl.tsx` el dibujo, `lib/owl.ts` cómo se mueve). Solo, escribe en su portátil y a ratos busca con la lupa; si alguien mueve el cursor o escribe, lo mira; al acercarse saluda, al abrir el chat vuela hasta él y guarda el portátil, mientras piensa vuelve a trabajar, y cuando algo queda aprobado se alegra. Cada gesto es una meta con resortes, no una animación grabada: se puede interrumpir siempre. Toma el color del panel; el portátil es siempre la noche. Solo va a 30 cuadros y con movimiento reducido se queda quieto.
- El chat del asistente muestra una cosa a la vez: el resumen, la conversación, o los cambios de una clase en toda la ventana, con una sola lista que se desplaza y los botones abajo. Nada de tarjetas dentro de tarjetas. Abre en el resumen; la conversación es otra pantalla, y se entra de una si llegó algo que no se ha visto. Una hoja trae su comparación en el mismo sitio, y solo el último mensaje tiene sus opciones abiertas. Con el chat cerrado, el búho avisa con una frase: "Ya está tu hoja".
- Movimiento de 150 a 200 ms y solo para indicar un cambio de estado. La excepción es el búho.
- Diálogos solo para confirmar lo que no se puede deshacer, o al salir con cambios sin guardar.

## Sitio público

**Escena:** un revendedor en el celular, entre un cliente y otro, que busca algo puntual y escribe por chat. Por eso la portada impresiona y todo lo demás va directo.

**Composición:** noche en la portada, la ficha del producto, cada pieza de capacitación, los referidos y el cierre; blanco en lo demás. El azul pleno (`azure`) es solo de las capacitaciones.

**Cómo empieza una página** (`PageHead`): su nombre sobre blanco y enseguida el contenido, que es lo que se vino a ver. Sin franja oscura, sin figura de adorno y sin repetir un mismo encabezado. En una categoría, el buscador va a la derecha del nombre y debajo lo que escribió el dueño, ya ordenado; en celular se entra directo a los productos y ese texto va al final, salvo que traiga condiciones en lista. Un título y una frase, nunca dos títulos seguidos: en Capacitaciones el calendario va justo debajo.

**Portada: una idea por sección.** Cada sección tiene una forma propia que no se repite en las demás. El mosaico con figuras es uno solo; si todo son fichas, nada destaca y la página se siente amontonada. Lo que las une es lo que no se ve: las mismas columnas (un tercio y dos tercios, las del mosaico), la misma letra y mucho aire (`SECTION` en `app/(site)/page.tsx`).
1. *Empieza a vender con ATHENEA+*, justo después de la portada (pedido por el usuario) y siempre, también para quien ya se registró: hay quien consigue gente en persona y la registra desde su propio celular (pedido por el jefe). A esa persona `/unirme` le abre directo la hoja en blanco, una detrás de otra; las capacitaciones le siguen abiertas. Es la misma noche de la portada que sigue de largo (`.after-hero`): sin raya ni corte entre las dos, con la luz, la cuadrícula y el polvo perdiéndose hacia abajo.
2. *¿Qué quieres vender?* El mosaico.
3. *La venta se cierra por chat.* Una venta que ocurre (`sale.tsx`): elegir, consultar, cerrar. Corre una vez al llegar; tocar un paso lleva a ese momento. Sin cajas ni figuras. A quien ya se registró le sigue *Aprende a vender, gratis.*: un índice y una sola figura enorme, la de la capacitación que se señala.
4. *Centro de gestiones.* Un tablero partido en casillas, sin figuras; las columnas coinciden aunque la última fila no se llene. Es la herramienta de quien ya vende: por eso está también en el menú. Los referidos no van aquí, tienen su página; un enlace en la bajada lleva a ella, que en celular no está en la barra.
5. *Preguntas frecuentes.* Solo texto. Seis a la vista y el resto al pedirlas.
6. *Una visión que se convierte en oportunidades.* (título elegido por el fundador) (`founder.tsx`) El fundador habla: su foto en un marco inclinado como la "A" del logo y, al lado, una frase suya en grande, con sus palabras. Debajo de una línea fina, quién es y qué es la empresa; en el celular, ese bloque completo va pegado a la foto y después siguen el título y la frase (pedido por él). Sin iconos, sin cajas y sin palabras de color en el título: el boceto que mandó sirvió para la foto, no para el texto ni la composición. La luz recorre el marco al llegar. La foto se trata como fotografía: con su fondo de estudio, sin recortarla ni ponerle halo, porque así se veía pegada y artificial. Se llega también desde "Nosotros", en el pie.

- **Una figura que acompaña un título** (unirse, una capacitación) va completa y centrada a lo alto de su lado. Cortada por el borde de abajo se veía mal puesta. En el mosaico sí se salen: ahí la pieza es la que manda.
- **Líneas de negocio:** mosaico, con las piezas anchas de noche y las pequeñas en `ice`. Cada una lleva su figura facetada (se dibuja en `apps/web/figures`, `npm run figures`), hecha con los colores del logo. No usa los pósters de las categorías: traen fechas y textos que ya no se leen a ese tamaño. Esas imágenes salen al compartir el enlace de la categoría.
  - *Una línea sin productos todavía* (Tienda) se muestra igual y dice «Subiendo productos». Por dentro es la misma página que las demás: sus secciones en cuadros que abren, el buscador y «Todos los productos», con el aviso y el chat donde irá la lista. Una sección visible sale siempre, tenga o no productos: así la línea no se encoge al publicar el primero. Mientras está vacía dice «Muy pronto» y lleva su figura, una distinta por sección; con productos, la imagen que le puso el dueño. Las que ya tienen productos van primero, y en la portada y en los filtros solo se nombran esas.
  - *Lo que viene* (`soon` en `contenido.ts`) es la única casilla de contorno, sobre papel cuadriculado: se nota que todavía no existe. Su figura pesa y se sale de la esquina como las demás: la llama y el rayo ya tallados y, alrededor, tres piedras apenas trazadas. Al acercarse, esas tres se encienden una por una. Nunca lleva a ninguna parte.
  - *Cada figura tiene su gesto* (`figure.tsx`): al acercarse se asoma y sus partes se separan y se encienden por turnos, según lo que es. La señal sale onda por onda, detrás de una pantalla había otras dos, las monedas se abren, el avión deja rastro, el diamante brilla, la caja se destapa. No se repite un mismo truco en todas. Las partes y a dónde van se dibujan en `figures.ts`; los trazos se quedan en el archivo. En celular no hay cursor: se abren al subir por la pantalla. Las figuras de las secciones de Tienda hacen lo mismo.
- **Moverse en celular** (`tab-bar.tsx`): una barra abajo, de noche, con lo que más se usa y Escríbenos en `cyan`. No hay menú que abrir: lo demás está en el pie. El encabezado se va al bajar. En la ficha, el precio y el botón van encima de la barra.
- **Como app** (`public/manifest.webmanifest`, `public/sw.js`, `components/site/app.tsx`): se instala desde un botón en el encabezado del celular, que solo sale donde se puede; en iPhone explica los dos pasos. Abierta desde su ícono (`data-app`) tiene una sola barra arriba, el pie solo en Inicio y respeta el reloj y la barra de gestos (`--top`, `--tabs`). Sin internet abre lo último visto y lo dice; lo que no se había visto lo explica una pantalla propia. Con internet nunca se muestra algo guardado: los precios llegan siempre frescos. El panel no se instala ni guarda nada.
- **Catálogo** (`catalog.tsx`): nada se despliega; todo lo que se puede elegir está a la vista.
  - *En computador*, las líneas van en una barra bajo el menú, en todas las páginas del catálogo y siempre en el mismo orden. Dentro de una línea, sus secciones son puertas con la imagen que les puso el dueño, recortada para que mande el logo de la marca; debajo, todos sus productos. Dentro de una sección, sus hermanas van en pastillas.
  - *En celular*, las líneas van en cuadros con su figura, tres por fila, todas a la vista y sin deslizar nada; debajo, los productos de una vez. Dentro de una línea, sus secciones salen igual, con la imagen del dueño. Nada se desliza de lado ni se amontona en filas de filtros: ordenar y buscar esperan a la sección, donde sirven. Para volver, una sola barra pegada arriba (`back.tsx`), también en la ficha: dice dónde se está y a dónde lleva, y devuelve al mismo punto de la lista. Lo escogió el usuario entre tres maquetas.
- **Tarjeta de producto:** enmarca la foto y dice nombre, detalle, precio y plazos sin tener que abrirla; el precio más bajo manda y el más alto acompaña. En celular no lleva marco: el nombre completo, "Desde" el precio más bajo y los plazos en un renglón ("30 a 365 días"), para que ninguna quede con un hueco por lo que trae la de al lado.
- **Producto:** la foto como en una vitrina, con su propia luz y su reflejo, y al lado una hoja blanca con el precio, los plazos y la consulta por chat. Cada plazo lleva su precio a la vista. En celular el precio y el botón quedan a mano.
- **Escríbenos** (`channels.tsx`): todo botón de contacto abre el mismo chat de la página (`support-chat.tsx`), con el mensaje o la consulta ya puestos. Es el único canal de atención: los demás (Telegram, Discord, redes) son para novedades y solo salen en el pie.
- **Capacitaciones** (`pieces.tsx`, `library.tsx`): cada una es un mosaico con su ficha en azul y, alrededor, los videos de noche y las guías en claro. El video es una pantalla con el bisel de las figuras; la guía, unas hojas.
- **Encuesta** (`survey.tsx`): aparece al terminar, sin ventana encima, una pregunta a la vez. Las estrellas van talladas como las figuras. Responder una pregunta pasa a la siguiente; enviar siempre es un botón.
- **Sesiones en línea** (`live.tsx`): el mes a la izquierda y, a la derecha, la sesión señalada de noche con su hoja de calendario (`DayLeaf`), y debajo las que siguen. Elegir en el mes o en la lista cambia la ficha; en celular, además, lleva hasta ella. Siempre en hora de Colombia, y lo dice. El calendario está siempre: sin sesiones, muestra el mes con el día de hoy y, en la ficha, que pronto se anuncia la próxima, con la hoja en blanco y el chat para preguntar. La portada muestra solo la próxima, y sin ninguna no la nombra.
- **Referidos** (`referral.tsx`): una escena de noche. A la izquierda, los tres pasos unidos como los nudos de la figura de la red; a la derecha, la hoja blanca con el formulario en dos partes, tú y la persona que presentas. Sin cuenta: los datos de quien registra quedan en su navegador. Al terminar, el mismo sitio muestra el código.
- **Registro** (`join.tsx`): tres preguntas de lo que se acaba de ver y los datos, en una sola hoja. Se responde una vez y se explica ahí mismo, se acierte o no; fallar no detiene a nadie. El círculo de cada opción ya está antes de responder, para que nada se corra.
- **Una pieza por dentro** (`stage.tsx`, `lesson.tsx`): cada video o guía tiene su propia dirección, para compartirla por WhatsApp. A la izquierda qué es y un botón; a la derecha la pieza en grande. El video crece al reproducirlo, y debajo corre lo que se dice (`transcript.tsx`): los dos caben a la vez en la pantalla (en un celular acostado, uno al lado del otro), se resalta la frase que suena y tocar una lleva el video ahí. Si alguien mueve la lista para leer otra parte, se queda quieta un momento y después vuelve a la frase que suena. La guía en PDF muestra sus propias hojas en abanico y se lee a pantalla completa (`pdf.tsx`), nunca en el visor gris del navegador ni como una hoja larga metida en la página. La guía escrita se lee enseguida, con un espacio por título.
- **Guías interactivas** (`guide.tsx`, `guide-steps.tsx`; lo que dicen, en `src/guides`): no repiten los videos, son para practicar y tener a la mano al vender. Una sola cosa por paso: a la izquierda la pregunta y el momento del video que la explica; a la derecha, en una hoja blanca, lo que se toca (escoger, mover un precio, armar un mensaje, responderle a un cliente, marcar una lista, ver el viernes de pago). Atrás y Siguiente no cambian de sitio; en celular quedan pegados abajo. La dirección guarda el paso: quien sale por un botón y vuelve atrás sigue donde iba. Debajo de un video, la guía se ofrece en un cuadro y se abre ahí mismo. En una captura, lo que se señala va en naranja: es el único sitio donde se usa, para que no se confunda con los botones azules.
- **La guía en PDF** (`guias/`, `npm run guias`): sale del mismo contenido y se descarga al final. La hoja tiene la forma de un celular (4,5 × 8 pulgadas), con un paso por hoja; lo que en la página se mueve, ahí es una tabla con ejemplos. Al cambiar una guía hay que volver a hacerla.
- **El pie** (`footer.tsx`): la noche de la portada otra vez, con una raya de luz arriba. Primero la invitación a preguntar, con su botón y el horario; después el índice en cuatro columnas de tres. En celular va sin títulos y sin lo que ya está en la barra de abajo. Lo que todavía no existe (redes y canales sin dirección) se nombra una sola vez, apagado, bajo «Muy pronto también en»; al ponerle su dirección en `contenido.ts` pasa solo a «Síguenos». Abajo, quién responde (HARS GROUP y su NIT) y el enlace a la Superintendencia, que la ley pide a quien vende por internet.
- **Textos y preguntas:** líneas finas, no tarjetas ni figuras. Una descripción larga se pliega por títulos; quedan abiertos el primero y los que llevan a un formulario.

**Color** (en `globals.css`): `night` y `night-up`, fondos; `cyan`, la acción principal sobre noche; `mist`, texto secundario sobre noche; `ice`, fondo claro alterno. Sobre blanco la acción principal es `ink`.

**Letra:** Space Grotesk en títulos, la misma del lema del logo. Geist en lo demás. Una sola escala, en `globals.css`: cada escalón es 1,4 veces el anterior, para que la diferencia siempre se note.

| Escalón | Computador / celular | Para qué |
|---|---|---|
| `text-title` | 56 / 34 | El título de la página y el de cada sección de la portada |
| `text-part` | 40 / 28 | Una parte dentro de otra página, el precio de la ficha, un título largo (más de 48 letras; más de 28 en un producto) |
| `text-piece` | 28 / 24 | El nombre de una ficha, un paso, una capacitación; un título larguísimo (más de 72) |
| `text-item` | 20 / 18 | Una pregunta, una gestión, un precio en el catálogo |
| `text-lead` | 20 / 18 | La frase que acompaña a un título, en Geist |
| `text-base` | 16 | Leer, botones y menú |
| `text-sm` | 14 | Lo que acompaña: ruta, detalle, plazos, notas |

Solo la barra de abajo del celular usa 12, para que sus cinco nombres quepan completos.

El lema de la portada es parte del dibujo del logo y se mide con él.

**Iconos:** tres tamaños y un lugar para cada uno.
- 20 junto a un texto, 24 cuando va solo en un botón, 16 junto a la letra de 14.
- Lo que dice qué hace el botón (escribir, reproducir, buscar, compartir) va antes del texto. La flecha hacia abajo de lo que abre un menú va después. La flecha que lleva a otro lado va siempre después (`Arrow`), inclinada si sale del sitio.
- En una ficha o casilla: abajo a la izquierda, un dato y la flecha pegados (`Foot`). La figura queda a la derecha.
- En una fila: al borde derecho, a la altura del primer renglón (`h-[1lh]`), para que todos formen una columna. Vale para la flecha y para el "+".

`apps/web/test/scale.test.ts` falla si un componente usa otro tamaño de letra o de icono.

**Portada** (`components/site/wordmark.tsx` y `app/(site)/hero.css`)
- Cada pieza se escribe en su estado final; la animación solo dice de dónde viene. Sin animación, la portada aparece armada.
- La entrada (`hw-*`) dura unos 5 s, corre una vez por carga y no se repite al volver desde otra página.
- Después la portada sigue viva (`hv-*`, en elementos con clase `live`): la luz va de la estrella al "+", las señales corren por la cuadrícula y el fondo respira. Es sutil y lenta, nunca un video ni la entrada repetida.
- Alrededor del logo, las seis primeras líneas de negocio con su figura (`NODES`). En computador caen en cruces de la cuadrícula y muestran su nombre al señalarlas; en celular forman un arco sobre el logo. Son un atajo al catálogo, no botones: sin caja ni borde. Ninguna usa la estrella, que es del logo.
- Esa vida va en capas propias, solo con `transform` y `opacity`, fuera del SVG del logo: animar dentro del SVG costaba casi el triple. Se detiene al salir de la vista y no existe con movimiento reducido.
- `public/brand/wordmark.svg` es el mismo logo sin animación. Si cambia uno, cambia el otro.

**Reglas**
- La portada no muestra productos.
- Las tarjetas de producto y de capacitación no crecen ni acercan la foto al pasar el cursor: cambian el borde, la sombra y el color del título. En los mosaicos la figura sí se asoma (`.tile-glyph`) y se mueve por partes: es parte de su gracia.
- **De una pantalla a otra, en celular** (`template.tsx`): la nueva entra desde la derecha en 220 ms; entre las de la barra, solo se funden. El encabezado y la barra se quedan quietos. En computador cambia y ya, y al volver también.
- Los menús desplegables son propios (`sort-menu.tsx`), no los del sistema, y se manejan con el teclado.
- Los textos del dueño se guardan tal cual. El sitio pasa a frase los nombres en mayúsculas, separa el detalle del nombre, ordena las descripciones en títulos y listas, y quita los emojis (`lib/copy.ts`, `lib/product.ts`).
- Una línea, capacitación o gestión sin contenido no se muestra, ni en el menú. La excepción es una línea que ya tiene sus secciones: esa está por abrir.
