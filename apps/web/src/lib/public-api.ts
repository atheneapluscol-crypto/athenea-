import { catalogTag } from '@athenea/contracts';
import { ownImage } from '@athenea/contracts/images';
import type { CategoryNode, CourseCard, CourseDetail, LessonContent, LiveSession, Page, ProductCard, ProductDetail } from '@athenea/contracts';
import { headers } from 'next/headers';
import type { Site } from './types';

const API = process.env.API_URL ?? 'http://127.0.0.1:4000';
const KEY = process.env.WEB_SERVER_KEY;
/** La versión va en cada pregunta para que Next guarde las respuestas aparte: una web nueva no puede recibir la forma anterior. */
const HEADERS = { 'x-web-version': process.env.VERSION ?? '', ...(KEY ? { 'x-web-key': KEY } : {}) };

/** Más que esto no se hace esperar a nadie: o hay una versión guardada, o se dice que falló. */
const TIMEOUT_MS = 4_000;

/** null es 404. Cualquier otro fallo lanza: Next sigue sirviendo la última versión buena de la página. */
async function read<T>(path: string, tags: string[] = [], init: RequestInit = { next: { revalidate: 21_600, tags: [path.split('/')[1]!, ...tags] }, headers: HEADERS }): Promise<T | null> {
  const signal = AbortSignal.timeout(TIMEOUT_MS), ask = () => fetch(`${API}${path}`, { ...init, signal });
  // Una copia de la API que se apaga corta lo que tenía a medias: se pregunta otra vez, y contesta la otra
  const res = await ask().catch((error) => { if (signal.aborted) throw error; return ask(); }).catch((cause) => { throw new Error(`La API no responde en ${API}. Debe estar encendida, también al compilar la web.`, { cause }); });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`La API respondió ${res.status} en ${path}`);
  return res.json() as Promise<T>;
}
async function must<T>(path: string, tags?: string[]): Promise<T> {
  const data = await read<T>(path, tags);
  if (data === null) throw new Error(`Falta ${path} en la API`);
  return data;
}

export const getSite = () => must<Site>('/site');
export const getCategories = () => must<CategoryNode[]>('/catalog/categories', [catalogTag.tree]);
/** Las direcciones de todas las fichas, por tandas de 10.000. */
export const getSlugs = (part: number) => must<string[]>(`/catalog/slugs/${part}`, [catalogTag.tree]);
export const getCourses = () => must<CourseCard[]>('/training/courses');
/** Las sesiones en línea del calendario, por fecha. Incluye las que acaban de pasar: quien las muestra filtra con la hora de quien mira. */
export const getLive = () => must<LiveSession[]>('/training/live');
export const getCourse = (slug: string) => read<CourseDetail>(`/training/courses/${encodeURIComponent(slug)}`);
/** El enlace del video se deja aparte: vence, y esta respuesta queda guardada. */
export const getLesson = async (id: string): Promise<Omit<LessonContent, 'videoUrl'> | null> => { const lesson = await read<LessonContent>(`/training/lessons/${encodeURIComponent(id)}`); return lesson && { id: lesson.id, body: lesson.body, documentUrl: lesson.documentUrl, resources: lesson.resources }; };
/** Lo que no puede ser una ficha no se pregunta. */
export const getProduct = async (slug: string) => (/^[a-z0-9-]{1,200}$/.test(slug) ? read<ProductDetail>(`/catalog/products/${slug}`, [catalogTag.product(slug)]) : null);
/** Las primeras de una categoría, para acompañar una ficha. */
export const getRelated = async (category: string) => (await read<Page<ProductCard>>(`/catalog/products?category=${category}&pageSize=5&page=1&sort=default`, [catalogTag.list(category)]))?.items ?? [];

/** La foto en 150 bytes, para escribirla en la página: se ve borrosa desde el primer instante. Si no se consigue, queda su color. */
export async function getMini(url: string): Promise<string | undefined> {
  const own = ownImage(url);
  const res = own && await fetch(API + new URL(own.mini).pathname, { cache: 'force-cache', headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => undefined);
  return res?.ok ? `data:image/webp;base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}` : undefined;
}

export async function getProducts(params: URLSearchParams): Promise<Page<ProductCard> | null> {
  const path = `/catalog/products?${params}`;
  if (!params.has('q')) return read(path, [catalogTag.list(params.get('category') ?? ''), catalogTag.tree]);
  // Una búsqueda no se guarda en la web, y cuenta contra el límite de quien busca
  const ip = (await headers()).get('x-forwarded-for');
  return read(path, [], { cache: 'no-store', ...(ip ? { headers: { 'x-forwarded-for': ip } } : {}) });
}

/** Líneas con algo que vender. El centro de gestiones no es algo que se venda: si tiene su sección, no va aquí. */
export const sellable = (tree: CategoryNode[], hasTools: boolean) => tree.filter((c) => c.productCount > 0 && !(hasTools && c.slug === 'centro-de-gestiones'));

export function findCategory(tree: CategoryNode[], slug: string, trail: CategoryNode[] = []): CategoryNode[] | null {
  for (const node of tree) {
    const path = [...trail, node];
    if (node.slug === slug) return path;
    const found = findCategory(node.children, slug, path);
    if (found) return found;
  }
  return null;
}
