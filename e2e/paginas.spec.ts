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

/** La página del primer video publicado. Con `open`, uno que se ve sin haberse unido: los demás esperan al código de la página para saber quién mira. */
async function video(page: Page, open = false) {
  interface Course { slug: string; initial: boolean; lessons: { id: string; kind: string }[] }
  const courses: Course[] = await (await page.request.get(`${SITIO}/api/training/courses`)).json();
  const [found] = courses.filter((c) => !open || c.initial).flatMap((c) => c.lessons.filter((l) => l.kind === 'video').map((l) => `/capacitaciones/${c.slug}/${l.id}`));
  test.skip(!found, 'no hay videos publicados');
  return found!;
}

test('un video se abre con un solo botón: en celular es su imagen, en computador va junto al título', async ({ page, isMobile }) => {
  const found = await video(page);
  await distribuidor(page);
  await page.goto(SITIO + found);
  const button = page.getByRole('button', { name: 'Ver el video' }), image = page.locator('.stage-video');
  await expect(button).toHaveCount(1);
  await expect(isMobile ? image.getByRole('button') : page.locator('.stage-text').getByRole('button')).toBeVisible();
  await button.click();
  await expect(image.locator('iframe')).toBeVisible();
  await expect(button).toHaveCount(0);
});

test('un video tocado antes de que la página termine de cargar se abre igual', async ({ page }) => {
  await distribuidor(page);
  const found = await video(page, true);
  // El código de la página no llega hasta después del toque
  let arrive = () => {};
  const tapped = new Promise<void>((done) => { arrive = done; });
  await page.route(/\/_next\/static\/.*\.js/, async (route) => { await tapped; await route.continue(); });
  await page.goto(SITIO + found, { waitUntil: 'commit' });
  await page.getByRole('button', { name: 'Ver el video' }).click();
  await expect(page.locator('.stage-video iframe')).toHaveCount(0);
  arrive();
  await expect(page.locator('.stage-video iframe')).toBeVisible();
});

test('mientras se ve un video, lo que se dice va debajo: sigue sola la frase que suena y lleva a la que se toca', async ({ page }) => {
  // Las frases son las que entrega la API: las de la demo, o las que se escribieron en el panel en `capacitaciones.spec.ts`
  const found = await video(page), lesson = await page.request.get(`${SITIO}/api/training/lessons/${found.split('/').at(-1)}`), { transcript: said }: { transcript: { at: number; text: string }[] } = await lesson.json();
  expect(said.length, 'frases del primer video').toBeGreaterThanOrEqual(40);
  // Solo el reproductor es de mentira, porque no es de este proyecto. Habla como el de Bunny: mientras carga no oye; después avisa por dónde va, y obedece cuando le piden otro momento
  const player = `<script>const tell = (seconds) => parent.postMessage(JSON.stringify({ context: 'player.js', event: 'timeupdate', value: { seconds, duration: 9999 } }), '*');
    let playing = false; window.went = []; window.go = tell; window.start = () => { playing = true; tell(0.2); };
    addEventListener('message', ({ data }) => { const m = JSON.parse(data); if (playing && m.method === 'setCurrentTime') { went.push(m.value); tell(m.value + 0.1); } });</script>`;
  for (const host of ['iframe.mediadelivery.net', 'www.youtube-nocookie.com']) await page.route(`https://${host}/**`, (route) => route.fulfill({ contentType: 'text/html', body: player }));
  await distribuidor(page);
  await page.goto(SITIO + found);
  await expect(page.getByRole('heading', { name: 'Transcripción' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver el video' }).click();
  const box = page.getByRole('region', { name: 'Transcripción' }), now = box.locator('[aria-current]'), line = (i: number) => box.getByRole('listitem').nth(i).getByRole('button');
  const inside = async <T,>(run: string) => (await (await page.locator('.stage-video iframe').elementHandle())!.contentFrame())!.evaluate(run) as Promise<T>;
  const still = () => box.getByRole('list').evaluate((list) => new Promise<void>((done) => { let top = -1; const look = () => { if (list.scrollTop === top) done(); else { top = list.scrollTop; setTimeout(look, 150); } }; look(); }));
  const sounds = async (i: number) => { await expect(line(i)).toHaveAttribute('aria-current', 'true'); await expect(now).toHaveCount(1); };
  await expect(box.getByRole('listitem')).toHaveCount(said.length);
  await expect(line(30)).toContainText(said[30]!.text);
  // Tocada mientras el video carga, va a ese momento apenas arranca
  await line(2).dispatchEvent('click');
  await inside('start()');
  await expect.poll(() => inside('went')).toEqual([said[2]!.at]);
  await sounds(2);
  // Los dos caben a la vez en la pantalla
  await expect(page.locator('.stage-video iframe')).toBeInViewport({ ratio: 0.99 });
  await expect(now).toBeInViewport({ ratio: 0.99 });
  const y = await page.evaluate(() => scrollY);
  await still();
  await inside(`go(${said[30]!.at + 0.2})`);
  await sounds(30);
  await expect(now).toBeInViewport({ ratio: 0.99 });
  // Se mueve la lista, no la página
  expect(await page.evaluate(() => scrollY)).toBe(y);
  // Se toca lo que ya se ve quieto. Si no, el navegador de la prueba corre la página para alcanzar la frase, y el clic cae en el video
  await still();
  await line(31).click();
  await sounds(31);
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  await sounds(32);
  // Quien la mueve para leer otra parte no la pierde; al rato, si el video sigue, vuelve a la frase que suena. El rato son seis segundos de verdad
  await box.getByRole('list').hover(); await page.mouse.wheel(0, -900);
  await inside(`go(${said[33]!.at + 0.2})`);
  await sounds(33);
  await page.waitForTimeout(1000);
  await expect(now).not.toBeInViewport();
  await page.waitForTimeout(5500);
  await expect(now).not.toBeInViewport();
  await inside(`go(${said[33]!.at + 1})`);
  await expect(now).toBeInViewport({ ratio: 0.99 });
  // Con el teclado es una sola parada: desde cualquier frase, Tab sale de la lista
  await line(33).focus(); await page.keyboard.press('ArrowUp');
  await expect(line(32)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(box.locator(':focus')).toHaveCount(0);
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

test('la invitación a unirse va justo después de la portada, también para quien ya hace parte: puede registrar a alguien más', async ({ page, browser }) => {
  await page.goto(SITIO);
  await expect(page.locator('#contenido h2').first()).toHaveText('Empieza a vender con ATHENEA+');
  await expect(page.locator('#contenido h2:visible').nth(1)).toHaveText('¿Qué quieres vender?');
  // Sin los guiones de la página, que son los que tardan: lo que se ve es lo primero que se pintó
  const member = await (await browser.newContext()).newPage();
  await distribuidor(member);
  await member.route('**/_next/static/**/*.js', (route) => route.abort());
  await member.goto(SITIO);
  await expect(member.getByRole('heading', { name: '¿Qué quieres vender?' })).toBeVisible();
  await expect(member.getByRole('heading', { name: 'Empieza a vender con ATHENEA+' })).toBeVisible();
  await expect(member.locator('.members')).toHaveCSS('display', 'block');
  await expect(page.locator('.members')).toHaveCSS('display', 'none');
  await member.context().close();
});

test('cada gestión lleva a lo suyo: formularios y el chat, y los referidos están aparte', async ({ page }) => {
  await page.goto(SITIO);
  const to = (name: string) => page.locator('#gestiones').getByRole('link', { name });
  await expect(to('Digitación de venta')).toHaveAttribute('href', /^https:\/\/docs\.google\.com\/forms\//);
  await expect(to('Validación financiera')).toHaveAttribute('href', /^https:\/\/forms\.gle\//);
  // Esta se pide por el chat de la página, con el mensaje ya puesto
  await page.locator('#gestiones').getByRole('button', { name: 'Solicitud de publicidad' }).click();
  const chat = page.getByRole('dialog', { name: 'Soporte ATHENEA+' });
  await expect(chat).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(chat).toBeHidden();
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

test('el calendario de las sesiones en línea está siempre: sin ninguna programada, dice que pronto se anuncia', async ({ page }) => {
  await distribuidor(page);
  const bad = quejas(page), block = page.locator('#sesiones');
  await page.goto(`${SITIO}/capacitaciones`);
  await expect(block.getByRole('table')).toBeVisible();
  // Años después ya pasaron todas las que haya
  await page.clock.setFixedTime('2031-03-12T15:00:00-05:00');
  await page.reload();
  await expect(block.getByText('Marzo 2031')).toBeVisible();
  await expect(block.locator('[aria-current="date"]')).toHaveText('12');
  await expect(block.getByRole('heading', { name: 'Pronto anunciamos la próxima' })).toBeVisible();
  await expect(block.getByText('Preguntar por la próxima')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  expect(bad).toEqual([]);
});

test('una capacitación con su video y sus guías', async ({ page }) => {
  const [course] = await (await page.request.get(`${SITIO}/api/training/courses`)).json();
  for (const path of ['', ...course.lessons.map((l: { id: string }) => `/${l.id}`)]) await sana(page, `${SITIO}/capacitaciones/${course.slug}${path}`);
});

test('las guías interactivas se recorren completas, y su PDF baja', async ({ page }) => {
  test.setTimeout(120_000);
  const courses: { slug: string; lessons: { id: string; title: string; kind: string; guide: string | null }[] }[] = await (await page.request.get(`${SITIO}/api/training/courses`)).json();
  const guides = courses.flatMap((c) => c.lessons.filter((l) => l.guide).map((l) => ({ ...l, path: `/capacitaciones/${c.slug}/${l.id}` })));
  test.skip(!guides.length, 'No hay guías interactivas publicadas');
  await page.addInitScript(() => localStorage.setItem('athenea-registro', '1'));
  const guide = page.locator('.guide'), fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  for (const { path } of guides) {
    await page.goto(`${SITIO}${path}`);
    await page.getByRole('button', { name: 'Empezar', exact: true }).click();
    const last = await guide.getByRole('list', { name: 'Pasos' }).getByRole('button').count();
    for (let at = 1; at < last; at++) {
      await expect(page).toHaveURL(new RegExp(`#paso-${at}$`));
      await fits();
      await guide.getByRole('button', { name: at === last - 1 ? 'Terminar' : 'Siguiente', exact: true }).click();
    }
    const file = await page.request.get(`${SITIO}${await guide.getByRole('link', { name: 'Descargar en PDF' }).getAttribute('href')}`);
    expect([file.status(), file.headers()['content-type']]).toEqual([200, 'application/pdf']);
    await fits();
  }
});

test('una guía se usa: arma el mensaje, responde al cliente y vuelve al paso donde iba', async ({ page }) => {
  const courses: { slug: string; lessons: { id: string; guide: string | null }[] }[] = await (await page.request.get(`${SITIO}/api/training/courses`)).json();
  const [path] = courses.flatMap((c) => c.lessons.filter((l) => l.guide === 'telecomunicaciones').map((l) => `/capacitaciones/${c.slug}/${l.id}`));
  test.skip(!path, 'La guía de telecomunicaciones no está publicada');
  await page.addInitScript(() => localStorage.setItem('athenea-registro', '1'));
  await page.goto(`${SITIO}${path}#paso-1`);
  // Lo que falta se señala en su casilla, y el mensaje va tomando lo que se escribe
  await page.getByRole('button', { name: 'Enviar a soporte' }).click();
  await expect(page.getByRole('textbox', { name: 'Dirección' })).toBeFocused();
  for (const [name, value] of [['Dirección', 'Calle 1 # 2-3'], ['Barrio', 'Centro'], ['Ciudad', 'Cali']] as const) await page.getByRole('textbox', { name }).fill(value);
  await page.getByRole('button', { name: '3', exact: true }).click();
  await page.getByRole('button', { name: 'Hogar' }).click();
  await expect(page.getByText('Calle 1 # 2-3, barrio Centro, Cali.')).toContainText('Estrato 3, para hogar.');
  // Al ver el video y volver atrás, la guía sigue en ese paso
  await page.getByRole('link', { name: 'Verlo en el video' }).click();
  await expect(page).toHaveURL(/#t=\d+$/);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Consulta la cobertura' })).toBeVisible();

  await page.getByRole('button', { name: /^Paso \d+: Te escribe un cliente$/ }).click();
  await page.getByRole('button', { name: 'Mañana mismo, tranquilo.' }).click();
  await expect(page.getByText('Prueba con la otra.')).toBeVisible();
  await page.getByRole('button', { name: /El día lo confirma el operador/ }).click();
  await page.getByRole('button', { name: 'Otro cliente' }).click();
  await expect(page.getByText('Cliente 2 de 3')).toBeVisible();
  await page.getByRole('button', { name: 'Salir de la guía' }).click();
  await expect(page.getByRole('button', { name: 'Empezar', exact: true })).toBeVisible();
});

test('una guía en PDF se lee completa y se puede cerrar', async ({ page }) => {
  const courses: { slug: string; lessons: { id: string; title: string; kind: string; hasDocument: boolean; guide: string | null }[] }[] = await (await page.request.get(`${SITIO}/api/training/courses`)).json();
  // La del título más largo, que es la que se podría salir de la pantalla
  const [guide] = courses.flatMap((c) => c.lessons.filter((l) => l.kind === 'guide' && l.hasDocument && !l.guide).map((l) => ({ ...l, slug: c.slug }))).sort((a, b) => b.title.length - a.title.length);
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

test('el pie cierra cada página: pregunta con su botón, lo que falta se nombra una vez y todo enlace abre', async ({ page }) => {
  await page.goto(`${SITIO}/terminos`);
  const foot = page.locator('#contacto');
  await expect(foot.getByText(/Muy pronto/)).toHaveCount(1);
  const own = await foot.locator('a[href^="/"]').evaluateAll((all) => all.map((a) => a.getAttribute('href')!.split('#')[0]!));
  for (const path of new Set(own)) expect((await page.request.get(SITIO + path)).status(), path).toBe(200);
  for (const link of await foot.locator('a[target="_blank"]').all()) await expect(link).toHaveAttribute('href', /^https:\/\//);
  await foot.getByRole('button', { name: 'Preguntar por chat' }).click();
  await expect(page.getByRole('dialog', { name: 'Soporte ATHENEA+' })).toBeVisible();
});

test('el botón del chat está siempre abajo a la derecha, no tapa nada al llegar al final, y en Soporte no sale', async ({ page }) => {
  const button = page.getByRole('button', { name: 'Abrir el chat' }), chat = page.getByRole('dialog', { name: 'Soporte ATHENEA+' });
  for (const path of ['/', '/catalogo', '/unirme', '/terminos']) {
    await page.goto(SITIO + path);
    const at = (await button.boundingBox())!, { width, height } = page.viewportSize()!;
    expect(at.x + at.width, path).toBeGreaterThan(width - 30);
    expect(at.y + at.height, path).toBeGreaterThan(height - 90);
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    expect((await button.boundingBox())!, path).toEqual(at);
    const under = await button.evaluate((el) => { const r = el.getBoundingClientRect(); return [...document.querySelectorAll('#contacto :is(a, button, p, li)')].filter((x) => { const range = document.createRange(); range.selectNodeContents(x); const q = range.getBoundingClientRect(); return q.width && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; }).map((x) => x.textContent); });
    expect(under, path).toEqual([]);
  }
  await button.click();
  await expect(chat).toBeVisible();
  await expect(button).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(chat).toBeHidden();
  await expect(button).toBeFocused();
  await page.goto(`${SITIO}/soporte`);
  await expect(page.getByRole('heading', { name: 'Entra a tu conversación' })).toBeVisible();
  await expect(button).toHaveCount(0);
});
