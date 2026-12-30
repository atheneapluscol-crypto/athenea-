import { describe, expect, it } from 'vitest';
import { LessonInput, OrderInput, Phone, ProductInput, SiteSettings, transcriptLines, transcriptText } from '@athenea/contracts';
import { buildTree, collectIds, createsCycle, findNode, type FlatCategory } from '../../src/modules/catalog/tree.js';
import { bunnyEmbedUrl } from '../../src/modules/media/signing.js';
import { hashCode, matches } from '../../src/modules/identity/access-code.js';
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

describe('código de acceso', () => {
  it('verifica, rechaza, y lo que no tiene forma de código ni se compara', async () => {
    const stored = await hashCode('PRBA2345WXYZ');
    expect(stored).toMatch(/^\$argon2id\$/);
    expect(await Promise.all([matches(stored, 'PRBA2345WXYZ'), matches(stored, 'PRBA2345WXYA'), matches('', 'PRBA2345WXYZ')])).toEqual([true, false, false]);
    expect(await matches(await hashCode('corto'), 'corto')).toBe(false);
  });
});

describe('firmas', () => {
  it('Bunny: sha256(clave + video + vencimiento)', () => {
    // echo -n 'claveVIDEO1700000000' | sha256sum
    expect(bunnyEmbedUrl('123', 'clave', 'VIDEO', 1700000000)).toBe('https://iframe.mediadelivery.net/embed/123/VIDEO?token=a9f3d04ed9eacfcbf8d3a3148b9c6f34b3c45046ce2969ca92efd7cdf5c79e18&expires=1700000000');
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
    expect(JSON.stringify(CONTENT.legal)).not.toMatch(/\[[A-ZÁÉÍÓÚÑ ]{3,}\]|pendiente de publicar|sin-publicar/i);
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
  // De noche en Colombia ya es otro día en UTC: 28 de febrero de 2029 con el 28 de 2028, que fue bisiesto, y el 29 con el 28
  expect(['2029-03-01T01:00:00Z', '2028-03-01T01:00:00Z'].map((at) => trendRange('MONTH', Date.parse(at)).previous.to.toISOString())).toEqual(['2028-02-29T01:00:00.000Z', '2027-03-01T01:00:00.000Z']);
});

describe('la transcripción de un video', () => {
  const read = (...rows: string[]) => transcriptLines(rows.join('\n')).map(({ at, text }) => [at, text]);
  it('se entiende escrita a mano, copiada de YouTube o de un archivo de subtítulos', () => {
    const said = [[0, 'Hola a todos.'], [22, 'Entra al catálogo y busca.']];
    expect(read('0:00 Hola a todos.', '0:22 Entra al catálogo', 'y busca.')).toEqual(said);
    expect(read('0:00', 'Hola a todos.', '', '0:22', 'Entra al catálogo y busca.')).toEqual(said);
    expect(read('1', '00:00:00,000 --> 00:00:02,500', 'Hola a todos.', '', '2', '00:00:22,000 --> 00:00:25,000', '<i>Entra al catálogo</i>', 'y busca.')).toEqual(said);
    expect(read('WEBVTT', 'Kind: captions', '', '00:00.000 --> 00:02.500 align:start', 'Hola a todos.', '', '00:22.000 --> 00:25.000', 'Entra al catálogo y busca.')).toEqual(said);
  });
  it('no pierde ni confunde lo que se dice', () => {
    expect(read('Bienvenidos', '0:05 Sigue')).toEqual([[0, 'Bienvenidos'], [5, 'Sigue']]);
    expect(read('00:01.000 --> 00:02.000', '10:30 de la mañana', '50000')).toEqual([[1, '10:30 de la mañana 50000']]);
    expect(read('1:02:03 Tarde', '0:09 Antes', '0:12')).toEqual([[9, 'Antes'], [3723, 'Tarde']]);
    // Una flecha en lo que se dice no lo vuelve un archivo de subtítulos
    expect(read('0:10 De A --> B', '0:20 Y sigue')).toEqual([[10, 'De A --> B'], [20, 'Y sigue']]);
    expect([read(''), read('Sin ningún tiempo', '')]).toEqual([[], []]);
  });
  it('de un archivo de subtítulos solo queda lo que se dice', () => {
    expect(read('WEBVTT', '', 'STYLE', '::cue { color: red }', '', 'entrada', '00:01.000 --> 00:02.000', 'Hola', '', 'NOTE revisar esto', '', 'cierre', '00:05.000 --> 00:07.000', ' ', '<v Ana>2 &lt; 3 &amp;&nbsp;5 &gt; 4</v>', '9', '00:09.000 --> 00:10.000', 'Chao')).toEqual([[1, 'Hola'], [5, '2 < 3 & 5 > 4'], [9, 'Chao']]);
    expect(read('00:01.000 --> 00:02.000', '&iquest;Caf&#233; o ma&ntilde;an&#xE1;&#0;&#xD800;&#9999999; &eacute;l &otro;?')).toEqual([[1, '¿Café o mañaná él &otro;?']]);
    expect(transcriptLines('WEBVTT\r\r00:00.000 --> 00:01.000\rHola\r')).toEqual([{ at: 0, text: 'Hola' }]);
    // Y al volver a leerlo ya guardado, no se le quita nada
    expect(read('0:05 2 < 3 & 5 > 4')).toEqual([[5, '2 < 3 & 5 > 4']]);
  });
  it('un texto enorme y casi vacío no la pone a trabajar de más', () => {
    const start = performance.now();
    expect(read('00:01.000 --> 00:02.000', ...Array.from({ length: 99_000 }, () => ''), 'Hola')).toEqual([[1, 'Hola']]);
    expect(performance.now() - start).toBeLessThan(1_500);
  });
  it('lo que empieza en el mismo segundo es una sola frase', () => {
    expect(read('0:05 Uno', '0:09 Tres', '0:05 dos')).toEqual([[5, 'Uno dos'], [9, 'Tres']]);
    expect(read('00:05.100 --> 00:05.400', 'Uno', '', '00:05.500 --> 00:07.000', 'dos')).toEqual([[5, 'Uno dos']]);
  });
  it('guardarla y volver a leerla da lo mismo', () => {
    const lines = transcriptLines('0:07 Uno\n1:02:03 Dos\n24:00:00 Tres');
    expect(transcriptText(lines)).toBe('0:07 Uno\n62:03 Dos\n1440:00 Tres');
    expect(transcriptLines(transcriptText(lines))).toEqual(lines);
    for (const [raw, at] of [['0:75 Uno', 75], ['9999:99 Uno', 599_999], ['99:99:99 Uno', 362_439], ['9999:99 --> 9999:99\nUno', 599_999]] as const) {
      const odd = transcriptLines(raw);
      expect([odd, transcriptLines(transcriptText(odd))], raw).toEqual([[{ at, text: 'Uno' }], [{ at, text: 'Uno' }]]);
    }
  });
  it('sin mandarla queda la que había; vacía la quita; sin tiempos no se acepta', () => {
    const input = (body: object) => LessonInput.safeParse({ title: 'x', ...body });
    const good = [{}, { transcript: null }, { transcript: '  ' }, { transcript: '0:01\nHola' }].map(input);
    expect(good.map((r) => r.success)).toEqual([true, true, true, true]);
    expect(good.map((r) => r.data?.transcript)).toEqual([undefined, null, null, '0:01 Hola']);
    expect(input({ transcript: 'Hola' }).error?.issues[0]).toMatchObject({ path: ['transcript'], message: expect.stringContaining('0:22') });
  });
  it('una enorme y mal escrita no detiene la API', () => {
    const start = performance.now();
    const wide = ' '.repeat(90_000);
    for (const raw of [`0:01${wide}\u2028a`, `0:01${wide}\u0085a`, `0:01${wide}--> x`, `0:01 --> 0:02\n5${wide}x\n0:03${wide}--> x`, `0:01 --> 0:02\n${'&#'.repeat(45_000)}`, `0:01 a\n${'b\n'.repeat(49_000)}`, `0:01 ${'<'.repeat(99_000)}`, ' '.repeat(99_999), `${'1'.repeat(99_000)}:`]) transcriptLines(raw);
    expect(performance.now() - start).toBeLessThan(500);
  });
});
