/** Las piezas con las que se arma una hoja. */
import { readFileSync } from 'node:fs';

const CAPTURAS = JSON.parse(readFileSync(new URL('../apps/web/src/guides/shots.json', import.meta.url), 'utf8'));
export const cop = (n) => `$${n.toLocaleString('es-CO')}`;
const frase = (s) => s[0].toUpperCase() + s.slice(1);

export const texto = (t, tipo = '') => `<p class="${tipo}">${t}</p>`;
export const titulo = (t, bajada) => `<header><h2>${t}</h2>${bajada ? `<p>${bajada}</p>` : ''}</header>`;
/** Lo de adentro pasa a la hoja siguiente cuando no cabe. */
export const reparte = (tipo, items) => `<div class="reparte ${tipo}">${items.map((i) => `<section>${i}</section>`).join('')}</div>`;
export const casillas = (items) => `<section class="casillas"><ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul></section>`;
/** Cosas que se comparan: cada una con su nombre, qué es y, si hace falta, qué decirle al cliente. */
export const ficha = ({ name, text, facts = [], message }) => `<h3>${name}</h3>${text ? `<p>${text}</p>` : ''}${facts.map(([n, v]) => `<p class="dato"><span>${n}</span> ${v}</p>`).join('')}${message ? `<p class="dile">${message}</p>` : ''}`;
export const tabla = (cabeza, filas) => `<table><thead><tr>${cabeza.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${filas.map(([a, ...r]) => `<tr><th scope="row">${a}</th>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
/** Una conversación: a la derecha, lo que escribe el distribuidor. */
export const chat = (mensajes) => `<div class="chat">${mensajes.map(([quien, t]) => `<p class="${quien}">${t}</p>`).join('')}</div>`;
/** Un precio partido en sus partes, a escala. La última es la ganancia. */
export const barra = (t, ...partes) => `<figure class="barra"><figcaption>${t}</figcaption><div>${partes.map(([n, v]) => `<span style="flex:${v}"><b>${cop(v)}</b>${frase(n)}</span>`).join('')}</div></figure>`;
/** Dos semanas: en la primera se vende y el viernes de la otra se paga. */
export const semanas = (t) => `<figure class="semanas"><figcaption>${t}</figcaption>${[['Vendes', ''], ['Te pagamos', 'V']].map(([n, paga]) => `<div><span>${n}</span>${'LMMJVSD'.split('').map((d) => `<i class="${!paga || d === paga ? 'si' : ''} ${paga && d === paga ? 'cobro' : ''}">${d}</i>`).join('')}</div>`).join('')}</figure>`;
/** Un botón que de verdad se pulsa. `ruta`: una dirección de la página. */
export const boton = (t, ruta, tipo = '') => `<a class="boton ${tipo}" href="https://atheneaplus.com${ruta}">${t}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>`;
/** Una captura de la página (`capturas.mjs`) con números encima y, debajo, qué es cada uno. */
export const captura = (nombre, explica, ancho = 300) => {
  const { alto, marcas } = CAPTURAS[nombre];
  return `<figure class="captura"><div class="marco" style="width:${ancho}px;height:${Math.round((ancho * alto) / 390)}px"><img src="CAPTURAS/${nombre}.jpg" alt="">${marcas.map(([x, y, w, h], i) => `<i class="${w < 40 && h < 8 ? 'lado' : ''}" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%"><b>${i + 1}</b></i>`).join('')}</div><ol>${explica.map(([t, d]) => `<li><p><b>${t}</b> ${d}</p></li>`).join('')}</ol></figure>`;
};
/** La última hoja: qué hacer ahora. */
export const cierre = (t, d, ...botones) => `<div><h2>${t}</h2><p>${d}</p></div><nav>${botones.map(([n, ruta], i) => boton(n, ruta, i ? 'claro' : 'cian')).join('')}</nav><dl><dt>Lunes a viernes</dt><dd>8:00 a. m. a 10:00 p. m.</dd><dt>Fines de semana y festivos</dt><dd>9:00 a. m. a 10:00 p. m.</dd></dl>`;
