import type { SupplyKind, SupplyOverview } from '@athenea/contracts';

const count = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');
const SAY: Record<SupplyKind, [one: string, many: string]> = {
  gone: ['ya no está en Dropi', 'ya no están en Dropi'], sold_out: ['se agotó', 'se agotaron'], price: ['cambió de precio', 'cambiaron de precio'], moved: ['cambió de proveedor o de bodega', 'cambiaron de proveedor o de bodega'],
  renamed: ['cambió de nombre', 'cambiaron de nombre'], back: ['volvió', 'volvieron'], new: ['nuevo que no tenemos', 'nuevos que no tenemos'],
};
export const say = (kind: SupplyKind, n: number) => `${count(n)} ${SAY[kind][n === 1 ? 0 : 1]}`;

const HEADING = '*El catálogo y Dropi*', HOUR = 3_600_000;
/** El aviso de abajo, que vuelve por el bot: en el panel se muestra con sus puertas. */
export const isNotice = (text: string) => text.startsWith(HEADING);

/** El mensaje que el bot manda por WhatsApp: qué encontró y el permiso que necesita. Los asteriscos son las negritas de allá. */
export function notice({ report, pending, groups, empty }: SupplyOverview): string | null {
  const odd = groups.reduce((n, g) => n + g.odd, 0), plain = pending - odd;
  if (!pending) return null;
  const old = report!.seenAt ? Math.round((Date.now() - Date.parse(report!.seenAt)) / HOUR) : 0;
  return [
    `${HEADING}\nComparé ${count(report!.rows)} productos y encontré:`,
    groups.map((g) => `• ${say(g.kind, g.count)}`).join('\n'),
    ...(empty.length ? [`${empty.length === 1 ? 'Se quedaría sin productos' : 'Se quedarían sin productos'}: ${empty.slice(0, 5).map((s) => `${s.name} (${count(s.count)})`).join(', ')}${empty.length > 5 ? ` y ${empty.length - 5} más` : ''}.`] : []),
    ...(odd ? [`${count(odd)} ${odd === 1 ? 'se sale' : 'se salen'} de lo normal. ${odd === 1 ? 'Ese' : 'Esos'} solo se ${odd === 1 ? 'aprueba' : 'aprueban'} en el panel.`] : []),
    ...(old > 26 ? [`Ojo: hay datos de Dropi de hace ${old} horas.`] : []),
    plain ? `¿${plain === pending ? 'Los pongo' : `Pongo los otros ${count(plain)}`} al día en la página? Responde *sí* o *no*.` : 'No cambio nada hasta que los mires en el panel.',
  ].join('\n\n');
}
