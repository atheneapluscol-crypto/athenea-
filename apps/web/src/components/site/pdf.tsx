'use client';
import { IconArrowUpRight } from '@tabler/icons-react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { useEffect, useRef, useState } from 'react';
import { siteButton } from './parts';
import { Sheet } from './sheet';

/** Una hoja. Se dibuja al acercarse y se suelta al alejarse: una guía larga no llena la memoria del celular. */
function Page({ doc, number, first }: { doc: PDFDocumentProxy; number: number; first: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ratio, setRatio] = useState(first);
  const [text, setText] = useState('');
  useEffect(() => {
    const node = canvas.current!;
    let task: RenderTask | undefined, near = false;
    // Cancelar a medio dibujo puede fallar por dentro del lector: eso no debe tumbar la página
    const drop = () => { try { task?.cancel(); } catch { /* ya no importa */ } task = undefined; };
    const draw = async () => {
      const page = await doc.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      setRatio(width / height);
      if (!near) return;
      // En celular se dibuja más grande de lo que se ve, para poder ampliar con los dedos y leer
      const pixels = node.clientWidth < 600 ? 1200 : Math.min(1600, node.clientWidth * window.devicePixelRatio);
      const viewport = page.getViewport({ scale: pixels / width });
      node.width = Math.floor(viewport.width); node.height = Math.floor(viewport.height);
      task = page.render({ canvas: node, viewport });
      await task.promise;
      const { items } = await page.getTextContent();
      setText(items.map((item) => ('str' in item ? item.str : '')).join(' ').trim());
    };
    const watch = new IntersectionObserver(([entry]) => {
      if (entry!.isIntersecting === near) return;
      near = entry!.isIntersecting;
      // Cancelar un dibujo a medias rechaza su promesa: no es un error
      if (near) draw().catch(() => undefined);
      else { drop(); node.width = node.height = 0; }
    }, { rootMargin: '1000px 0px' });
    watch.observe(node);
    return () => { near = false; watch.disconnect(); drop(); };
  }, [doc, number]);
  return (
    <li>
      <canvas ref={canvas} aria-hidden className="block w-full rounded-xl border border-line bg-white" style={{ aspectRatio: ratio }} />
      <p className="sr-only">Página {number}. {text}</p>
    </li>
  );
}

/**
 * La guía se lee aquí mismo, también en celular. Si el archivo está en un sitio que no permite traerlo
 * (Drive, por ejemplo), se ofrece abrirlo aparte. El lector se descarga solo cuando hay un PDF que mostrar.
 */
export function Pdf({ url }: { url: string }) {
  const [state, setState] = useState<{ doc: PDFDocumentProxy; first: number } | 'loading' | 'blocked'>('loading');
  useEffect(() => {
    let current = true, stop = () => {};
    (async () => {
      const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist/legacy/build/pdf.mjs');
      GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
      if (!current) return;
      const loading = getDocument({ url });
      stop = () => { loading.destroy().catch(() => undefined); };
      const doc = await loading.promise;
      const { width, height } = (await doc.getPage(1)).getViewport({ scale: 1 });
      if (current) setState({ doc, first: width / height });
    })().catch(() => { if (current) setState('blocked'); });
    return () => { current = false; stop(); };
  }, [url]);

  if (state === 'loading') return <div role="status" aria-label="Abriendo la guía" className="aspect-[4/3] animate-pulse rounded-xl bg-ice" />;
  if (state === 'blocked') {
    return (
      <div className="relative flex min-h-60 flex-col items-start justify-center overflow-hidden rounded-2xl bg-ice p-6 sm:p-9">
        <p className="max-w-[18ch] font-display text-xl leading-snug font-medium tracking-[-0.015em] text-ink max-sm:max-w-[11ch]">Esta guía se abre en otra pestaña</p>
        <a href={url} target="_blank" rel="noopener" className={siteButton('ink', 'mt-5')}>Abrir la guía<IconArrowUpRight size={19} aria-hidden /></a>
        <Sheet className="absolute -right-4 -bottom-10 w-40 drop-shadow-[0_10px_18px_rgb(12_48_104/0.18)] sm:right-10 sm:w-48" />
      </div>
    );
  }
  return <ol aria-label="Páginas de la guía" className="space-y-4 md:space-y-6">{Array.from({ length: state.doc.numPages }, (_, i) => <Page key={i} doc={state.doc} number={i + 1} first={state.first} />)}</ol>;
}
