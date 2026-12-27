import type { CategoryNode, CourseCard, CourseDetail, LessonContent, LiveSession, Page, ProductCard, ProductDetail } from '@athenea/contracts';
import { headers } from 'next/headers';
import type { Site } from './types';

const API = process.env.API_URL ?? 'http://127.0.0.1:4000';
const KEY = process.env.WEB_SERVER_KEY;
/** La versión va en cada pregunta para que Next guarde las respuestas aparte: en Vercel sobreviven a una publicación, y una web nueva no puede recibir la forma anterior. */
const HEADERS = { 'x-web-version': process.env.VERSION ?? '', ...(KEY ? { 'x-web-key': KEY } : {}) };

/** Más que esto no se hace esperar a nadie: o hay una versión guardada, o se dice que falló. */
const TIMEOUT_MS = 4_000;

/** null es 404. Cualquier otro fallo lanza: Next sigue sirviendo la última versión buena de la página. */
async function read<T>(path: string, init: RequestInit = { next: { revalidate: 300, tags: [path.split('/')[1]!] }, headers: HEADERS }): Promise<T | null> {
  const res = await fetch(`${API}${path}`, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) }).catch((cause) => { throw new Error(`La API no responde en ${API}. Debe estar encendida, también al compilar la web.`, { cause }); });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`La API respondió ${res.status} en ${path}`);
  return res.json() as Promise<T>;
}
async function must<T>(path: string): Promise<T> {
  const data = await read<T>(path);
  if (data === null) throw new Error(`Falta ${path} en la API`);
  return data;
}

export const getSite = () => must<Site>('/site');
export const getCategories = () => must<CategoryNode[]>('/catalog/categories');
export const getCourses = () => must<CourseCard[]>('/training/courses');
/** Las sesiones en línea del calendario, por fecha. Incluye las que acaban de pasar: quien las muestra filtra con la hora de quien mira. */
export const getLive = () => must<LiveSession[]>('/training/live');
export const getCourse = (slug: string) => read<CourseDetail>(`/training/courses/${encodeURIComponent(slug)}`);
/** El enlace del video se deja aparte: vence, y esta respuesta queda guardada. */
export const getLesson = async (id: string): Promise<Omit<LessonContent, 'videoUrl'> | null> => { const lesson = await read<LessonContent>(`/training/lessons/${encodeURIComponent(id)}`); return lesson && { id: lesson.id, body: lesson.body, documentUrl: lesson.documentUrl, resources: lesson.resources }; };
export const getProduct = (slug: string) => read<ProductDetail>(`/catalog/products/${encodeURIComponent(slug)}`);

export async function getProducts(params: URLSearchParams): Promise<Page<ProductCard> | null> {
  const path = `/catalog/products?${params}`;
  if (!params.has('q')) return read(path);
  // Una búsqueda no se guarda en la web, y cuenta contra el límite de quien busca
  const ip = (await headers()).get('x-forwarded-for');
  return read(path, { cache: 'no-store', ...(ip ? { headers: { 'x-forwarded-for': ip } } : {}) });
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
