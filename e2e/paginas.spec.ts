import { expect, test, type Page } from '@playwright/test';
import { PANEL, SITIO, afuera, distribuidor, entrar, lista, quejas } from './comun';

/** Cada pantalla, en computador y en celular: abre, tiene título, nada se sale por los lados, ninguna foto está rota y el navegador no se queja. */
async function sana(page: Page, url: string) {
  const bad = quejas(page);
  expect((await page.goto(url, { waitUntil: 'networkidle' }))!.status(), url).toBe(200);
  await expect(page.locator('h1').first(), url).toBeAttached();
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } });
  const seen = await page.evaluate(() => ({
    sobra: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    rotas: [...document.images].filter((i) => i.getAttribute('src') && i.complete && !i.naturalWidth).map((i) => i.src),
  }));
  expect({ url, ...seen, quejas: bad }).toEqual({ url, sobra: 0, rotas: [], quejas: [] });
}

test.beforeEach(({ page }) => afuera(page));

const PUBLICAS = ['/', '/catalogo', '/catalogo/menor-precio/1', '/buscar?q=prueba', '/capacitaciones', '/unirme', '/referidos', '/terminos', '/politica-privacidad'];
for (const path of PUBLICAS) test(`página ${path}`, async ({ page }) => sana(page, SITIO + path));

test('una categoría y un producto', async ({ page }) => {
  const { items } = await (await page.request.get(`${SITIO}/api/catalog/products?pageSize=1`)).json();
  for (const path of [`/producto/${items[0].slug}`, `/categoria/${items[0].category.slug}`]) await sana(page, SITIO + path);
});

test('en celular una categoría abre con sus productos, y su presentación va al final', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'en computador hay espacio para las dos');
  interface Node { slug: string; description: string | null; productCount: number; children: Node[] }
  const all = (nodes: Node[]): Node[] => nodes.flatMap((c) => [c, ...all(c.children)]);
  const told = all(await (await page.request.get(`${SITIO}/api/catalog/categories`)).json()).filter((c) => c.productCount && c.description && c.slug !== 'centro-de-gestiones' && !/^\s*[-•]/m.test(c.description));
  test.skip(!told.length, 'ninguna categoría trae presentación');
  for (const { slug } of told.slice(0, 4)) {
    await page.goto(`${SITIO}/categoria/${slug}`);
    const cards = page.locator('#contenido a[href^="/producto/"]:visible');
    await expect(cards.first(), slug).toBeInViewport();
    const text = page.locator('#contenido section p:visible').first(), last = await cards.last().boundingBox();
    expect((await text.boundingBox())!.y, slug).toBeGreaterThan(last!.y);
  }
});

test('un video se abre con un solo botón: en celular es su imagen, en computador va junto al título', async ({ page, isMobile }) => {
  interface Course { slug: string; lessons: { id: string; kind: string }[] }
  const courses: Course[] = await (await page.request.get(`${SITIO}/api/training/courses`)).json();
  const [found] = courses.flatMap((c) => c.lessons.filter((l) => l.kind === 'video').map((l) => `/capacitaciones/${c.slug}/${l.id}`));
  test.skip(!found, 'no hay videos publicados');
  await distribuidor(page);
  await page.goto(SITIO + found);
  const button = page.getByRole('button', { name: 'Ver el video' }), image = page.locator('.stage-video');
  await expect(button).toHaveCount(1);
  await expect(isMobile ? image.getByRole('button') : page.locator('.stage-text').getByRole('button')).toBeVisible();
  await button.click();
  await expect(image.locator('iframe')).toBeVisible();
  await expect(button).toHaveCount(0);
});

test('toda sección se encuentra a la vista, sin desplegar nada, y la que aún no tiene productos abre y lo dice', async ({ page }) => {
  test.setTimeout(120_000);
  interface Node { slug: string; productCount: number; children: Node[] }
  let empty = '';
  const visit = async (nodes: Node[], from: string) => {
    const here = from === '/catalogo' ? nodes.filter((c) => (c.productCount || c.children.length) && c.slug !== 'centro-de-gestiones') : nodes;
    await sana(page, SITIO + from);
    for (const c of here) await expect(page.locator(`#contenido a[href="/categoria/${c.slug}"]`).locator('visible=true').first(), `${c.slug} desde ${from}`).toBeVisible();
    await expect(page.locator('#contenido nav :is(details, [aria-expanded])')).toHaveCount(0);
    for (const c of here) if (c.children.length) await visit(c.children, `/categoria/${c.slug}`); else if (!c.productCount) empty ||= c.slug;
  };
  await visit(await (await page.request.get(`${SITIO}/api/catalog/categories`)).json(), '/catalogo');
  if (!empty) return;
  await sana(page, `${SITIO}/categoria/${empty}`);
  await expect(page.getByText('Estamos subiendo los productos')).toBeVisible();
  await expect(page.locator('#contenido').getByRole('button', { name: 'Preguntar por chat' })).toBeVisible();
});

test('en celular se navega desde abajo, y en el catálogo se escoge todo a la vista y se vuelve al mismo punto', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'en computador el menú va arriba');
  interface Node { slug: string; productCount: number; children: Node[] }
  const tree: Node[] = await (await page.request.get(`${SITIO}/api/catalog/categories`)).json(), some = (c: Node) => c.productCount > 0;
  const line = tree.find((c) => some(c) && c.children.some(some))!;
  test.skip(!line, 'ninguna línea tiene secciones');
  const section = line.children.filter((c) => some(c) && !c.children.some(some)).sort((a, b) => b.productCount - a.productCount)[0]!;
  const bar = page.getByRole('navigation', { name: 'Navegación' }), back = page.getByRole('link', { name: /^Volver a / }), cards = page.locator('#contenido li a[href^="/producto/"]:visible');
  const enter = async (slug: string) => { await page.locator(`#contenido a[href="/categoria/${slug}"]:visible`).click(); await expect(page).toHaveURL(`${SITIO}/categoria/${slug}`); };
  await page.goto(SITIO);
  await bar.getByRole('link', { name: 'Catálogo' }).click();
  await expect(page).toHaveURL(`${SITIO}/catalogo`);
  await expect(bar.locator('[aria-current]')).toHaveText('Catálogo');
  // Todo lo que se puede escoger se ve sin bajar ni deslizar de lado, y los productos empiezan ahí mismo
  const atOnce = async (nodes: Node[]) => {
    for (const c of nodes.filter((n) => some(n) && n.slug !== 'centro-de-gestiones')) await expect(page.locator(`#contenido a[href="/categoria/${c.slug}"]:visible`), c.slug).toBeInViewport({ ratio: 1 });
    await expect(cards.first()).toBeInViewport();
    expect(await page.locator('#contenido *:visible').evaluateAll((all) => all.filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'auto').length)).toBe(0);
  };
  await atOnce(tree);
  await expect(back).toHaveCount(0);
  await enter(line.slug);
  await expect(back).toHaveAccessibleName('Volver a Catálogo');
  await atOnce(line.children);
  await enter(section.slug);
  const up = (await back.getAttribute('aria-label'))!;
  // Al bajar se sigue viendo dónde se está. De una ficha se vuelve al mismo punto de la lista
  const seen = cards.nth(Math.min(section.productCount, 24) - 1);
  await seen.scrollIntoViewIfNeeded();
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
  await expect(back).toBeInViewport();
  await expect(bar).toBeInViewport({ ratio: 1 });
  const href = await seen.getAttribute('href');
  await seen.click();
  await expect(page).toHaveURL(`${SITIO}${href}`);
  await back.click();
  await expect(page).toHaveURL(`${SITIO}/categoria/${section.slug}`);
  await expect(page.locator(`#contenido a[href="${href}"]:visible`)).toBeInViewport();
  await expect(back).toHaveAccessibleName(up);
  await back.click();
  await expect(page).toHaveURL(`${SITIO}/categoria/${line.slug}`);
  await back.click();
  await expect(page).toHaveURL(`${SITIO}/catalogo`);
  // Quien llega a la ficha por una búsqueda vuelve a sus resultados
  const word = (await (await page.request.get(`${SITIO}/api/catalog/products?category=${section.slug}`)).json()).items[0].name.split(/\s/)[0];
  await page.getByRole('searchbox').fill(word);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/buscar\?q=/);
  const results = page.url();
  await cards.first().click();
  await expect(page).toHaveURL(/\/producto\//);
  await expect(back).toHaveAccessibleName(`Volver a Resultados de “${word}”`);
  await back.click();
  await expect(page).toHaveURL(results);
  await bar.getByRole('link', { name: 'Inicio' }).click();
  await expect(page).toHaveURL(`${SITIO}/`);
});

test('la invitación a unirse va justo después de la portada, y quien ya hace parte no la ve ni un instante', async ({ page, browser }) => {
  await page.goto(SITIO);
  await expect(page.locator('#contenido h2').first()).toHaveText('Empieza a vender con ATHENEA+');
  await expect(page.locator('#contenido h2:visible').nth(1)).toHaveText('¿Qué quieres vender?');
  // Sin los guiones de la página, que son los que tardan: lo que se ve es lo primero que se pintó
  const member = await (await browser.newContext()).newPage();
  await distribuidor(member);
  await member.route('**/_next/static/**/*.js', (route) => route.abort());
  await member.goto(SITIO);
  await expect(member.getByRole('heading', { name: '¿Qué quieres vender?' })).toBeVisible();
  await expect(member.getByRole('heading', { name: 'Empieza a vender con ATHENEA+' })).toBeHidden();
  await expect(member.locator('.members')).toHaveCSS('display', 'block');
  await expect(page.locator('.members')).toHaveCSS('display', 'none');
  await member.context().close();
});

test('cada gestión lleva a lo suyo: formularios y el chat, y los referidos están aparte', async ({ page }) => {
  await page.goto(SITIO);
  const to = (name: string) => page.locator('#gestiones').getByRole('link', { name });
  await expect(to('Digitación de venta')).toHaveAttribute('href', /^https:\/\/docs\.google\.com\/forms\//);
  await expect(to('Validación financiera')).toHaveAttribute('href', /^https:\/\/forms\.gle\//);
  await expect(to('Solicitud de publicidad')).toHaveAttribute('href', /^https:\/\/wa\.me\/\d+\?text=.*publicitario/);
  await expect(to('Registro de referidos')).toHaveCount(0);
  await to('Referidos').click();
  await expect(page).toHaveURL(`${SITIO}/referidos`);
  await expect(page.getByText(/^\$\s10\.000$/)).toBeVisible();
});

test('el producto que alguien está mirando ya llegó: abre aunque se corte internet', async ({ page, isMobile }) => {
  await page.goto(SITIO + await lista(page));
  const link = page.locator('#contenido a[href^="/producto/"]').first(), name = (await link.locator('.font-medium').first().innerText()).trim();
  const came = page.waitForResponse((r) => r.url().includes('/producto/') && !r.request().headers()['next-router-prefetch']);
  await link.scrollIntoViewIfNeeded();
  if (!isMobile) await link.hover();
  await (await came).finished();
  await page.waitForLoadState('networkidle');
  await page.context().setOffline(true);
  await link.click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(name);
  await page.context().setOffline(false);
});

test('una capacitación con su video y sus guías', async ({ page }) => {
  const [course] = await (await page.request.get(`${SITIO}/api/training/courses`)).json();
  for (const path of ['', ...course.lessons.map((l: { id: string }) => `/${l.id}`)]) await sana(page, `${SITIO}/capacitaciones/${course.slug}${path}`);
});

test('una guía en PDF se lee completa y se puede cerrar', async ({ page }) => {
  const courses: { slug: string; lessons: { id: string; title: string; kind: string; hasDocument: boolean }[] }[] = await (await page.request.get(`${SITIO}/api/training/courses`)).json();
  // La del título más largo, que es la que se podría salir de la pantalla
  const [guide] = courses.flatMap((c) => c.lessons.filter((l) => l.kind === 'guide' && l.hasDocument).map((l) => ({ ...l, slug: c.slug }))).sort((a, b) => b.title.length - a.title.length);
  test.skip(!guide, 'No hay guías en PDF publicadas');
  await page.addInitScript(() => localStorage.setItem('athenea-registro', '1'));
  await page.goto(`${SITIO}/capacitaciones/${guide!.slug}/${guide!.id}`);
  await page.getByRole('link', { name: 'Leer la guía' }).click();
  const reader = page.getByRole('dialog', { name: guide!.title }), close = reader.getByRole('button', { name: 'Cerrar la guía' }).first();
  await expect(close).toBeInViewport({ ratio: 1 });
  // Las hojas son dibujos: los enlaces del PDF van encima, y sin ellos los botones de la guía no harían nada
  await reader.locator('.reader-page').last().scrollIntoViewIfNeeded();
  const link = reader.locator('.reader-page').last().getByRole('link').first();
  // Llevan a su página en la misma pestaña, y al volver atrás la guía sigue en esa hoja
  await expect(link).toHaveAttribute('href', /^\//);
  const to = await link.getAttribute('href');
  await link.click();
  await expect(page).toHaveURL(`${SITIO}${to}`);
  await expect(reader).toHaveCount(0);
  expect(page.context().pages()).toHaveLength(1);
  await page.goBack();
  await expect(link).toBeInViewport();
  await close.click();
  await expect(reader).toHaveCount(0);
});

test('el mapa del sitio y robots hablan del dominio de la página, y del panel no dicen nada', async ({ request }) => {
  const map = await (await request.get(`${SITIO}/sitemap.xml`)).text(), robots = await (await request.get(`${SITIO}/robots.txt`)).text();
  expect([...map.matchAll(/<loc>([^<]+)/g)].filter(([, url]) => !url!.startsWith(SITIO))).toEqual([]);
  expect(robots).toContain(`${SITIO}/sitemap.xml`);
  expect(map + robots).not.toMatch(/panel/i);
});

const DEL_PANEL = ['', '/consultas', '/aspirantes', '/referidos', '/productos', '/productos/nuevo', '/productos/revisar', '/categorias', '/categorias/nueva', '/carga', '/capacitaciones', '/sesiones', '/perfil', '/personas', '/personalizacion'];
test('todas las pantallas del panel', async ({ page }) => {
  test.setTimeout(120_000);
  await entrar(page);
  const [course] = await (await page.request.get(`${PANEL}/api/admin/training/courses`)).json();
  const editors = ['', '/nuevo-video', '/nueva-guia', ...course.lessons.map((l: { id: string }) => `/${l.id}`)].map((path) => `/capacitaciones/${course.id}${path}`);
  for (const path of [...DEL_PANEL, ...editors]) await sana(page, `${PANEL}/panel${path}`);
});

test('por dónde escribirnos: se abre encima, y tocar por fuera, Escape o seguir de largo solo la cierran', async ({ page, isMobile }) => {
  const here = SITIO + await lista(page);
  await page.goto(here);
  const sheet = page.locator('dialog.channels');
  const open = async () => {
    await (isMobile ? page.getByRole('navigation', { name: 'Navegación' }) : page.getByRole('banner')).getByRole('button', { name: 'Escríbenos' }).click();
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('li').first()).toBeVisible();
  };
  const channels = await page.locator('#contacto a[href*="wa.me"], #contacto a[href*="t.me"], #contacto a[href*="discord"]').count();
  // Con una sola línea no hay hoja: el botón ya es el enlace
  test.skip(channels < 2, 'una sola línea');
  await open();
  // Quien usa teclado ya está adentro
  await expect.poll(() => sheet.evaluate((box) => box.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await open();
  // Debajo del toque hay una ficha: no se abre
  const card = (await page.locator('#contenido li a[href^="/producto/"]').first().boundingBox())!;
  const at = isMobile ? { x: 200, y: 90 } : { x: card.x + 20, y: card.y + 20 };
  await (isMobile ? page.touchscreen.tap(at.x, at.y) : page.mouse.click(at.x, at.y));
  await expect(sheet).toBeHidden();
  await page.waitForTimeout(400);
  await expect(page).toHaveURL(here);
  // Y la página quedó como antes: se puede tocar
  await page.locator('#contenido li a[href^="/producto/"]').first().click();
  await expect(page).toHaveURL(/\/producto\//);
});
