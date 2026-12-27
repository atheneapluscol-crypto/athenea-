import { describe, expect, it, vi } from 'vitest';
import { OrderInput, Phone, ProductInput, SiteSettings } from '@athenea/contracts';
import { buildTree, collectIds, createsCycle, findNode, type FlatCategory } from '../../src/modules/catalog/tree.js';
import { bunnyEmbedUrl, presignUpload } from '../../src/modules/media/signing.js';
import { hashPassword, verifyPassword } from '../../src/modules/identity/password.js';
import { since, trendRange } from '../../src/modules/orders/periods.js';
import { orderMessage } from '../../src/modules/orders/whatsapp.js';
import { whatsappUrl } from '../../src/platform/text.js';
import { SITE_DEFAULTS } from '../../src/modules/site/defaults.js';
import { CacheService } from '../../src/platform/cache.service.js';
import { loadConfig } from '../../src/platform/config.js';
import { createNotifyWeb } from '../../src/platform/notify-web.js';
import { formatCop, normalize, slugify } from '../../src/platform/text.js';

const cat = (id: string, parentId: string | null = null, over: Partial<FlatCategory> = {}): FlatCategory =>
  ({ id, slug: id, name: id, description: null, imageUrl: null, parentId, position: 0, isActive: true, ...over });

describe('texto', () => {
  it('normaliza tildes, eñes y símbolos', () => expect(normalize('  MÚSICA & Diseño+ ')).toBe('musica diseno'));
  it('nunca produce un slug vacío', () => expect(slugify('🚀')).toBe('item'));
  it('formatea pesos', () => expect([formatCop(500), formatCop(1234567)]).toEqual(['$ 500', '$ 1.234.567']));
});

describe('árbol de categorías', () => {
  const tree = buildTree([cat('a'), cat('b', 'a'), cat('c', 'b'), cat('x', null, { isActive: false }), cat('y', 'x')], new Map([['b', 2], ['c', 3], ['y', 9]]));
  it('suma los productos de las subcategorías', () => expect(findNode(tree, 'a')?.productCount).toBe(5));
  it('una categoría inactiva oculta toda su rama', () => expect(collectIds(tree)).toEqual(['a', 'b', 'c']));
  it('detecta ciclos', () => {
    const parents = new Map([['a', null], ['b', 'a'], ['c', 'b']]);
    expect([createsCycle(parents, 'a', 'c'), createsCycle(parents, 'a', 'a'), createsCycle(parents, 'c', 'a')]).toEqual([true, true, false]);
  });
});

describe('WhatsApp', () => {
  const order = { code: 'ABC', customerName: 'Ana & Luis', note: null, items: [
    { productName: 'Netflix', variantLabel: '30 DIAS', unitPrice: 8000, quantity: 2 }, { productName: 'Hotel', variantLabel: 'Único', unitPrice: null, quantity: 1 }] };
  it('marca el total como parcial si algo está por consultar', () => {
    expect(orderMessage(order)).toBe('Hola ATHENEA+, soy Ana & Luis. Me interesa esto (consulta ABC):\n• 2 x Netflix (30 DIAS): $ 16.000\n• 1 x Hotel: por consultar\nTotal parcial: $ 16.000');
  });
  it('codifica el mensaje completo', () => {
    const url = new URL(whatsappUrl('573001234567', orderMessage(order)));
    expect(url.searchParams.get('text')).toBe(orderMessage(order));
  });
});

describe('caché', () => {
  function fakeRedis() {
    const data = new Map<string, string>();
    return { data, get: vi.fn(async (k: string) => data.get(k) ?? null), set: vi.fn(async (k: string, v: string) => { data.set(k, v); return 'OK' as const; }), incr: vi.fn(async (k: string) => { const n = Number(data.get(k) ?? 0) + 1; data.set(k, String(n)); return n; }) };
  }
  const make = (redis: object) => new CacheService(redis as ConstructorParameters<typeof CacheService>[0]);
  it('avisa a la web después de invalidar, y si la web no responde el guardado sigue', async () => {
    const redis = fakeRedis();
    const send = vi.fn(async () => { throw new Error('web caída'); });
    const notify = createNotifyWeb(['http://web:3100', 'http://web2:3100'], 'clave', send as unknown as typeof fetch)!;
    const cache = new CacheService(redis as unknown as ConstructorParameters<typeof CacheService>[0], (space) => { expect(redis.data.get('v:site')).toBe('1'); notify(space); });
    await expect(cache.invalidate('site')).resolves.toBeUndefined();
    // A cada copia de la web
    expect(send).toHaveBeenCalledTimes(2);
    for (const web of ['web', 'web2']) expect(send).toHaveBeenCalledWith(new URL(`http://${web}:3100/actualizar?que=site`), expect.objectContaining({ method: 'POST', headers: { 'x-web-key': 'clave' } }));
    expect(createNotifyWeb(['http://web:3100'], undefined)).toBeUndefined();
  });
  it('una API recién publicada no entrega lo que guardó la anterior, y ambas se enteran de un cambio', async () => {
    const redis = fakeRedis() as unknown as ConstructorParameters<typeof CacheService>[0];
    const [before, after] = [new CacheService(redis, undefined, 'a'), new CacheService(redis, undefined, 'b')];
    await before.json('catalog', 'k', async () => 'forma vieja');
    expect(await after.json('catalog', 'k', async () => 'forma nueva')).toBe('"forma nueva"');
    await after.invalidate('catalog');
    await new Promise((r) => setTimeout(r, 550));
    expect(await before.json('catalog', 'k', async () => 'cambio')).toBe('"cambio"');
  });
  it('mil peticiones a la vez hacen una sola consulta', async () => {
    const load = vi.fn(async () => { await new Promise((r) => setTimeout(r, 5)); return { ok: 1 }; });
    const cache = make(fakeRedis());
    const all = await Promise.all(Array.from({ length: 1000 }, () => cache.json('catalog', 'k', load)));
    expect(new Set(all)).toEqual(new Set(['{"ok":1}']));
    expect(load).toHaveBeenCalledTimes(1);
  });
  it('una lectura vieja en curso no sobrevive a la invalidación', async () => {
    const cache = make(fakeRedis());
    let release!: (v: string) => void;
    const slow = cache.json('catalog', 'k', () => new Promise((r) => { release = r; }));
    await vi.waitFor(() => expect(release).toBeDefined());
    await cache.invalidate('catalog');
    release('viejo');
    await slow;
    expect(await cache.json('catalog', 'k', async () => 'nuevo')).toBe('"nuevo"');
  });
  it('si Redis cae, responde desde la base', async () => {
    const down = async () => { throw new Error('caído'); };
    expect(await make({ get: down, set: down, incr: down }).json('site', 'k', async () => 1)).toBe('1');
  });
  it('no guarda errores', async () => {
    const cache = make(fakeRedis());
    await expect(cache.json('site', 'k', async () => { throw new Error('x'); })).rejects.toThrow('x');
    expect(await cache.json('site', 'k', async () => 2)).toBe('2');
  });
});

describe('contraseñas', () => {
  it('verifica, rechaza y no confunde una cuenta inexistente', async () => {
    const stored = await hashPassword('correcta');
    expect(stored).toMatch(/^\$argon2id\$/);
    expect(await Promise.all([verifyPassword(stored, 'correcta'), verifyPassword(stored, 'otra'), verifyPassword(undefined, 'cuenta-inexistente')])).toEqual([true, false, false]);
  });
});

describe('firmas', () => {
  it('Bunny: sha256(clave + video + vencimiento)', () => {
    // echo -n 'claveVIDEO1700000000' | sha256sum
    expect(bunnyEmbedUrl('123', 'clave', 'VIDEO', 1700000000)).toBe('https://iframe.mediadelivery.net/embed/123/VIDEO?token=a9f3d04ed9eacfcbf8d3a3148b9c6f34b3c45046ce2969ca92efd7cdf5c79e18&expires=1700000000');
  });
  it('R2: firma tipo y tamaño del archivo, sin exponer el secreto', async () => {
    const url = new URL(await presignUpload({ endpoint: 'https://r2.test/', bucket: 'b', accessKeyId: 'id', secretAccessKey: 'secreto' }, 'media/a.png', 'image/png', 10));
    expect(url.pathname).toBe('/b/media/a.png');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe('content-length;content-type;host');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(url.href).not.toContain('secreto');
  });
});

describe('contratos', () => {
  it.each([['300 123 4567', '573001234567'], ['+57 300-123-4567', '573001234567'], ['+1 305 555 0100', '13055550100']])('teléfono %s', (raw, out) => expect(Phone.parse(raw)).toBe(out));
  it.each(['123', 'abc3001234567', '1'.repeat(16)])('rechaza teléfono %s', (raw) => expect(Phone.safeParse(raw).success).toBe(false));
  it('precios enteros, nunca negativos ni con decimales', () => {
    const product = (price: unknown) => ProductInput.safeParse({ name: 'A', categoryId: crypto.randomUUID(), variants: [{ label: 'x', price }] }).success;
    expect([product(1), product(null), product(-1), product(1.5), product('1')]).toEqual([true, true, false, false, false]);
  });
  it('un pedido no repite variantes ni acepta cantidades absurdas', () => {
    const id = crypto.randomUUID();
    const order = (items: unknown[]) => OrderInput.safeParse({ customerName: 'A', idempotencyKey: id, items }).success;
    expect([order([{ variantId: id, quantity: 1 }]), order([]), order([{ variantId: id, quantity: 0 }]), order([{ variantId: id, quantity: 1 }, { variantId: id, quantity: 1 }])]).toEqual([true, false, false, false]);
  });
  it('el contenido por defecto cumple sus propias reglas', () => {
    for (const [key, schema] of Object.entries(SiteSettings)) expect(schema.safeParse(SITE_DEFAULTS[key as keyof typeof SITE_DEFAULTS]).success, key).toBe(true);
  });
  it('los enlaces del panel no admiten javascript:', () => {
    expect(SiteSettings.tools.safeParse([{ title: 'x', action: { type: 'url', url: 'javascript:alert(1)' } }]).success).toBe(false);
  });
});

it('la configuración falla al arrancar nombrando lo que falta', () => expect(() => loadConfig({})).toThrow(/DATABASE_URL/));

it('el día de una consulta es el de Colombia, no el del servidor', () => {
  // 2:00 del 28 en UTC son las 9 de la noche del 27 en Colombia
  const now = Date.parse('2026-12-28T02:00:00Z');
  expect([since('TODAY', now), since('WEEK', now), since('MONTH', now)].map((d) => d.toISOString())).toEqual(['2026-12-27T05:00:00.000Z', '2026-12-21T05:00:00.000Z', '2026-11-28T05:00:00.000Z']);
});
it('las columnas del gráfico empiezan en días, lunes y primeros de mes, y se comparan a la misma altura', () => {
  const now = Date.parse('2026-12-28T02:00:00Z'); // domingo 27, 9 p. m. en Colombia
  const [day, week, month] = (['DAY', 'WEEK', 'MONTH'] as const).map((by) => trendRange(by, now));
  expect([day!.keys.length, day!.keys[0], day!.keys.at(-1)]).toEqual([30, '2026-11-28', '2026-12-27']);
  expect([week!.keys.length, week!.keys[0], week!.keys.at(-1)]).toEqual([12, '2026-10-05', '2026-12-21']);
  expect([month!.keys.length, month!.keys[0], month!.keys.at(-1)]).toEqual([12, '2026-01-01', '2026-12-01']);
  expect([day!.from, day!.previous.from, day!.previous.to].map((d) => d.toISOString())).toEqual(['2026-11-28T05:00:00.000Z', '2026-10-29T05:00:00.000Z', '2026-11-28T02:00:00.000Z']);
  expect([month!.previous.from, month!.previous.to].map((d) => d.toISOString())).toEqual(['2025-01-01T05:00:00.000Z', '2025-12-28T02:00:00.000Z']);
});
