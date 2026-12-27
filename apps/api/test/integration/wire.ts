import { connect, createServer, type AddressInfo, type Socket } from 'node:net';

/** Un cable de verdad entre la API y un servicio: se puede cortar, o dejar mudo como cuando el otro lado se traba. */
export async function wire(target: string) {
  const { hostname, port } = new URL(target), pairs = new Set<Socket>();
  let state: 'bien' | 'cortado' | 'mudo' = 'bien', sent = 0;
  const server = createServer((near) => {
    if (state === 'cortado') { near.destroy(); return; }
    const far = connect(Number(port), hostname);
    for (const [from, to] of [[near, far], [far, near]] as const) {
      pairs.add(from);
      from.on('data', (d) => { if (from === near) sent++; if (state !== 'mudo') to.write(d); }).on('error', () => undefined).on('close', () => { pairs.delete(from); to.destroy(); });
    }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const drop = () => { for (const s of pairs) s.destroy(); };
  return {
    url: Object.assign(new URL(target), { hostname: '127.0.0.1', port: String((server.address() as AddressInfo).port) }).href,
    /** Cuántos envíos se han hecho hacia el servicio. */
    get sent() { return sent; },
    cut() { state = 'cortado'; drop(); },
    mute() { state = 'mudo'; },
    /** Lo que quedó mudo no revive: la conexión se abre de nuevo, como tras un reinicio. */
    fix() { if (state === 'mudo') drop(); state = 'bien'; },
    close() { drop(); server.close(); },
  };
}
