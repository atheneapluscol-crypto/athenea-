import { expect, type Page } from '@playwright/test';

export const SITIO = process.env.SITIO ?? 'http://localhost:4800', PANEL = process.env.PANEL ?? 'http://administrar.localhost:4800';
export const CODIGO = process.env.CODIGO ?? 'PRBA-2345-WXYZ';

/** Entrar tiene un tope por minuto: cada proceso de las pruebas entra una vez y sigue con esa sesión. `aparte`: una propia, para poder cerrarla. */
let abierta: Awaited<ReturnType<ReturnType<Page['context']>['cookies']>> | undefined;
export async function entrar(page: Page, { aparte = false } = {}) {
  if (abierta && !aparte) {
    await page.context().addCookies(abierta);
    await page.goto(`${PANEL}/panel`);
    return expect(page.getByRole('heading', { level: 1, name: 'Resumen' })).toBeVisible();
  }
  await page.goto(`${PANEL}/panel/entrar`);
  await page.getByLabel('Código de acceso').fill(CODIGO);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Resumen' })).toBeVisible();
  if (!aparte) abierta = await page.context().cookies(PANEL);
}

/** Como quien ya se registró en Únete: sin eso, las capacitaciones opcionales no se le abren cuando hay una inicial. */
export const distribuidor = (page: Page) => page.addInitScript(() => localStorage.setItem('athenea-registro', '1'));

/** La categoría con más productos propios: una lista que se ve igual en celular y en computador. */
export async function lista(page: Page): Promise<string> {
  interface Node { slug: string; productCount: number; children: Node[] }
  const leaves = (nodes: Node[]): Node[] => nodes.flatMap((c) => c.children.some((s) => s.productCount > 0) ? leaves(c.children) : c);
  const tree: Node[] = await (await page.request.get(`${SITIO}/api/catalog/categories`)).json();
  return `/categoria/${leaves(tree).filter((c) => c.slug !== 'centro-de-gestiones').sort((a, b) => b.productCount - a.productCount)[0]!.slug}`;
}

/** Todo lo que el navegador se queja mientras se usa la página. */
export function quejas(page: Page) {
  const found: string[] = [];
  page.on('pageerror', (e) => found.push(`error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') found.push(`consola: ${m.text()} ${m.location().url}`); });
  page.on('response', (r) => { if (r.status() >= 500) found.push(`${r.status()} ${r.url()}`); });
  return found;
}

/** Lo que está fuera del proyecto, de mentira: ni YouTube, ni Bunny, ni las guías existen aquí. El video dura 10 segundos y se ve completo en uno. */
export async function afuera(page: Page) {
  const at = page.context(), headers = { 'access-control-allow-origin': '*' }, store = 'https://archivos.athenea.test';
  const photo = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await at.route('https://i.ytimg.com/**', (route) => route.fulfill({ contentType: 'image/png', body: photo }));
  await at.route('https://www.youtube.com/oembed?**', (route) => route.fulfill({ headers, json: { title: 'Título que trae YouTube' } }));
  await at.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ contentType: 'text/html', body: `<script>
    let at = 0; const tell = (info) => parent.postMessage(JSON.stringify({ event: 'infoDelivery', info: { duration: 10, ...info } }), '*');
    addEventListener('message', () => { if (at) return; at = 1; const t = setInterval(() => { tell({ currentTime: at, playerState: at < 10 ? 1 : 0 }); if (++at > 10) clearInterval(t); }, 100); });
  </script>` }));
  // El reproductor de verdad no deja de bajar el video, y la pantalla nunca terminaría de cargar
  await at.route('https://iframe.mediadelivery.net/**', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Video</title>' }));
  await at.route('**/api/admin/media/uploads', (route) => route.fulfill({ json: { url: `${store}/guia.pdf` } }));
  await at.route(`${store}/**`, (route) => route.fulfill({ headers, contentType: 'application/pdf', body: pdf() }));
}

/** Un PDF de verdad, de dos hojas, con su índice bien hecho. */
export function pdf() {
  const text = (t: string) => `BT /F1 40 Tf 60 700 Td (${t}) Tj ET`, stream = (t: string) => `<< /Length ${text(t).length} >>\nstream\n${text(t)}\nendstream`;
  const page = (content: number) => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 7 0 R >> >> /Contents ${content} 0 R >>`;
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>', page(5), page(6), stream('Hoja uno'), stream('Hoja dos'), '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n';
  const at = objects.map((o, i) => { const start = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return start; }), index = out.length;
  return Buffer.from(`${out}xref\n0 8\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n${index}\n%%EOF\n`);
}
