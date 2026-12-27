import { calendarFile } from '@/lib/live';
import { getLive } from '@/lib/public-api';

/** La sesión como archivo de calendario. En iPhone abre directo la pantalla de agregar. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = (await getLive()).find((s) => s.id === id);
  if (!session) return new Response('Esta sesión ya no está programada.', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  return new Response(calendarFile(session, Date.now()), { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'inline; filename="sesion-athenea.ics"' } });
}
