// Los textos y las imágenes de la página web: portada, contacto, líneas, preguntas, gestiones y legales.
// No están en el panel: se bajan a un archivo, se editan y se suben.
//
//   API=https://… CORREO=… CLAVE=… node deploy/contenido.mjs bajar contenido.json
//   API=https://… CORREO=… CLAVE=… node deploy/contenido.mjs subir contenido.json
//
// En producción se corre en el mismo servidor, con API=http://127.0.0.1:4000 y PANEL=panel.atheneaplus.com:
// las rutas del panel solo existen con ese nombre, y desde afuera Cloudflare pide además el código del correo.
//
// Las líneas de contacto van en `channels`, en el orden en que se ofrecen:
//   { "app": "whatsapp", "name": "Soporte principal", "phone": "300 123 4567" }
//   { "app": "telegram", "name": "Soporte principal", "url": "https://t.me/usuario" }   con usuario, el mensaje llega escrito; con invitación a un grupo, no
//   { "app": "discord",  "name": "Soporte principal", "url": "https://discord.gg/codigo" }   invitación que no venza
// Una que aún no existe va con "url": null y sale como "Muy pronto".
//
// El texto de `legal.privacy` está en politica-privacidad.txt, con entre corchetes lo que falta de la empresa. Al cambiarlo se cambia también
// `legal.version`: es la que queda anotada con cada persona que se registra.
//
// Subir solo cambia las partes que son distintas a las que ya hay, y dice cuáles. Con PROBAR=1 las dice sin tocar nada.
import { readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';

const { API, PANEL, CORREO, CLAVE, PROBAR } = process.env, [, , action, file] = process.argv;
if (!API || !file || !['bajar', 'subir'].includes(action)) { console.error('Uso: API=… CORREO=… CLAVE=… node deploy/contenido.mjs bajar|subir <archivo.json>'); process.exit(2); }

// Con `fetch` no se puede escribir el nombre del dominio (Host)
async function call(path, { method = 'GET', body, cookie } = {}) {
  const res = await new Promise((done, fail) => (API.startsWith('https') ? https : http).request(API.replace(/\/$/, '') + path, {
    method, headers: { ...(body ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } : {}), ...(cookie ? { cookie } : {}), ...(PANEL ? { host: PANEL } : {}) },
  }, done).on('error', fail).end(body));
  const text = (await res.setEncoding('utf8').toArray()).join('');
  if (res.statusCode >= 300) throw new Error(`${path} respondió ${res.statusCode}: ${text.slice(0, 600)}`);
  return { cookies: res.headers['set-cookie'] ?? [], data: text ? JSON.parse(text) : null };
}
// Mismo contenido aunque las llaves vengan en otro orden
const flat = (v) => (Array.isArray(v) ? v.map(flat) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, flat(v[k])])) : v);
const same = (a, b) => JSON.stringify(flat(a)) === JSON.stringify(flat(b));

const { data: now } = await call('/site');
if (action === 'bajar') { writeFileSync(file, `${JSON.stringify(now, null, 2)}\n`); console.log(`Guardado en ${file}: ${Object.keys(now).join(', ')}`); process.exit(); }

const next = JSON.parse(readFileSync(file, 'utf8')), changed = Object.keys(next).filter((k) => !same(next[k], now[k])), unknown = changed.filter((k) => !(k in now));
if (unknown.length) throw new Error(`Estas partes no existen: ${unknown.join(', ')}`);
if (!changed.length || PROBAR) { console.log(changed.length ? `Cambiaría: ${changed.join(', ')}` : 'Nada que cambiar'); process.exit(); }
if (!CORREO || !CLAVE) throw new Error('Faltan CORREO y CLAVE de alguien con acceso al panel');
const login = await call('/auth/login', { method: 'POST', body: JSON.stringify({ email: CORREO, password: CLAVE }) });
const cookie = login.cookies.map((c) => c.split(';')[0]).join('; ');
for (const key of changed) { await call(`/admin/site/${key}`, { method: 'PUT', cookie, body: JSON.stringify(next[key]) }); console.log(`Actualizado: ${key}`); }
await call('/auth/logout', { method: 'POST', cookie }).catch(() => undefined);
