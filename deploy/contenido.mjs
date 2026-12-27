// Los textos y las imágenes de la página web: portada, contacto, líneas, preguntas, gestiones y legales.
// No están en el panel: se bajan a un archivo, se editan y se suben.
//
//   API=https://… CORREO=… CLAVE=… node deploy/contenido.mjs bajar contenido.json
//   API=https://… CORREO=… CLAVE=… node deploy/contenido.mjs subir contenido.json
//
// Las líneas de contacto van en `channels`, en el orden en que se ofrecen:
//   { "app": "whatsapp", "name": "Soporte principal", "phone": "300 123 4567" }
//   { "app": "telegram", "name": "Soporte principal", "url": "https://t.me/usuario" }   con usuario, el mensaje llega escrito; con invitación a un grupo, no
//   { "app": "discord",  "name": "Soporte principal", "url": "https://discord.gg/codigo" }   invitación que no venza
//
// Subir solo cambia las partes que son distintas a las que ya hay, y dice cuáles. Con PROBAR=1 las dice sin tocar nada.
import { readFileSync, writeFileSync } from 'node:fs';

const { API, CORREO, CLAVE, PROBAR } = process.env, [, , action, file] = process.argv;
if (!API || !file || !['bajar', 'subir'].includes(action)) { console.error('Uso: API=… CORREO=… CLAVE=… node deploy/contenido.mjs bajar|subir <archivo.json>'); process.exit(2); }

async function call(path, init = {}) {
  const res = await fetch(API.replace(/\/$/, '') + path, { ...init, headers: { ...(init.body ? { 'content-type': 'application/json' } : {}), ...init.headers } }), text = await res.text();
  if (!res.ok) throw new Error(`${path} respondió ${res.status}: ${text.slice(0, 600)}`);
  return { res, data: text ? JSON.parse(text) : null };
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
const cookie = login.res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
for (const key of changed) { await call(`/admin/site/${key}`, { method: 'PUT', headers: { cookie }, body: JSON.stringify(next[key]) }); console.log(`Actualizado: ${key}`); }
await call('/auth/logout', { method: 'POST', headers: { cookie } }).catch(() => undefined);
