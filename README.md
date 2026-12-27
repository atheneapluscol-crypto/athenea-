# API de ATHENEA+

Monolito modular: NestJS + Fastify, PostgreSQL (Prisma), Redis (caché y tareas con BullMQ).

## Cómo funciona el negocio

- **Distribuidor** = revendedor: quien vende a sus clientes las cuentas y servicios de la página. Se registra y entra sin aprobación.
- Ve el servicio que quiere vender y lo consulta por WhatsApp. **La venta se cierra en WhatsApp**, no en la página.
- El equipo de desarrollo sube los productos de forma masiva; el dueño los revisa uno por uno y edita lo que haga falta.

## Arrancar

```bash
npm install
npm run infra:up                          # Postgres :55432 y Redis :56379
cp apps/api/.env.example apps/api/.env    # define SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD (mínimo 12)
npm run build
cd apps/api
node --env-file=.env ../../node_modules/.bin/prisma migrate deploy
npm run db:seed                           # categorías, preguntas frecuentes y primer administrador
npm run dev                               # API en :4000 y proceso de tareas
```

## Pruebas

| Comando | Qué hace |
|---|---|
| `npm run test:unit` | Reglas puras, sin red ni base (~2 s) |
| `npm run test:integration` | API completa contra Postgres y Redis reales, en `athenea_test` |
| `npm run build && npm run load` | Avalancha contra la API compilada (~50 s). Admite escenarios: `npm run load -- pedidos` |
| `PROFILE=1 npm run load -- busqueda` | Igual, y muestra las consultas SQL más costosas |

## Módulos (`src/modules`)

| Módulo | Responsabilidad |
|---|---|
| `identity` | Registro, sesiones, permisos, usuarios |
| `catalog` | Categorías, productos, variantes, edición en lote |
| `imports` | Excel/CSV: plantilla, vista previa, aplicar, exportar |
| `training` | Capacitaciones, lecciones, progreso |
| `orders` | Pedido y mensaje de WhatsApp |
| `site` | Barra, hero, contacto, preguntas, legales, centro de gestiones, acceso al catálogo |
| `media` | Subidas firmadas a R2 y video firmado de Bunny |
| `backoffice` | Resumen, auditoría, salud |

## Reglas

- Un módulo usa a otro solo por su `index.ts`, sin ciclos (`test/unit/architecture.test.ts` lo exige).
- Toda ruta exige sesión salvo que declare `@Access(...)`. Las de `/admin` exigen administrador.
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
