/** La versión que está atendiendo. Una pestaña abierta la compara con la suya. */
export const GET = () => new Response(process.env.VERSION, { headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } });
export const dynamic = 'force-dynamic';
