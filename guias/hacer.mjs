/** Dibuja las guías en PDF: `npm run guias -- <carpeta>`. La hoja tiene la forma de un celular; al imprimir caben dos por hoja carta. Avisa si algo no cabe. */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { GUIAS } from './guias.mjs';

const aqui = import.meta.dirname, raiz = resolve(aqui, '..'), salida = resolve(process.argv[2] ?? resolve(aqui, 'pdf'));
const { chromium } = createRequire(resolve(raiz, 'e2e/package.json'))('@playwright/test');
const dato = (ruta, tipo) => `data:${tipo};base64,${readFileSync(resolve(raiz, ruta)).toString('base64')}`;
const letra = (nombre, peso, ruta) => `@font-face{font-family:${nombre};font-weight:${peso};src:url(${dato(ruta, 'font/woff2')})}`;
const GEIST = 'node_modules/geist/dist/fonts/geist-sans/Geist-';
const css = letra('Grotesk', '300 700', 'apps/web/src/fonts/space-grotesk-latin.woff2') + letra('Geist', 400, `${GEIST}Regular.woff2`) + letra('Geist', 600, `${GEIST}SemiBold.woff2`) + readFileSync(resolve(aqui, 'estilo.css'), 'utf8');
const logo = dato('apps/web/public/brand/wordmark.svg', 'image/svg+xml');
const imagenes = (html) => html.replace(/FIGURAS\/(\w+)\.svg/g, (_, f) => dato(`apps/web/public/figuras/${f}.svg`, 'image/svg+xml')).replace(/CAPTURAS\/(\w+\.jpg)/g, (_, f) => dato(`guias/capturas/${f}`, 'image/jpeg'));

const pagina = ({ titulo, bajada, figura, hojas }) => imagenes(`<!doctype html><html lang="es"><meta charset="utf-8"><title>${titulo}</title><style>${css}</style><body>
<section class="hoja portada"><img class="logo" src="${logo}" alt="ATHENEA+"><div><h1>${titulo}</h1><p>${bajada}</p></div><img class="figura" src="FIGURAS/${figura}.svg" alt=""></section>
${hojas.map((h, i) => (h.cierre ? `<section class="hoja cierre"><img class="logo" src="${logo}" alt="ATHENEA+">${h.cierre}</section>` : `<section class="hoja"><main>${h}</main><footer><span>${titulo}</span><span>${i + 2}</span></footer></section>`)).join('')}</body></html>`);

mkdirSync(salida, { recursive: true });
const navegador = await chromium.launch({ executablePath: process.env.NAVEGADOR || undefined });
let mal = 0;
await Promise.all(GUIAS.map(async (guia) => {
  const p = await navegador.newPage({ viewport: { width: 432, height: 768 } });
  await p.setContent(pagina(guia)); await p.evaluate(() => document.fonts.ready);
  const libres = await p.$$eval('.hoja main', (hojas) => hojas.map((m) => Math.round(m.clientHeight - [...m.children].reduce((alto, e) => Math.max(alto, e.offsetTop - m.offsetTop + e.offsetHeight), 0))));
  mal += libres.filter((l) => l < 0).length;
  console.log(guia.archivo, `${guia.hojas.length + 1} hojas; espacio libre:`, libres.join(' '));
  await p.pdf({ path: resolve(salida, `${guia.archivo}.pdf`), width: '4.5in', height: '8in', printBackground: true, tagged: true, outline: true });
  await p.close();
}));
await navegador.close();
if (mal) { console.error(`${mal} hojas no caben`); process.exit(1); }
