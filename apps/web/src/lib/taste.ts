import { SECTIONS, USUAL, type Block, type Preferences, type Section, type SessionUser } from '@athenea/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from './api';
import { place } from './arrange';

export const ACCENT_NAMES: Record<Preferences['accent'], string> = { azul: 'Azul ATHENEA+', turquesa: 'Turquesa', indigo: 'Índigo', violeta: 'Violeta', fucsia: 'Fucsia', grafito: 'Grafito' };
export const BLOCK_NAMES: Record<Block, string> = { cifras: 'Cifras', grafico: 'Cómo va el negocio', consultas: 'Últimas consultas', pendientes: 'Por completar' };
export const SECTION_NAMES: Record<Section, string> = { soporte: 'Soporte', consultas: 'Consultas', aspirantes: 'Aspirantes', referidos: 'Referidos', productos: 'Productos', categorias: 'Categorías', carga: 'Carga masiva', capacitaciones: 'Capacitaciones', sesiones: 'Sesiones en línea' };
export const GROUPS: { label: string; sections: readonly Section[] }[] = [
  { label: 'Negocio', sections: SECTIONS.slice(0, 7) },
  { label: 'Contenido', sections: SECTIONS.slice(7) },
];

/** En el orden pedido y sin lo oculto. */
export const visible = <T extends string>(list: readonly T[], hidden: readonly T[]) => list.filter((x) => !hidden.includes(x));
/** Mueve una sección dentro de su grupo; las de los demás grupos no se tocan. */
export const moveSection = (menu: Section[], id: Section, before: Section | null) => GROUPS.flatMap(({ sections }) => { const own = menu.filter((s) => sections.includes(s)); return own.includes(id) ? place(own, id, before) as Section[] : own; });
/** Un paso arriba o abajo dentro de su lista. */
export function step<T extends string>(list: readonly T[], id: T, by: 1 | -1): T | null {
  const at = list.indexOf(id);
  return by === -1 ? list[Math.max(0, at - 1)]! : list[at + 2] ?? null;
}
export const flip = <T extends string>(list: readonly T[], id: T) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
export const isUsual = (p: Preferences) => (Object.keys(USUAL) as (keyof Preferences)[]).every((k) => String(k.endsWith('Hidden') ? [...(p[k] as string[])].sort() : p[k]) === String(USUAL[k]));
/** Las dos últimas del Resumen van lado a lado si quedan seguidas; si no, cada una ocupa todo el ancho. */
export const paired = (blocks: readonly Block[], block: Block) => (block === 'consultas' || block === 'pendientes') && Math.abs(blocks.indexOf('consultas') - blocks.indexOf('pendientes')) === 1 && blocks.includes('consultas') && blocks.includes('pendientes');

// ---------- Lo que se lleva puesto ----------
const KEY = 'athenea-gusto';
type Worn = Pick<Preferences, 'theme' | 'accent' | 'size'>;
/** Se ejecuta antes de pintar, en cada carga del panel: sin destello blanco en el tema oscuro. */
export const BOOT = `try{var g=JSON.parse(localStorage.getItem('${KEY}'));if(g){var d=document.documentElement.dataset;d.accent=g.accent;d.size=g.size;d.theme=g.theme==='auto'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):g.theme}}catch(e){}`;
/** El tema que de verdad se ve. */
export const shade = (theme: Preferences['theme']) => (theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme);
export function wear({ theme, accent, size }: Worn) {
  const { dataset } = document.documentElement;
  dataset.accent = accent; dataset.size = size;
  dataset.theme = shade(theme);
  try { localStorage.setItem(KEY, JSON.stringify({ theme, accent, size })); } catch { /* Sin almacenamiento solo se pierde el arranque sin destello */ }
}
export const worn = (): Worn | undefined => { try { return JSON.parse(localStorage.getItem(KEY)!) ?? undefined; } catch { return undefined; } };
/** Al salir hacia la página pública. */
export function undress() { const { dataset } = document.documentElement; delete dataset.accent; delete dataset.size; delete dataset.theme; }

// ---------- La cuenta ----------
export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => api<SessionUser>('/auth/me'), staleTime: 60_000, refetchOnWindowFocus: 'always' });
export const useTaste = (): Preferences => useMe().data?.preferences ?? USUAL;

let queue: Promise<unknown> = Promise.resolve(), latest: Preferences | undefined;
/** Se ve al instante y se guarda detrás, en orden: si llegan varios cambios seguidos, solo viaja el último. */
export function useChangeTaste() {
  const client = useQueryClient();
  return (change: Partial<Preferences>) => {
    const user = client.getQueryData<SessionUser>(['me']);
    if (!user) return;
    void client.cancelQueries({ queryKey: ['me'] });
    const next = latest = { ...user.preferences, ...change };
    client.setQueryData<SessionUser>(['me'], { ...user, preferences: next });
    queue = queue.then(async () => {
      if (latest !== next) return;
      try { await api('/auth/preferences', { method: 'PUT', body: next }); }
      catch (error) { toast.error((error as Error).message); if (latest === next) void client.invalidateQueries({ queryKey: ['me'] }); }
    });
  };
}
