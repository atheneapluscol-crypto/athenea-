/**
 * Pasa a PDF las guías interactivas (`apps/web/src/guides`), que es lo que se descarga al final de cada una: `npm run guias`.
 * La hoja tiene la forma de un celular; al imprimir caben dos por hoja carta. Un paso por hoja: lo que no cabe sigue en la otra.
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { GUIDES } from '../apps/web/src/guides/index.ts';
import { fill, priceRange } from '../apps/web/src/lib/guide.ts';
import { barra, captura, casillas, chat, cierre, cop, ficha, reparte, semanas, tabla, texto, titulo } from './piezas.mjs';

const aqui = import.meta.dirname, raiz = resolve(aqui, '..'), salida = resolve(process.argv[2] ?? resolve(raiz, 'apps/web/public/guias'));
const { chromium } = createRequire(resolve(raiz, 'e2e/package.json'))('@playwright/test');
const dato = (ruta, tipo) => `data:${tipo};base64,${readFileSync(resolve(raiz, ruta)).toString('base64')}`;
const letra = (nombre, peso, ruta) => `@font-face{font-family:${nombre};font-weight:${peso};src:url(${dato(ruta, 'font/woff2')})}`;
const GEIST = 'node_modules/geist/dist/fonts/geist-sans/Geist-';
const css = letra('Grotesk', '300 700', 'apps/web/src/fonts/space-grotesk-latin.woff2') + letra('Geist', 400, `${GEIST}Regular.woff2`) + letra('Geist', 600, `${GEIST}SemiBold.woff2`) + readFileSync(resolve(aqui, 'estilo.css'), 'utf8');
const logo = dato('apps/web/public/brand/wordmark.svg', 'image/svg+xml');
const imagenes = (html) => html.replace(/FIGURAS\/(\w+)\.svg/g, (_, f) => dato(`apps/web/public/figuras/${f}.svg`, 'image/svg+xml')).replace(/CAPTURAS\/(\w+\.jpg)/g, (_, f) => dato(`apps/web/public/guias/${f}`, 'image/jpeg'));

/** Lo que en la página se mueve, en la hoja es una tabla con unos ejemplos. */
const montos = ({ min, max, step, start }) => [...new Set([min, start / 2, start, start * 2, max])].filter((n) => n >= min && n <= max && n % step === 0).sort((a, b) => a - b);
const CUERPO = {
  choose: ({ options }) => reparte('fichas', options.map(ficha)),
  price: ({ costs, terms, note }) => {
    const cobra = (costo) => priceRange(costo).start, costo = costs.reduce((suma, [, n]) => suma + n, 0);
    return (terms ? tabla(['Plazo', 'Valor base', 'Si cobras', 'Ganas'], terms.map(([plazo, base]) => [plazo, cop(base), cop(cobra(base)), cop(cobra(base) - base)])) : barra(`Si cobras ${cop(cobra(costo))}`, ...costs, ['Ganas', cobra(costo) - costo])) + texto(note, 'nota');
  },
  earn: ({ label, unit, rate, note, ...rango }) => tabla([label, 'Ganas'], montos(rango).map((n) => [unit === 'money' ? cop(n) : n, cop(n * rate)])) + texto(note, 'nota'),
  payday: ({ note }) => semanas(note) + texto('Si vendes el martes 5 de enero, te pagamos el viernes 15.', 'pago'),
  write: ({ blanks, message }) => chat([['yo', fill(message, blanks.map((b) => ({ ...b, optional: false })), {}).map((p) => (p.missing ? `[${p.text}]` : p.text)).join('').replaceAll('\n', '<br>')]]) + texto('Cambia lo que va entre corchetes.', 'nota'),
  practice: ({ rounds }) => reparte('rondas', rounds.map(({ client, replies }) => { const buena = replies.find((r) => r.good); return chat([['ellos', client], ['yo', buena.text]]) + texto(buena.why, 'nota'); })),
  check: ({ items }) => casillas(items),
  page: ({ shot, notes }) => captura(shot, notes, 280),
};
const pagina = ({ title, text, figure, steps, end }) => imagenes(`<!doctype html><html lang="es"><meta charset="utf-8"><title>${title}</title><style>${css}</style><body>
<section class="hoja portada"><img class="logo" src="${logo}" alt="ATHENEA+"><div><h1>${title}</h1><p>${text}</p></div><img class="figura" src="FIGURAS/${figure}.svg" alt=""></section>
${steps.map((s) => `<section class="hoja"><main>${titulo(s.title, s.kind === 'practice' ? 'Así conviene responder.' : s.print ?? s.text)}${CUERPO[s.kind](s)}</main><footer><span>${title}</span><span></span></footer></section>`).join('')}
<section class="hoja cierre"><img class="logo" src="${logo}" alt="ATHENEA+">${cierre(end.title, end.text, end.go, ['Escríbenos', '/#contacto'])}</section></body></html>`);

mkdirSync(salida, { recursive: true });
const navegador = await chromium.launch({ executablePath: process.env.NAVEGADOR || undefined });
let mal = 0;
await Promise.all(Object.entries(GUIDES).map(async ([nombre, guia]) => {
  const p = await navegador.newPage({ viewport: { width: 432, height: 768 } });
  await p.setContent(pagina(guia)); await p.evaluate(() => document.fonts.ready);
  const libres = await p.evaluate(() => {
    const libre = (m) => Math.round(m.clientHeight - [...m.children].reduce((alto, e) => Math.max(alto, e.offsetTop - m.offsetTop + e.offsetHeight), 0));
    const hojas = [...document.querySelectorAll('.hoja main')];
    for (let i = 0; i < hojas.length; i++) {
      const grupo = hojas[i].querySelector('.reparte');
      if (!grupo || libre(hojas[i]) >= 0) continue;
      const otra = hojas[i].parentElement.cloneNode(true), sigue = otra.querySelector('.reparte');
      sigue.replaceChildren(); otra.querySelector('header p')?.remove();
      hojas[i].parentElement.after(otra);
      while (libre(hojas[i]) < 0 && grupo.children.length > 1) sigue.prepend(grupo.lastElementChild);
      hojas.splice(i + 1, 0, otra.querySelector('main'));
    }
    document.querySelectorAll('footer span:last-child').forEach((n, i) => { n.textContent = i + 2; });
    return hojas.map(libre);
  });
  mal += libres.filter((l) => l < 0).length;
  console.log(nombre, `${libres.length + 2} hojas; espacio libre:`, libres.join(' '));
  await p.pdf({ path: resolve(salida, `${nombre}.pdf`), width: '4.5in', height: '8in', printBackground: true, tagged: true, outline: true });
  await p.close();
}));
await navegador.close();
if (mal) { console.error(`${mal} hojas no caben`); process.exit(1); }
