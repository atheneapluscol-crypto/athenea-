# ATHENEA+

| Carpeta | Qué es |
|---|---|
| `apps/api` | Monolito modular: NestJS + Fastify, PostgreSQL (Prisma), Redis (caché y tareas con BullMQ) |
| `apps/web` | Next.js: página pública (`/`) y panel del dueño (`/panel`) |
| `packages/contracts` | Esquemas zod que comparten la API y la web |

El producto está descrito en `PRODUCT.md` y el sistema visual en `DESIGN.md`.

## Cómo funciona el negocio

- **Distribuidor** = revendedor: quien vende a sus clientes las cuentas y servicios de la página. No tiene cuenta ni inicia sesión, tampoco para las capacitaciones.
- Ve el servicio que quiere vender y lo consulta por WhatsApp. **La venta se cierra en WhatsApp**, no en la página.
- El equipo de desarrollo sube los productos de forma masiva; el dueño los revisa uno por uno y edita lo que haga falta.

## Arrancar

```bash
npm install
npm run infra:up                          # Postgres :55432 y Redis :56379
cp apps/api/.env.example apps/api/.env    # define SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD (mínimo 12)
npx turbo run build --filter=@athenea/api
cd apps/api
node --env-file=.env ../../node_modules/.bin/prisma migrate deploy
npm run db:seed                           # categorías, preguntas frecuentes y primer administrador
cd ../..
npm run dev                               # sitio en :3100, panel en :3100/panel, API en :4000 y proceso de tareas
```

La web reenvía `/api/*` a `API_URL` (por defecto `http://localhost:4000`). Ese valor queda fijo **al compilar**: en producción defínelo antes de `npm run build`.

## Página pública

- Portada, fichas, capacitaciones y textos legales se sirven ya hechos. Por eso **la API debe estar encendida al compilar la web**; si luego se cae, se sigue mostrando la última versión buena.
- Cuando el dueño guarda algo, la API avisa a la web (`WEB_URL` y `WEB_SERVER_KEY` en `apps/api/.env`, la misma clave en `apps/web/.env.local`) y el cambio sale en la siguiente visita. Sin eso puede tardar alrededor de un minuto.
- Al publicar una versión, primero la API (con `prisma migrate deploy`) y luego la web, siempre con `npm run build`: así ninguna arranca con respuestas guardadas por la versión anterior.
- Si a un visitante se le cae la página (un archivo que no llegó, un corte de internet), se recarga sola una vez. El fallo queda en el registro de la web como `Fallo en el navegador`, con la ruta y la causa, sin datos de la persona.
- Una pestaña abierta se entera de que hay otra versión (`/version`) y se actualiza al volver a ella o en el siguiente enlace. En el panel, solo en el siguiente enlace y avisando si hay cambios sin guardar.
- Para publicar sin cortes, compila aparte, deja en la versión nueva los archivos de `.next/static` de la anterior y cambia al final. Así siguen funcionando las pestañas que ya estaban abiertas.
- Las guías en PDF se leen dentro de la página. Para eso el almacenamiento (R2) debe permitir `GET` y `PUT` desde la dirección del sitio en su configuración de CORS. Un PDF de otro sitio que no lo permita se ofrece para abrir aparte.
- Con varias copias de la web, el aviso llega solo a una: las demás se ponen al día solas.
- Las direcciones `/categoria/…`, `/producto/…`, `/terminos` y `/politica-privacidad` son las de la página anterior.
- Las demás variables están en `apps/web/.env.example`.

## Pruebas

`npm test` en la raíz corre todo. Dentro de `apps/api`:

| Comando | Qué hace |
|---|---|
| `npm run test:unit` | Reglas puras, sin red ni base (~2 s) |
| `npm run test:integration` | API completa contra Postgres y Redis reales, en `athenea_test` |
| `npm run build && npm run load` | Avalancha contra la API compilada (~50 s). Admite escenarios: `npm run load -- pedidos` |
| `PROFILE=1 npm run load -- busqueda` | Igual, y muestra las consultas SQL más costosas |

## Módulos (`apps/api/src/modules`)

| Módulo | Responsabilidad |
|---|---|
| `identity` | Sesiones y cuentas del panel |
| `catalog` | Categorías, productos, variantes, edición en lote |
| `imports` | Excel/CSV: plantilla, vista previa, aplicar, exportar |
| `training` | Capacitaciones: videos (YouTube o Bunny) y guías (PDF o texto) |
| `orders` | Pedido y mensaje de WhatsApp |
| `site` | Barra, hero, contacto, preguntas, legales, centro de gestiones |
| `media` | Subidas firmadas a R2 y video firmado de Bunny |
| `backoffice` | Resumen, auditoría, salud |

## Reglas

- Un módulo usa a otro solo por su `index.ts`, sin ciclos (`test/unit/architecture.test.ts` lo exige).
- Toda ruta exige sesión del panel salvo que declare `@Access('public')`.
- Los precios son pesos enteros; `null` es "Consultar". El servidor nunca confía en precios del navegador.
- Tras escribir en el catálogo, el sitio o las capacitaciones hay que invalidar su espacio de caché.
- En una carga masiva, las filas de un SKU son la lista completa de sus variantes: las que no estén se eliminan.
- Detrás de un proxy o CDN define `TRUSTED_PROXIES`; si no, todos los usuarios comparten un mismo límite.

## Skills de Claude Code

No se guardan en git. Para reinstalarlas desde la raíz:

```bash
npx skills add Leonxlnx/taste-skill -a claude-code -y
npx skills add https://github.com/emilkowalski/skills.git -a claude-code -y
npx impeccable install --providers=claude --scope=project --yes
```
