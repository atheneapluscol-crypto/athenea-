// Dentro de la web nueva, antes de que le llegue gente: deja hechas las páginas que le pasan, una dirección por línea.
// Lo que no alcance en tres minutos se hace cuando alguien lo pida. La llama `deploy/publicar.sh`.
import { text } from 'node:stream/consumers';

const paths = (await text(process.stdin)).split('\n').filter((path) => /^\/[\w/.-]*$/.test(path));
const until = Date.now() + 180_000, get = (path) => fetch(`http://127.0.0.1:3100${path}`, { signal: AbortSignal.timeout(20_000) }).then(async (res) => { await res.arrayBuffer(); return res.ok; }).catch(() => false);
while (!await get('/version') && Date.now() < until) await new Promise((r) => setTimeout(r, 500));
let next = 0, done = 0;
await Promise.all(Array.from({ length: 4 }, async () => { while (next < paths.length && Date.now() < until) if (await get(paths[next++])) done++; }));
console.log(`${done} de ${paths.length} páginas hechas`);
