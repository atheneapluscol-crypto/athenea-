/** La versión que está atendiendo. Una pestaña abierta la compara con la suya; al publicar, GitHub mira que `x-commit` sea el que envió. */
export const GET = () => new Response(process.env.VERSION, { headers: { 'content-type': 'text/plain', 'cache-control': 'no-store', 'x-commit': process.env.COMMIT ?? '' } });
export const dynamic = 'force-dynamic';
