import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { imageWidths, ownImage } from '@athenea/contracts';
import { download, isPrivate } from '../../src/modules/images/download.js';
import { createStorage } from '../../src/platform/storage.js';
import { prepareImage } from '../../src/modules/images/variants.js';
import { loadConfig } from '../../src/platform/config.js';

const photo = (width = 1254, height = 800) => sharp({ create: { width, height, channels: 3, background: '#0a1f3c' } });

describe('tamaños de una imagen', () => {
  it('nunca la agranda y siempre guarda el más grande', () => {
    expect(imageWidths(1254)).toEqual([160, 320, 480, 640, 960, 1254]);
    expect(imageWidths(100)).toEqual([100]);
    expect(imageWidths(320)).toEqual([160, 320]);
    expect(imageWidths(6000).at(-1)).toBe(1920);
  });
  it('la dirección dice medidas y color, y la web la entiende', async () => {
    const { files, main } = await prepareImage(await photo().jpeg().toBuffer());
    const own = ownImage(`https://cdn.co/${main}`)!;
    expect(own).toMatchObject({ width: 1254, height: 800, widths: [160, 320, 480, 640, 960, 1254] });
    expect(own.color).toMatch(/^#0[0-9a-f]{5}$/);
    // Cada tamaño que la web puede pedir existe, en los dos formatos
    for (const w of own.widths) for (const kind of ['webp', 'avif'] as const) expect(files.map((f) => f.key)).toContain(own.at(w, kind).replace('https://cdn.co/', ''));
    const [avif, webp] = ['avif', 'webp'].map((kind) => files.find((f) => f.key.endsWith(`/960.${kind}`))!.body);
    expect((await sharp(avif).metadata()).compression).toBe('av1');
    expect(avif!.subarray(4, 12).toString()).toBe('ftypavif');
    expect(webp!.subarray(8, 12).toString()).toBe('WEBP');
    const small = await sharp(files.find((f) => f.key.endsWith('/320.webp'))!.body).metadata();
    expect(files.map((f) => f.key)).toContain(own.share.replace('https://cdn.co/', ''));
    // Va escrita dentro de cada página, 24 por lista: no puede pesar
    expect(files.find((f) => own.mini.endsWith(f.key))!.body.length).toBeLessThan(400);
    expect((await sharp(files.find((f) => f.key.endsWith('compartir.jpg'))!.body).metadata()).width).toBe(1200);
    expect([small.format, small.width]).toEqual(['webp', 320]);
  });
  it('la misma foto da siempre la misma dirección', async () => {
    const body = await photo().png().toBuffer();
    expect((await prepareImage(body)).key).toBe((await prepareImage(body)).key);
  });
  it('endereza la que viene girada del celular', async () => {
    const { key } = await prepareImage(await photo(800, 400).withMetadata({ orientation: 6 }).jpeg().toBuffer());
    expect(key).toContain('-400x800-');
  });
  it('de un SVG solo quedan fotos: lo que traiga escrito no se guarda', async () => {
    const { files } = await prepareImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><script>alert(1)</script><rect width="200" height="100" fill="red"/></svg>'));
    expect(files.length).toBeGreaterThan(3);
    for (const { key, body } of files) { expect(key).toMatch(/\.(avif|webp|jpg)$/); expect(String(body)).not.toContain('script'); }
  });
  it('rechaza lo que no es una imagen y lo que está incompleto', async () => {
    await expect(prepareImage(Buffer.from('<html>no soy una foto</html>'))).rejects.toThrow();
    const whole = await photo(2000, 2000).png({ compressionLevel: 0 }).toBuffer();
    await expect(prepareImage(whole.subarray(0, whole.length / 2))).rejects.toThrow();
  });
  it('un enlace de otro sitio no se confunde con uno propio', () => expect(ownImage('https://otro.co/img/foto.webp')).toBeNull());
});

describe('traer una imagen', () => {
  const server = createServer((req, res) => {
    if (req.url === '/foto') return void res.writeHead(200).end('bytes');
    if (req.url === '/salto') return void res.writeHead(302, { location: '/foto' }).end();
    if (req.url === '/sin-sentido') return void res.writeHead(302, { location: 'http://[' }).end();
    if (req.url === '/ciclo') return void res.writeHead(302, { location: '/ciclo' }).end();
    if (req.url === '/enorme') { res.writeHead(200); const more = () => { while (!res.destroyed && res.write(Buffer.alloc(1 << 20))); }; res.on('drain', more); res.on('error', () => undefined); return more(); }
    res.writeHead(404).end();
  });
  let base: string;
  beforeAll(async () => { await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
  afterAll(() => { server.closeAllConnections(); server.close(); });

  it('sigue un salto, corta los ciclos, lo enorme y lo que no existe', async () => {
    expect(String(await download(`${base}/salto`, true))).toBe('bytes');
    await expect(download(`${base}/ciclo`, true)).rejects.toThrow('vueltas');
    await expect(download(`${base}/sin-sentido`, true)).rejects.toThrow('no sirve');
    await expect(download(`${base}/enorme`, true)).rejects.toThrow('15 MB');
    await expect(download(`${base}/nada`, true)).rejects.toThrow('404');
  });
  it('no sirve para mirar la red interna', async () => {
    await expect(download(`${base}/foto`)).rejects.toThrow('red privada');
    await expect(download(`http://localhost:${new URL(base).port}/foto`)).rejects.toThrow('red privada');
    await expect(download('file:///etc/passwd')).rejects.toThrow('enlaces web');
    expect(['10.0.0.1', '172.20.1.1', '192.168.1.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:127.0.0.1'].map(isPrivate)).toEqual(Array(7).fill(true));
    expect(['1.1.1.1', '2606:4700::1'].map(isPrivate)).toEqual([false, false]);
  });
});

describe('dónde se guardan', () => {
  const env = { DATABASE_URL: 'x', REDIS_URL: 'x' };
  it('en una carpeta, sin dejar archivos a medias', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'athenea-'));
    const storage = createStorage(loadConfig({ ...env, MEDIA_DIR: dir, MEDIA_PUBLIC_URL: 'https://sitio.co/media/' }))!;
    await storage.put({ key: 'img/a/320.webp', body: Buffer.from('hola') });
    expect(storage.publicUrl).toBe('https://sitio.co/media');
    expect(await readdir(join(dir, 'img/a'))).toEqual(['320.webp']);
    expect(String(await readFile(join(dir, 'img/a/320.webp')))).toBe('hola');
  });
  it('la misma foto guardada dos veces a la vez queda entera', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'athenea-')), storage = createStorage({ MEDIA_DIR: dir, MEDIA_PUBLIC_URL: 'https://sitio.co/media' })!, body = Buffer.alloc(3_000_000, 7);
    // Quien la pide mientras se guarda la recibe entera, o le dicen que no está: nunca un pedazo
    let saving = true, whole = 0, cut = 0;
    const reading = Array.from({ length: 4 }, async () => { while (saving) { const seen = await readFile(join(dir, 'a.png')).catch(() => null); if (seen) { if (seen.equals(body)) whole++; else cut++; } } });
    for (let round = 0; round < 5; round++) await Promise.all(Array.from({ length: 8 }, () => storage.put({ key: 'a.png', body })));
    saving = false; await Promise.all(reading);
    expect([whole > 0, cut]).toEqual([true, 0]);
    expect([await readdir(dir), (await readFile(join(dir, 'a.png'))).equals(body)]).toEqual([['a.png'], true]);
  });
  it('si no se pudo guardar, no deja pedazos', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'athenea-')), storage = createStorage({ MEDIA_DIR: dir, MEDIA_PUBLIC_URL: 'https://sitio.co/media' })!;
    await mkdir(join(dir, 'a.png', 'ocupada'), { recursive: true });
    await expect(storage.put({ key: 'a.png', body: Buffer.from('hola') })).rejects.toThrow();
    expect(await readdir(dir)).toEqual(['a.png']);
  });
  it('lee lo suyo, y nada que esté fuera de su carpeta', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'athenea-'));
    const storage = createStorage({ MEDIA_DIR: join(dir, 'fotos'), MEDIA_PUBLIC_URL: 'https://sitio.co/media' })!;
    await storage.put({ key: 'media/a.png', body: Buffer.from('hola') });
    await writeFile(join(dir, 'secreto'), 'no');
    expect(String(await storage.read('https://sitio.co/media/media/a.png'))).toBe('hola');
    for (const url of ['https://sitio.co/media/../secreto', 'https://sitio.co/media/media/../../secreto', 'https://otro.co/media/media/a.png', 'https://sitio.co/media/']) expect(storage.read(url), url).toBeNull();
  });
  it('sin configurar, no hace nada', () => expect(createStorage(loadConfig(env))).toBeNull());
});
