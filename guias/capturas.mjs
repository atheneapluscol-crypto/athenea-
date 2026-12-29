/**
 * Toma las capturas de la página que van en las guías, como se ven en un celular: `SITIO=https://… npm run guias:capturas`.
 * Junto a cada imagen queda dónde está lo que se señala, para dibujarle el número encima: si la página cambia, basta con volver a tomarlas.
 */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const { SITIO = 'http://localhost:3100', NAVEGADOR } = process.env, carpeta = resolve(import.meta.dirname, 'capturas');
const { chromium } = createRequire(resolve(import.meta.dirname, '../e2e/package.json'))('@playwright/test');
const compra = (p) => p.locator('.rounded-3xl').filter({ hasText: 'Consultar por chat' });
const consultar = (p) => p.getByRole('button', { name: 'Consultar por chat' });
const gestiones = (p) => p.locator('#gestiones ul');

/** `de` y `a`: lo primero y lo último que se ve. `marcas`: lo que se señala, en el orden en que se explica. */
const CAPTURAS = {
  catalogo: {
    ruta: '/catalogo', de: (p) => p.getByRole('searchbox'), a: (p) => p.getByRole('link', { name: /^Tienda/ }).last(),
    marcas: [(p) => p.getByRole('searchbox'), (p) => p.getByRole('link', { name: /^Telecomunicaciones|^Telecomunica/ }).last()],
  },
  cuenta: {
    ruta: '/producto/amazon-prime-video-pantalla-bb1b92', de: compra, a: consultar,
    marcas: [(p) => compra(p).getByText('$ 4.000').first(), (p) => compra(p).getByRole('group').first(), consultar],
  },
  juego: {
    ruta: '/producto/2k27-ps5-197f02', de: compra, a: consultar,
    marcas: [(p) => compra(p).getByRole('group').first(), consultar],
  },
  plan: {
    ruta: '/producto/internet-movistar-900-mb-primer-mes-con-el-50-de-descuento-99741c', de: compra, a: (p) => p.locator('p', { hasText: 'Comisión del distribuidor' }).first(),
    marcas: [(p) => compra(p).getByRole('group').first(), (p) => p.getByRole('link', { name: 'Digitar venta' }), (p) => p.locator('p', { hasText: 'Comisión del distribuidor' }).first()],
  },
  banco: {
    ruta: '/producto/banco-de-bogota-87a09d', de: (p) => p.getByRole('heading', { level: 1 }), a: consultar,
    marcas: [(p) => p.getByRole('link', { name: 'Validar cupo' }), consultar],
  },
  gestiones: {
    ruta: '/', de: gestiones, a: gestiones,
    marcas: [(p) => gestiones(p).getByText('Llenar formulario').first(), (p) => gestiones(p).getByText('Llenar formulario').last(), (p) => gestiones(p).getByText('Pedir por WhatsApp')],
  },
};

mkdirSync(carpeta, { recursive: true });
const navegador = await chromium.launch({ executablePath: NAVEGADOR || undefined });
const celular = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce', locale: 'es-CO' });
const datos = Object.fromEntries(await Promise.all(Object.entries(CAPTURAS).map(async ([nombre, { ruta, de, a, marcas }]) => {
  const p = await celular.newPage();
  await p.goto(SITIO + ruta, { waitUntil: 'networkidle' });
  // Las barras fijas taparían lo que se quiere mostrar
  await p.addStyleTag({ content: '.tab-bar, .ask-bar, header, .sticky { display: none !important; }' });
  await p.waitForTimeout(300);
  const caja = async (busca) => { const l = busca(p); await l.first().waitFor({ timeout: 5000 }); const b = await l.first().evaluate((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e), aire = s.borderTopWidth === '0px' ? parseFloat(s.paddingTop) : 0; const letra = s.borderTopLeftRadius === '0px' ? 6 : 0; return { x: r.x - letra, y: r.y + aire, width: r.width + letra * 2, height: r.height - aire }; }); return { ...b, y: b.y + await p.evaluate(() => scrollY) }; };
  const arriba = await caja(de), abajo = await caja(a);
  const y = Math.max(0, Math.round(arriba.y - 18)), alto = Math.round(abajo.y + abajo.height + 10 - y);
  await p.screenshot({ path: resolve(carpeta, `${nombre}.jpg`), type: 'jpeg', quality: 84, fullPage: true, clip: { x: 0, y, width: 390, height: alto } });
  const señales = [];
  for (const m of marcas) { const b = await caja(m); señales.push([b.x / 390, (b.y - y) / alto, b.width / 390, b.height / alto].map((n) => Math.round(n * 1e4) / 100)); }
  await p.close();
  return [nombre, { alto, marcas: señales }];
})));
await navegador.close();
writeFileSync(resolve(carpeta, 'capturas.json'), `${JSON.stringify(datos, null, 1).replace(/\n\s{4,}/g, ' ').replace(/\s+\]/g, ']')}\n`);
console.log(Object.entries(datos).map(([n, d]) => `${n} ${d.alto}px ${d.marcas.length} señales`).join('\n'));
