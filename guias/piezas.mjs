/** Las piezas con las que se arma una hoja. */
const cop = (n) => `$${n.toLocaleString('es-CO')}`;
const frase = (s) => s[0].toUpperCase() + s.slice(1);

export const texto = (t, tipo = '') => `<p class="${tipo}">${t}</p>`;
export const titulo = (t, bajada, figura, nivel = 2) => `<header class="t${nivel}">${figura ? `<img src="FIGURAS/${figura}.svg" alt="">` : ''}<h${nivel}>${t}</h${nivel}>${bajada ? `<p>${bajada}</p>` : ''}</header>`;
export const pasos = (items, tipo = '') => `<ol class="pasos ${tipo}">${items.map(([t, d]) => `<li><div><b>${t}</b><p>${d}</p></div></li>`).join('')}</ol>`;
export const lista = (items) => `<ul class="lista">${items.map((i) => (Array.isArray(i) ? `<li><b>${i[0]}:</b> ${i[1]}</li>` : `<li>${i}</li>`)).join('')}</ul>`;
export const casillas = (t, items) => `<section class="casillas">${t ? `<h3>${t}</h3>` : ''}<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul></section>`;
export const dos = (...lados) => `<div class="dos">${lados.map(([t, d]) => `<section><h3>${t}</h3><p>${d}</p></section>`).join('')}</div>`;
export const tabla = (cabeza, filas) => `<table>${cabeza ? `<thead><tr>${cabeza.map((c) => `<th>${c}</th>`).join('')}</tr></thead>` : ''}<tbody>${filas.map(([a, ...r]) => `<tr><th scope="row">${a}</th>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
export const aviso = (t, d, grande) => `<aside class="aviso ${grande ? 'grande' : ''}"><h3>${t}</h3><p>${d}</p></aside>`;
/** Una conversación: a la derecha, lo que escribe el distribuidor. */
export const chat = (mensajes) => `<div class="chat">${mensajes.map(([quien, t]) => `<p class="${quien}">${t}</p>`).join('')}</div>`;
/** Un precio partido en sus partes, a escala. La última es la ganancia. */
export const barra = (t, ...partes) => `<figure class="barra"><figcaption>${t}</figcaption><div>${partes.map(([n, v]) => `<span style="flex:${v}"><b>${cop(v)}</b>${frase(n)}</span>`).join('')}</div></figure>`;
export const semana = (t) => `<figure class="semana"><figcaption>${t}</figcaption><div>${'LMMJVSD'.split('').map((d) => `<i>${d}</i>`).join('')}<em>Viernes: te pagamos</em></div></figure>`;
