# ATHENEA+

| Carpeta | Qué es |
|---|---|
| `apps/api` | Monolito modular: NestJS + Fastify, PostgreSQL (Prisma), Redis (caché y tareas con BullMQ) |
| `apps/web` | Next.js: página pública (`/`) y panel del dueño (`/panel`; en producción, en su propio dominio) |
| `packages/contracts` | Esquemas zod que comparten la API y la web |
| `deploy` | Producción: nginx, Docker, respaldos |

El producto está descrito en `PRODUCT.md` y el sistema visual en `DESIGN.md`.

## Cómo funciona el negocio

- **Distribuidor** = revendedor: quien vende a sus clientes las cuentas y servicios de la página. No tiene cuenta ni inicia sesión, tampoco para las capacitaciones: se le abren cuando deja sus datos en `/unirme`.
- Ve el servicio que quiere vender y lo consulta por chat, en la línea que elija (WhatsApp, Telegram o Discord). **La venta se cierra por chat**, no en la página. Allá también se atiende: el panel solo guarda el registro de lo que preguntaron, sin estados ni nada que marcar.
- **Una persona** en las cifras de Capacitaciones es un navegador: cada uno guarda un número al azar, sin nombre ni ningún otro dato. Quien entra desde el celular y desde el computador cuenta dos veces. Entró = reprodujo el video o abrió la guía; terminó = llegó al 90 % del video habiendo visto al menos la mitad, a la última página o al final del texto. La encuesta aparece al terminar, una sola vez.
- **Referido** = alguien que quiere vender y llega presentado por un distribuidor (`/referidos`). El mismo distribuidor no puede presentar dos veces a la misma persona; si lo hacen dos distintos, el panel dice quién fue el primero.
- El equipo de desarrollo sube los productos de forma masiva; el dueño los revisa uno por uno y edita lo que haga falta.

## Arrancar

```bash
npm install
npm run infra:up                          # Postgres :55432 y Redis :56379
cp apps/api/.env.example apps/api/.env
npx turbo run build --filter=@athenea/api
cd apps/api
node --env-file=.env ../../node_modules/.bin/prisma migrate deploy
npm run db:seed                           # categorías
npm run acceso                            # el código del dueño para entrar al panel
cd ../..
npm run dev                               # sitio en :3100, panel en :3100/panel, API en :4000 y proceso de tareas
```

Al panel entran varias personas, cada una con su propio código de doce signos, que inventa el sistema. El dueño y quien desarrolla las agregan en **Personas** con solo el nombre, les dan otro código o las quitan; en lo demás, todas pueden lo mismo. En **Perfil** cada quien cambia su nombre, su foto y crea otro código (el anterior deja de servir y se cierran los demás equipos); en **Personalización**, el tema, el color, el tamaño, el orden del menú y del Resumen, y cómo abre cada cosa. Se guarda en su cuenta (`users.preferences`), así que lo sigue a cualquier equipo. Los dos códigos que no se piden en el panel salen de `apps/api`: `npm run acceso` da uno nuevo al dueño y `npm run acceso -- desarrollador "Su nombre"` a quien desarrolla. Se muestran una sola vez. En producción: `ssh athenea 'cd /srv/athenea/deploy && docker compose exec -T api1 node dist/access.js'`.

### Varias personas a la vez

- Se ve quién más está, en qué producto, su cursor y el campo donde escribe. Va por una conexión abierta (`/api/admin/live`, módulo `live`); entre las copias de la API se cuenta por Redis. No se guarda nada de por dónde se movió nadie, y si la conexión falla, el panel sigue funcionando igual.
- El cursor se manda como "a media altura del campo Precio" y no en píxeles (`lib/spot.ts`): cae en el mismo sitio en pantallas de distinto tamaño. Un `Field` ya se reconoce solo; a otra pieza se le pone `data-at`.
- Nadie le borra el trabajo a nadie: al guardar un producto se manda de cuándo es la versión que se estaba editando (`seen`), y si alguien guardó antes, la API responde 409. Lo que guarda el otro llega solo al editor y se suma (`lib/merge.ts`); si los dos cambiaron lo mismo, se pregunta. Esto vale para productos; en lo demás del panel queda lo último que se guarde.
- En **Personas** se ve qué cambió cada quien, con el antes y el después; lo ven solo el dueño y quien desarrolla. Se anota en palabras al guardar. De aspirantes y referidos no se copia el nombre: si se borran, no queda en el historial.
- El tope de solicitudes del panel se cuenta por persona, no por dirección: un equipo en la misma oficina comparte una sola.
- **Revisado** dice qué productos ya miró alguien, y quién. No cambia nada en la página. En la cola de revisión cada uno avanza por los que nadie tiene abiertos.

La web reenvía `/api/*` a `API_URL` (por defecto `http://localhost:4000`). Ese valor queda fijo **al compilar**: en producción defínelo antes de `npm run build`.

## Página pública

- Portada, fichas, capacitaciones y textos legales se sirven ya hechos. Por eso **la API debe estar encendida al compilar la web**; si luego se cae, se sigue mostrando la última versión buena.
- Cuando el dueño guarda algo, la API avisa a la web (`WEB_URL` y `WEB_SERVER_KEY` en `apps/api/.env`, la misma clave en `apps/web/.env.local`) y el cambio sale en la siguiente visita. Con varias copias de la web, `WEB_URL` lleva todas, separadas por coma. El aviso dice qué páginas cambian (`catalogTag`): un precio rehace su ficha y las listas donde sale, no todo el catálogo. En producción la web además pregunta cada 5 segundos, por si se perdió uno.
- Las páginas ya hechas se guardan en disco (`apps/web/paginas.mjs`, `PAGES_DIR`) y las comparten todas las copias. El proceso de tareas las deja listas de antemano recorriendo el mapa del sitio (`warmer.service.ts`): unos 40 minutos para 50.000 productos después de publicar.
- Los textos de la página (portada, contacto, líneas de WhatsApp, Telegram y Discord, preguntas, gestiones y legales) están en `packages/contracts/src/contenido.ts`, y los del fundador en `components/site/founder.tsx`. Se publican con el código: lo que se ve en local es lo que sale. Lo del panel (productos, categorías, capacitaciones) vive en la base; `node deploy/comparar.mjs` dice en qué se distinguen dos sitios.
- Al publicar una versión, primero la API (con `prisma migrate deploy`) y luego la web, siempre con `npm run build`: así ninguna arranca con respuestas guardadas por la versión anterior.
- Si a un visitante se le cae la página (un archivo que no llegó, un corte de internet), se recarga sola una vez. El fallo queda en el registro de la web como `Fallo en el navegador`, con la ruta y la causa, sin datos de la persona.
- Una pestaña abierta se entera de que hay otra versión (`/version`) y se actualiza al volver a ella o en el siguiente enlace. En el panel, solo en el siguiente enlace y avisando si hay cambios sin guardar.
- Para publicar sin cortes, compila aparte, deja en la versión nueva los archivos de `.next/static` de la anterior y cambia al final. Así siguen funcionando las pestañas que ya estaban abiertas.
- Las guías en PDF se leen dentro de la página. Uno de otro sitio que no lo permita se ofrece para abrir aparte.
- Cada orden y cada página del catálogo tienen su dirección (`/catalogo/menor-precio/2`, ver `src/lib/listing-url.ts`) y se guardan ya hechos. Lo único que se arma en cada visita es una búsqueda (`/buscar?q=…`). No uses `?` para cambiar lo que muestra una página ya hecha: al navegar, Next no lo distingue.
- Las figuras son archivos (`public/figuras`). Se dibujan en `figures/figures.ts` y se escriben con `npm run figures`.
- Las direcciones `/categoria/…`, `/producto/…`, `/terminos` y `/politica-privacidad` son las de la página anterior.
- Las demás variables están en `apps/web/.env.example`.

## Fotos

Visitar la página nunca descarga ni convierte una foto: solo entrega archivos listos.

1. Se puede enlazar una imagen de cualquier sitio, en el panel o en el Excel.
2. El proceso de tareas la nota en segundos, la trae, la guarda en varios tamaños (AVIF, WebP para los navegadores viejos y un JPG para la vista previa en WhatsApp) y cambia el enlace. Mientras tanto se ve la original.
3. Si no se pudo traer, conserva el enlace y reintenta al minuto, a los 10, a la hora y luego cada día. El motivo queda en la tabla `images`.

Se guardan en el disco del servidor (`MEDIA_DIR`), igual que lo que el dueño sube desde el panel, y nginx las entrega sin pasar por nadie. El nombre sale del contenido: el archivo nunca cambia y el navegador lo guarda para siempre.

Al acercarse a un producto (el cursor encima, o el dedo al tocar), su ficha y su foto grande empiezan a llegar (`components/site/ahead.tsx`). Mientras termina la grande se ve la que ya estaba en la lista: nunca hay un hueco.

## Capacitaciones

Los videos están en Bunny Stream. La página los pide con un enlace firmado que vence a las 4 horas (`BUNNY_LIBRARY_ID`, `BUNNY_TOKEN_KEY` y `BUNNY_CDN_HOST`, en el `.env` del servidor). En el panel se pega el id del video.

Las guías en PDF se hacen aquí, en `guias/`:

- `guias.mjs`: lo que dice cada una. `piezas.mjs` y `estilo.css`: cómo se ve.
- `npm run guias -- <carpeta>` hace los PDF, y falla si algo no cabe en su hoja.
- `npm run guias:capturas` vuelve a tomar las capturas de la página que salen en ellas (`SITIO`, por defecto la local), con el lugar de cada cosa que se señala. Úsalo cuando cambie el diseño o un precio de los ejemplos.
- `capacitaciones.mjs`: qué va en cada capacitación y en qué orden. `cargar.mjs` lo sube por el panel. No toca lo que ya existe, a menos que se le pida `rehacer`.
- `transcripciones/<video>.txt`: lo que se dice en cada video, una frase por renglón con su tiempo. Si un video cambia, `transcribir.py` hace el borrador en este equipo, se lee y se corrige, y `cargar.mjs transcripciones` lo sube sin tocar nada más. También se edita en el panel, o se trae de un archivo de subtítulos (.srt, .vtt).

## Publicar

Un solo comando, desde este equipo y en `main`, con todo guardado en git:

```bash
npm run publicar
```

Prueba (tipos, web, API con base y Redis de verdad, dependencias), sube a GitHub, publica en el servidor y pregunta por internet si la página ya atiende con ese cambio. Si algo falla se detiene y lo dice, y producción sigue como estaba. Es el único camino: así GitHub, el servidor y este equipo nunca quedan distintos. Está en `deploy/subir.sh`.

En `deploy/` está todo para un servidor con Docker (unos 8 GB de RAM). nginx atiende directo a internet y saca y renueva solo sus certificados (`nginx/entrada.sh`).

Un servidor nuevo, con Ubuntu y tu llave SSH (aquí se llama `athenea` en `~/.ssh/config`):

```bash
ssh athenea 'cat > servidor.sh && sh servidor.sh' < deploy/servidor.sh   # solo entra SSH y con llave, parches automáticos, Docker
git remote add servidor athenea:/srv/athenea
git push servidor main                                                   # así llega cada versión
```

Y allá, en `/srv/athenea/deploy`:

```bash
cp .env.example .env                      # las dos direcciones, las claves y los dominios que se atienden
docker compose build api1
docker compose up -d --wait api1 api2 worker    # la web necesita la API encendida para compilarse
docker compose build web1
docker compose up -d
```

Las versiones siguientes, con `npm run publicar`. Allá corre `publicar.sh`: guarda la base, compila, cambia las copias de a una para que nadie lo note y, si la versión nueva no arranca, vuelve a la anterior. Antes de cambiar la web, una copia de la nueva a la que todavía no le llega nadie deja hechas las 4.000 páginas más visitadas del día. Compilar pasa en el mismo servidor, con la prioridad más baja (`cpu_shares`). Al final, `velocidad.sh` mide cuánto tarda el servidor en entregar cada vista y avisa de las lentas; también sirve sola: `ssh athenea 'sh /srv/athenea/deploy/velocidad.sh'`.

**Sin dominio todavía**, se dejan vacíos `HTTPS_NAMES` y `WEB_ADDRESS`, `SITE_URL=http://localhost:4800` y `PANEL_URL=http://administrar.localhost:4800`. Se ve solo desde un equipo con la llave: con `ssh -N -L 4800:127.0.0.1:80 athenea` abierto, en esas mismas direcciones. Al llegar el dominio, `sh direccion.sh https://… https://…` cambia todo de una vez: las claves, las fotos guardadas y la web compilada.

`backup` guarda la base cada día en `deploy/respaldos` y no quita las viejas; `publicar.sh` guarda otra antes de cada versión. Fuera del servidor están las copias que Hostinger hace de toda la máquina (hPanel, VPS, *Snapshots & Backups*). Para volver a una de las nuestras: `docker compose exec -T postgres pg_restore -U athenea -d athenea --clean --if-exists < copia.dump`, con la API y las tareas apagadas (`docker compose stop api1 api2 worker`).

### Revisión de cada cambio

[CodeRabbit](https://coderabbit.ai) lee cada cambio, sobre todo por seguridad, con lo que dice `.coderabbit.yaml`:

- **Antes de publicar.** `npm run publicar` le pide leer lo que todavía no está en GitHub y se detiene si ve algo grave. `npm run revisar` hace solo eso. Si se leyó y no hay que corregirlo: `npm run publicar -- --revisado`.
- **En un pull request,** al comentar `@coderabbitai review`. Por su cuenta solo lo hace en repositorios públicos con 10 estrellas o más.

En un equipo nuevo: `curl -fsSL https://cli.coderabbit.ai/install.sh | sh` y `coderabbit auth login`.

### Probar el armado completo

Cuando cambie algo de `deploy/` (Docker, nginx, los guiones), además se arma aquí igual que en producción y se usa desde un navegador, como el dueño y como un visitante:

```bash
sh e2e/montar.sh && sh deploy/puertas.sh http://localhost:4800 http://administrar.localhost:4800
cd e2e && npm test
```

Una migración que quita o cambia columnas va en una versión posterior a la que deja de usarlas: mientras se publica, la versión anterior sigue atendiendo con la base nueva. `test/unit/migraciones.test.ts` lo exige.

### La página y el panel, separados

| Dominio | Qué hay |
|---|---|
| `atheneaplus.com` | La página. Aquí `/panel`, `/api/admin` y `/api/auth` no existen: responden 404, ni siquiera se puede intentar un código |
| El del panel, uno propio (`PANEL_URL`) | El panel, con el código de cada persona. "Ver en la página" abre en el otro dominio |

La separación está dos veces: en nginx, donde cada dominio es una puerta con su certificado (`nginx/nginx.conf` y `nginx/panel.conf`), y en la API, con `PANEL_URL`. Cada dominio solo puede escribir en lo suyo, y la sesión no sale del panel. Sin `PANEL_URL` (al desarrollar) todo comparte dominio.

Solo se atienden los dominios de `HTTPS_NAMES`; a cualquier otro, y a la IP pelada, no se le responde nada. Para publicar el panel: su registro DNS (tipo A, a la IP del servidor), su dirección en `PANEL_URL`, su nombre en `HTTPS_NAMES`, y `npm run publicar`.

Se hablan por la base, nunca de un dominio al otro: lo que el dueño guarda sale en la página en unos 2 segundos, y lo que llega de la página (consultas, referidos, aspirantes) aparece en el panel en máximo 15, sin recargar (`INCOMING`).

Después de publicar, y cada vez que se toque algo de esto, desde cualquier equipo:

```bash
sh deploy/puertas.sh https://atheneaplus.com https://el-del-panel
```

## Qué pasa cuando algo falla

| Falla | Qué ve quien visita | Cómo se recupera |
|---|---|---|
| Redis caído o trabado | Nada: la API responde de memoria y de la base | Solo |
| Postgres caído o trabado | Todo lo ya visitado. Una página que nadie había abierto muestra la de espera | Solo |
| API caída o trabada | Igual. Una búsqueda nueva ofrece escribir por chat | Hay dos copias. A la trabada la cierra su chequeo de salud en cerca de un minuto, y Docker la levanta |
| Web caída o trabada | nginx sigue mostrando la última versión buena | Igual, con tres copias |
| Todas las copias demoradas a la vez, por exceso de gente | Más lento, pero responde: a ninguna se la da por muerta | Primero se suelta lo que el navegador adelanta por si acaso |
| La web estaba apagada cuando el dueño guardó un cambio | El cambio, al volver | La API anota qué cambió y la web lo pregunta |
| El sitio de donde venía una foto desaparece | Nada: la copia es nuestra | |
| Una foto no llega al navegador | Se vuelve a pedir sola, 3 veces | También al volver el internet |
| Avalancha a la misma página | Nada: nginx la pide una vez por segundo y la reparte | |
| Avalancha de una sola persona o robot | A ella, 429. A los demás, nada | Límites por IP en nginx y en la API |
| Más solicitudes de las que la API puede atender | 503 al instante, en vez de dejar a todos esperando | `MAX_IN_FLIGHT` |
| Robots que inventan direcciones | Nada: no dejan archivos en disco, y la memoria tiene tope | |
| Consulta lenta | Se corta a los 5 s y se entrega la última respuesta buena | `DATABASE_TIMEOUT_MS` |

## Pruebas

`npm run lint` (oxlint, reglas en `.oxlintrc.json`) avisa de descuidos en el código: variables sin usar, efectos incompletos, módulos en círculo. Publicar también lo corre.

`npm test` en la raíz corre todo. Dentro de `apps/api`:

| Comando | Qué hace |
|---|---|
| `npm run test:unit` | Reglas puras, y miles de casos al azar contra una segunda forma de calcular lo mismo (~4 s). Un fallo se repite con `SEED=…` |
| `npm run test:integration` | API completa contra Postgres y Redis reales, en bases `athenea_test_N`, cuatro archivos a la vez (~35 s) |
| `npm run build && npm run load` | Avalancha contra la API compilada (~50 s). Admite escenarios: `npm run load -- pedidos` |
| `PROFILE=1 npm run load -- busqueda` | Igual, y muestra las consultas SQL más costosas |

El proyecto armado completo se prueba desde un navegador en `e2e`. Donde no esté ya montado (nunca en el servidor):

```bash
sh e2e/montar.sh                          # lo arma con Docker en localhost:4800, con datos de prueba
cd e2e && npm install && npx playwright install chromium && npm test
```

`flujo` es un día de trabajo: subir el catálogo, corregir un precio, consultar por chat, presentar a alguien y verlo en el panel. `juntos` son dos personas trabajando en el mismo producto, y `equipo`, cuatro a la vez. `paginas` abre cada pantalla en computador y en celular, y falla si algo se sale, una foto está rota o el navegador se queja. Una pantalla nueva se agrega a su lista.

No hay simulacros: la base, Redis, las webs y los almacenes de las pruebas son servidores de verdad, y para que algo falle se le corta el cable (`wire.ts`). Las que más encuentran:

- `disparates`: cada campo de cada ruta con lo peor que puede llegar. Una ruta nueva sin su ejemplo rompe la prueba.
- `caidas`: Postgres y Redis cortados o mudos en plena faena, y cómo vuelven.
- `tormenta`: gente comprando mientras el dueño edita, muda, ordena y sube archivos. Al final las cuentas tienen que cuadrar.
- `escala`: abre todas las pantallas con miles de registros y falla si alguna lee la base entera o le falta un índice. Una ruta nueva entra sola.
- `puente` y `contrato/contrato.ts`: la web y la API usan las mismas direcciones y los mismos datos. El segundo lo revisa `npm run typecheck`.

## Módulos (`apps/api/src/modules`)

| Módulo | Responsabilidad |
|---|---|
| `identity` | Quiénes entran al panel: códigos de acceso, perfil y personalización |
| `live` | Quién más está en el panel, su cursor y el aviso de que algo cambió |
| `catalog` | Categorías, productos, variantes, edición en lote |
| `imports` | Excel/CSV: plantillas, revisar producto por producto, fotos por SKU, aplicar, exportar |
| `training` | Capacitaciones: videos (YouTube o Bunny), guías (PDF o texto), cuánta gente las ve, la encuesta del final y sesiones en línea |
| `tasks` | Pendientes en el calendario del panel; no salen en la página |
| `applicants` | Aspirantes: quienes se registraron en `/unirme`, solos o en el equipo de otra persona, con lo que respondieron |
| `referrals` | Personas que presentan los distribuidores, y cómo va cada una |
| `orders` | Consulta por chat: el mensaje, su código, el registro y cómo van en el tiempo |
| `site` | Barra, hero, contacto, preguntas, legales, centro de gestiones |
| `media` | Lo que el dueño sube, y video firmado de Bunny |
| `assistant` | El asistente del panel: compara el catálogo con lo que hay en Dropi, pide permiso para cada cambio y conversa |
| `backoffice` | Resumen, salud y qué cambió cada persona (`history.ts`, tabla `audit_logs`) |

## Reglas

- Un módulo usa a otro solo por su `index.ts`, sin ciclos (`test/unit/architecture.test.ts` lo exige).
- Toda ruta exige sesión del panel salvo que declare `@Access('public')`.
- Lo que sea del panel va en `/admin/…` o `/auth/…`: por eso queda solo en su dominio. `test/integration/puertas.test.ts` recorre todas las rutas y lo exige.
- Los precios son pesos enteros; `null` es "Consultar". El servidor nunca confía en precios del navegador.
- Lo que un visitante puede inventar (búsquedas, páginas) se guarda en la caché solo con tope: `{ local: true }`.
- Tras escribir en el catálogo, el sitio o las capacitaciones hay que invalidar su espacio de caché. En el catálogo, `write()` ya lo hace, y dice qué páginas.
- En una carga masiva, las filas de un SKU son la lista completa de sus variantes: las que no estén se eliminan. Si el archivo no trae la columna de variantes, se conservan. Una celda de imagen vacía nunca borra una foto.
- La plantilla de la Tienda es `SKU, CATEGORIA, NOMBRE, BODEGA, PRECIO, NOMBRE BODEGA, PROVEEDOR` (e `IMAGEN`, si se quiere; las de cinco columnas también sirven). Se reconoce por tener `BODEGA`, que ahí es la ciudad, y no `VARIANTE` ni `ESTADO`: cada categoría va dentro de Tienda y se crea si no existe. Nada cambia hasta aplicarla; antes se le ponen fotos, se deja un producto por fuera o se separan sus opciones (`import_jobs.edits`).
- En esa plantilla cada fila es lo que ofrece un proveedor. Las que se llaman igual son un solo producto con `Opción 1`, `Opción 2`… de la más barata a la más cara (`imports/store.ts`); si repiten proveedor, bodega y precio son una sola. Lo que ya está manda: cada SKU vuelve a su producto, los que se separaron siguen separados, y la lista de otro proveedor se suma al que ya se llama así.
- Al volver a subirla, cada opción conserva su número y las nuevas van al final (`catalog/options.ts`). Lo que el archivo no menciona se queda: puede ser la lista de un solo proveedor.
- El SKU, el proveedor y la bodega son internos: van en cada opción, no salen de la API pública ni buscando por ellos. El panel sí los busca (`products.internal_text`), y cada consulta guarda de quién era la opción ese día (`order_items.source`).
- Las fotos se reconocen por su nombre: el SKU (`SKU-2` es la segunda), o el nombre completo del producto si no se repite; sirve el SKU de cualquiera de sus opciones (`imports/photos.ts`).
- El bot de Dropi no cambia nada: deja su lista en `POST /bot/lista` y la página guarda las diferencias (`supply_changes`). El catálogo cambia cuando alguien las aprueba, en el panel o contestando por WhatsApp (`POST /bot/respuesta`), y se puede deshacer. Lo que se sale de lo normal solo se aprueba en el panel. Algo "ya no está" solo si el bot lo dice por su código (`retirados`): que falte en la lista no significa nada.
- El panel es otro canal del bot. Lo que se escribe sale firmado a `BOT_URL/panel` y la respuesta entra por `POST /bot/mensaje`, con la forma de un mensaje de WhatsApp (`whatsapp.ts` lo traduce). Cada persona tiene su conversación (`assistant_messages`, 30 días). Los mensajes llevan número: si el bot repite uno, entra una sola vez.
- Las hojas se traen apenas llegan, porque su enlace dura 15 minutos, y solo desde `BOT_URL`. Para comparar una se le preguntan al bot las existencias de ese momento (`/panel-estado`); si no contesta, no se compara. Solo sirve la plantilla de la empresa (las demás no traen el código) y de menos de 12 horas.
- Las herramientas del chat solo leen. Para cambiar algo muestra una tarjeta, y el botón lo presiona una persona.
- Detrás de un proxy o CDN define `TRUSTED_PROXIES`; si no, todos los usuarios comparten un mismo límite.

## Skills de Claude Code

No se guardan en git. Para reinstalarlas desde la raíz:

```bash
npx skills add Leonxlnx/taste-skill -a claude-code -y
npx skills add https://github.com/emilkowalski/skills.git -a claude-code -y
npx impeccable install --providers=claude --scope=project --yes
```
