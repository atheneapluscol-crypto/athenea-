import { describe, expect, it } from 'vitest';
import { OrderInput, Phone, ProductInput, SiteSettings } from '@athenea/contracts';
import { buildTree, collectIds, createsCycle, findNode, type FlatCategory } from '../../src/modules/catalog/tree.js';
import { bunnyEmbedUrl, presignUpload } from '../../src/modules/media/signing.js';
import { hashPassword, verifyPassword } from '../../src/modules/identity/password.js';
import { since, trendRange } from '../../src/modules/orders/periods.js';
import { orderMessage } from '../../src/modules/orders/message.js';
import { CONTENT } from '@athenea/contracts/contenido';
import { loadConfig } from '../../src/platform/config.js';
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

describe('mensaje de una consulta', () => {
  const order = { code: 'ABC', items: [
    { productName: 'Netflix', variantLabel: '30 DIAS', unitPrice: 8000, quantity: 2 }, { productName: 'Hotel', variantLabel: 'Único', unitPrice: null, quantity: 1 }] };
  it('marca el total como parcial si algo está por consultar', () => {
    expect(orderMessage(order)).toBe('Hola ATHENEA+. Me interesa esto (consulta ABC):\n• 2 x Netflix (30 DIAS): $ 16.000\n• 1 x Hotel: por consultar\nTotal parcial: $ 16.000');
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
    const order = (items: unknown[]) => OrderInput.safeParse({ idempotencyKey: id, items }).success;
    expect([order([{ variantId: id, quantity: 1 }]), order([]), order([{ variantId: id, quantity: 0 }]), order([{ variantId: id, quantity: 1 }, { variantId: id, quantity: 1 }])]).toEqual([true, false, false, false]);
  });
  it('los textos de la página cumplen sus propias reglas, y ninguno tiene datos por llenar', () => {
    for (const [key, schema] of Object.entries(SiteSettings)) expect(schema.safeParse(CONTENT[key as keyof typeof CONTENT]).error?.issues, key).toBeUndefined();
    expect(JSON.stringify(CONTENT.legal)).not.toMatch(/\[[A-ZÁÉÍÓÚÑ ]{3,}\]/);
  });
  it('las líneas de contacto: siempre hay una, y cada enlace es de su app', () => {
    const ok = (value: unknown) => SiteSettings.channels.safeParse(value).success;
    const telegram = { app: 'telegram', name: 'Soporte 1', url: 'https://t.me/soporte_uno' }, discord = { app: 'discord', name: 'Comunidad', url: 'https://discord.gg/abc-123' };
    expect([ok([telegram, discord]), ok([{ ...telegram, url: null }, { ...discord, url: null }])]).toEqual([true, true]);
    for (const bad of [[], [{ ...telegram, url: 'https://t.me.otro.co/soporte' }], [{ ...discord, url: 'https://t.me/soporte' }], [{ ...telegram, url: 'http://t.me/soporte' }], [{ ...telegram, app: 'signal' }]]) expect(ok(bad)).toBe(false);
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
