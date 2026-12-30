'use client';
import { IconDownload, IconMinus, IconPlus, IconX } from '@tabler/icons-react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { siteButton } from './parts';

export interface Guide { doc: PDFDocumentProxy; ratio: number }
/** Lo que se lee en una hoja y a dónde lleva, con cada enlace en porcentajes de la hoja. */
interface Read { text: string; links: { url: string; left: string; top: string; width: string; height: string }[] }

/** Abre el PDF. "blocked": el archivo está en un sitio que no permite traerlo (Drive, por ejemplo). El lector solo se descarga si hay PDF. */
export function usePdf(url: string | null): Guide | 'loading' | 'blocked' {
  const [state, setState] = useState<Guide | 'loading' | 'blocked'>('loading');
  useEffect(() => {
    if (!url) return;
    let current = true, stop = () => {};
    (async () => {
      const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist/legacy/build/pdf.mjs');
      GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
      if (!current) return;
      const loading = getDocument({ url, verbosity: 0 });
      stop = () => { loading.destroy().catch(() => undefined); };
      const doc = await loading.promise;
      const { width, height } = (await doc.getPage(1)).getViewport({ scale: 1 });
      if (current) setState({ doc, ratio: width / height });
    })().catch(() => { if (current) setState('blocked'); });
    return () => { current = false; stop(); };
  }, [url]);
  return state;
}

/**
 * Una hoja. Se dibuja al acercarse y se suelta al alejarse: una guía larga no llena la memoria del celular.
 * `seed` es la misma hoja ya dibujada en otro lado: se copia de una vez, para que el paso no parpadee.
 */
export function Leaf({ guide, number, root, seed, zoom = 1, onRead }: { guide: Guide; number: number; root?: RefObject<HTMLElement | null>; seed?: RefObject<HTMLCanvasElement | null>; zoom?: number; onRead?: (read: Read) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ratio, setRatio] = useState(guide.ratio);
  const told = useRef(onRead);
  useLayoutEffect(() => { if (seed?.current?.width) copy(seed.current, canvas.current!); }, [seed]);
  useEffect(() => {
    const node = canvas.current!;
    let task: RenderTask | undefined, near = false;
    // Cancelar a medio dibujo puede fallar por dentro del lector: eso no debe tumbar la página
    const drop = () => { try { task?.cancel(); } catch { /* ya no importa */ } task = undefined; };
    const draw = async () => {
      const page = await guide.doc.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      setRatio(width / height);
      if (!near) return;
      // En celular el lector dibuja más grande de lo que se ve, para poder ampliar con los dedos
      const dense = node.clientWidth * window.devicePixelRatio;
      const viewport = page.getViewport({ scale: Math.min(2400, told.current ? Math.max(1200, dense) : dense) / width });
      const sheet = document.createElement('canvas');
      sheet.width = Math.floor(viewport.width); sheet.height = Math.floor(viewport.height);
      task = page.render({ canvas: sheet, viewport });
      await task.promise;
      if (!near) return;
      copy(sheet, node); node.dataset.drawn = '';
      if (!told.current) return;
      const [content, notes] = await Promise.all([page.getTextContent(), page.getAnnotations()]);
      const [x0, y0, x1, y1] = page.view as [number, number, number, number], share = (part: number, whole: number) => `${(part / whole) * 100}%`;
      told.current({
        text: content.items.map((item) => ('str' in item ? item.str : '')).join(' ').trim(),
        // `url` solo viene si es una dirección segura: el lector descarta las demás. En el PDF se mide desde abajo
        links: notes.filter((n) => n.subtype === 'Link' && n.url).map((n) => {
          const [left, bottom, right, top] = n.rect as [number, number, number, number];
          return { url: n.url as string, left: share(left - x0, x1 - x0), top: share(y1 - top, y1 - y0), width: share(right - left, x1 - x0), height: share(top - bottom, y1 - y0) };
        }),
      });
    };
    const watch = new IntersectionObserver(([entry]) => {
      if (entry!.isIntersecting === near) return;
      near = entry!.isIntersecting;
      // Cancelar un dibujo a medias rechaza su promesa: no es un error
      if (near) draw().catch(() => undefined);
      else { drop(); node.width = node.height = 0; }
    }, { root: root?.current ?? null, rootMargin: '1000px 0px' });
    watch.observe(node);
    return () => { near = false; watch.disconnect(); drop(); };
  }, [guide, number, root, zoom]);
  return <canvas ref={canvas} aria-hidden className="block w-full bg-white" style={{ aspectRatio: ratio }} />;
}
function copy(from: HTMLCanvasElement, to: HTMLCanvasElement) { to.width = from.width; to.height = from.height; to.getContext('2d')!.drawImage(from, 0, 0); }

/** Las primeras hojas de la guía, abiertas como un abanico. Mientras llegan, son papel en blanco. */
export function Fan({ guide, front }: { guide: Guide | null; front: RefObject<HTMLDivElement | null> }) {
  const count = Math.min(3, guide?.doc.numPages ?? 3);
  return (
    <div aria-hidden className="fan" data-count={count} style={{ '--ratio': guide?.ratio ?? 0.707 } as CSSProperties}>
      {Array.from({ length: count }, (_, i) => <div key={i} ref={i ? undefined : front} className="fan-leaf">{guide ? <Leaf guide={guide} number={i + 1} /> : null}</div>)}
    </div>
  );
}

/** Las guías llevan la dirección completa, para que también sirvan descargadas. Dentro del sitio sobra. */
const OURS = /^https:\/\/atheneaplus\.com(?=[/?#]|$)/;
/** La hoja en la que iba quien salió por un botón de la guía. 0 si no viene de ahí. */
export const leftAt = () => Number(/^#hoja-(\d+)$/.exec(location.hash)?.[1] ?? 0);

function Page({ guide, number, root, seed, zoom, seen }: { guide: Guide; number: number; root: RefObject<HTMLElement | null>; seed?: RefObject<HTMLCanvasElement | null>; zoom: number; seen: (n: number) => void }) {
  const item = useRef<HTMLLIElement>(null);
  const [{ text, links }, setRead] = useState<Read>({ text: '', links: [] });
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => { if (entry!.isIntersecting) seen(number); }, { root: root.current, rootMargin: '-45% 0px -55% 0px' });
    watch.observe(item.current!);
    return () => watch.disconnect();
  }, [number, root, seen]);
  return (
    <li ref={item} className="reader-page relative">
      <Leaf guide={guide} number={number} root={root} seed={seed} zoom={zoom} onRead={setRead} />
      {/* La hoja es un dibujo: sus enlaces van encima. Llevan a su página en la misma pestaña, y volver atrás regresa a esta hoja */}
      {links.map(({ url, ...box }) => <Link key={`${url}${box.top}`} href={url.replace(OURS, '').replace(/^(?=[?#]|$)/, '/')} onClick={() => history.replaceState(null, '', `#hoja-${number}`)} aria-label={`Abrir ${url.replace(/^https?:\/\//, '')}`} style={box} className="absolute rounded-lg transition-colors duration-200 hover:bg-brand/10" />)}
      <p className="sr-only">Página {number}. {text}</p>
    </li>
  );
}

const ZOOMS = [1, 1.35, 1.8];
const TOOL = 'grid size-11 shrink-0 place-items-center rounded-full text-white transition-colors duration-200 hover:bg-white/12 disabled:opacity-35 disabled:hover:bg-transparent';

/** La guía a pantalla completa. En computador, las hojas en miniatura quedan al lado; en celular se amplía con los dedos. */
export function Reader({ guide, title, start, seed, onClose, onEnd, children }: { guide: Guide; title: string; start: number; seed: RefObject<HTMLCanvasElement | null>; onClose: () => void; onEnd?: () => void; children?: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null), scroller = useRef<HTMLDivElement>(null), rail = useRef<HTMLOListElement>(null);
  const [page, setPage] = useState(start);
  const [level, setLevel] = useState(0);
  const pages = Array.from({ length: guide.doc.numPages }, (_, i) => i + 1), zoom = ZOOMS[level]!;
  const go = (n: number, behavior: ScrollBehavior = 'smooth') => { const box = scroller.current!, leaf = box.querySelectorAll<HTMLElement>('.reader-page')[n - 1]; if (leaf) box.scrollTo({ top: leaf.offsetTop - 24, behavior }); };
  // Cerrarlo antes de quitarlo devuelve el foco a donde estaba
  useLayoutEffect(() => { const box = dialog.current!; box.showModal(); scroller.current!.focus(); go(start, 'instant'); return () => box.close(); }, [start]);
  // La miniatura de la página que se lee siempre queda a la vista
  useEffect(() => { const list = rail.current, thumb = list?.children[page - 1] as HTMLElement | undefined; if (list && thumb) list.scrollTo({ top: thumb.offsetTop - list.clientHeight / 2 + thumb.clientHeight / 2, behavior: 'smooth' }); }, [page]);
  const end = page === pages.length;
  useEffect(() => { if (end) onEnd?.(); }, [end, onEnd]);
  const download = async () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([(await guide.doc.getData()) as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }));
    link.download = `${title}.pdf`; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  };
  return (
    <dialog ref={dialog} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClose={() => { if (dialog.current) onClose(); }} onKeyDown={(e) => { const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (step) { e.preventDefault(); go(page + step); } }} className="reader bg-night text-white">
      <header className="flex h-16 items-center gap-1 border-b border-white/12 pr-2.5 pl-5 md:pr-5 md:pl-8">
        <p className="mr-auto min-w-0 truncate font-display text-item">{title}</p>
        <p className="tnum mx-2 shrink-0 text-mist md:mx-4" aria-live="polite"><span className="sr-only">Página </span>{page} de {pages.length}</p>
        <button type="button" onClick={() => setLevel(level - 1)} disabled={!level} aria-label="Reducir" className={`${TOOL} max-lg:hidden`}><IconMinus size={24} aria-hidden /></button>
        <button type="button" onClick={() => setLevel(level + 1)} disabled={level === ZOOMS.length - 1} aria-label="Ampliar" className={`${TOOL} max-lg:hidden`}><IconPlus size={24} aria-hidden /></button>
        <button type="button" onClick={download} aria-label="Descargar la guía" className={TOOL}><IconDownload size={24} aria-hidden /></button>
        <button type="button" onClick={onClose} aria-label="Cerrar la guía" className={`${TOOL} bg-white/12 hover:bg-white/22 md:ml-2`}><IconX size={24} aria-hidden /></button>
      </header>
      <div className="flex min-h-0">
        {pages.length > 1 ? (
          <ol ref={rail} aria-label="Ir a una página" className="reader-rail relative w-44 shrink-0 space-y-4 overflow-y-auto px-9 py-6 max-lg:hidden">
            {pages.map((n) => <li key={n}><button type="button" onClick={() => go(n)} aria-label={`Página ${n}`} aria-current={n === page ? 'page' : undefined} className="reader-thumb block w-full overflow-hidden rounded-md"><Leaf guide={guide} number={n} root={rail} /></button></li>)}
          </ol>
        ) : null}
        <div ref={scroller} tabIndex={0} aria-label="Hojas de la guía" role="region" className="reader-pages relative min-w-0 bg-night-up flex-1 overflow-auto outline-none">
          <ol aria-label="Páginas de la guía" style={{ '--zoom': zoom, '--ratio': guide.ratio } as CSSProperties}>{pages.map((n) => <Page key={n} guide={guide} number={n} root={scroller} seed={n === 1 ? seed : undefined} zoom={zoom} seen={setPage} />)}</ol>
          <div className="flex flex-col items-center gap-4 px-6 pt-10 pb-16 text-center">{children}<button type="button" onClick={onClose} className={siteButton('outline-dark')}>Cerrar la guía</button></div>
        </div>
      </div>
    </dialog>
  );
}
