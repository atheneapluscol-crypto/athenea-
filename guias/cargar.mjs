/**
 * Sube las guías y arma las capacitaciones por el panel, igual que lo haría una persona.
 *   PANEL=https://… CODIGO=… VIDEOS=<json con número e id de Bunny> node guias/cargar.mjs <carpeta de los PDF> [publicar] [rehacer]
 * Lo que ya existe no se toca, para no borrar lo que se haya cambiado en el panel: `rehacer` lo vuelve a poner como dice `capacitaciones.mjs`.
 * Sin `publicar`, las nuevas quedan ocultas.
 * Con `transcripciones` no hace nada de eso ni necesita carpeta: solo pone lo que se dice en cada video ya cargado, de `transcripciones/<video>.txt`.
 * Lo busca por su id en VIDEOS: si en el panel hay otro video, aunque se llame igual, no lo toca.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CAPACITACIONES } from './capacitaciones.mjs';

const opciones = process.argv.slice(2), [carpeta] = opciones, { PANEL, CODIGO, VIDEOS } = process.env;
const [publicar, rehacer, solo] = ['publicar', 'rehacer', 'transcripciones'].map((o) => opciones.includes(o));
const videos = JSON.parse(readFileSync(VIDEOS, 'utf8'));
const dicho = (video) => { const archivo = new URL(`transcripciones/${video}.txt`, import.meta.url); return existsSync(archivo) ? readFileSync(archivo, 'utf8') : undefined; };
let cookie = '';
async function pedir(method, ruta, body) {
  const json = body && !(body instanceof FormData);
  const r = await fetch(`${PANEL}/api${ruta}`, { method, headers: { cookie, origin: PANEL, ...(json ? { 'content-type': 'application/json' } : {}) }, body: json ? JSON.stringify(body) : body });
  if (!r.ok) throw new Error(`${method} ${ruta}: ${r.status} ${await r.text()}`);
  cookie ||= r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  return r.status === 204 ? null : r.json();
}
const subir = async (guia) => {
  const form = new FormData();
  form.set('file', new Blob([readFileSync(resolve(carpeta, `${guia}.pdf`))], { type: 'application/pdf' }), `${guia}.pdf`);
  return (await pedir('POST', '/admin/media/uploads', form)).url;
};

await pedir('POST', '/auth/login', { code: CODIGO });
try {
  const hay = await pedir('GET', '/admin/training/courses');
  if (solo) for (const [video, id] of Object.entries(videos).sort()) {
    // Se lee otra vez en cada una: si alguien está editando en el panel, se conserva lo suyo
    const pieza = (await pedir('GET', '/admin/training/courses')).flatMap((c) => c.lessons).find((l) => l.videoId === id), transcript = dicho(video);
    if (!pieza || !transcript) { console.log(`Video ${video}:`, pieza ? 'sin transcripción' : 'no está en el panel'); continue; }
    const { title, summary, body, videoId, documentUrl, durationSeconds, resources } = pieza;
    await pedir('PUT', `/admin/training/lessons/${pieza.id}`, { title, summary, body, videoId, documentUrl, durationSeconds, resources, transcript });
    console.log(title, `${transcript.trim().split('\n').length} frases`);
  }
  else for (const { piezas, ...datos } of CAPACITACIONES) {
    let curso = hay.find((c) => c.slug === datos.slug);
    const nuevo = !curso;
    // Se publica al final, ya completa
    curso ??= { ...(await pedir('POST', '/admin/training/courses', { ...datos, published: false })), lessons: [] };
    const orden = [];
    for (const { video, guia, texto, ...pieza } of piezas) {
      const antes = curso.lessons.find((l) => l.title === pieza.title);
      if (antes && !rehacer) { orden.push(antes.id); continue; }
      if (video && !videos[video]) throw new Error(`Falta el video ${video}`);
      const cuerpo = { ...pieza, body: texto, videoId: video ? videos[video] : null, transcript: video ? dicho(video) : null, documentUrl: guia ? await subir(guia) : null };
      orden.push((antes ? await pedir('PUT', `/admin/training/lessons/${antes.id}`, cuerpo) : await pedir('POST', `/admin/training/courses/${curso.id}/lessons`, cuerpo)).id);
    }
    const otras = curso.lessons.map((l) => l.id).filter((id) => !orden.includes(id));
    if (nuevo || rehacer) await pedir('PUT', `/admin/training/courses/${curso.id}/lessons/order`, { ids: [...orden, ...otras] });
    if (rehacer || (nuevo && publicar)) await pedir('PUT', `/admin/training/courses/${curso.id}`, { ...datos, published: publicar || curso.published });
    console.log(datos.title, nuevo ? 'creada' : rehacer ? 'rehecha' : 'ya estaba', `${orden.length} piezas`);
  }
} finally { await pedir('POST', '/auth/logout').catch(() => undefined); }
