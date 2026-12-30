'use client';
import { IconDownload, IconShare2, IconSquareRoundedPlus, IconWifiOff, IconX } from '@tabler/icons-react';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { isApp, isApple, isInside, splash } from '@/lib/app';
import { hide, leaving, onlyCloses, show } from '@/lib/sheet';

/** Lo que quien la instala debe poder abrir sin internet, aunque no haya entrado todavía. */
const ALWAYS = ['/', '/catalogo', '/capacitaciones', '/referidos'];
const network = (heard: () => void) => { addEventListener('online', heard); addEventListener('offline', heard); return () => { removeEventListener('online', heard); removeEventListener('offline', heard); }; };

/** Enciende `sw.js` y, sin internet, lo dice. */
export function AppShell() {
  const path = usePathname(), seen = useRef(0);
  const online = useSyncExternalStore(network, () => navigator.onLine, () => true);
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    // Al final: primero la página
    const start = () => { void navigator.serviceWorker.register('/sw.js').catch(() => undefined); if (isApple(navigator.userAgent, navigator.maxTouchPoints)) void splash().catch(() => undefined); };
    const wait = setTimeout(() => { if (document.readyState === 'complete') start(); else addEventListener('load', start, { once: true }); }, 1000);
    return () => { clearTimeout(wait); removeEventListener('load', start); };
  }, []);
  // Instalada, lo que se visita queda para cuando no haya internet. `sw.js` guarda las últimas 60: las de siempre se renuevan antes de quedar de últimas
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !isApp() || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const pages = [...(seen.current % 40 ? [] : ALWAYS), path + location.search];
    const wait = setTimeout(() => { seen.current++; void navigator.serviceWorker.ready.then((sw) => sw.active?.postMessage({ keep: pages })); }, 2500);
    return () => clearTimeout(wait);
  }, [path]);
  return <p role="status" data-on={!online} className="offline pointer-events-none fixed inset-x-0 bottom-(--tabs) z-20 mx-auto mb-3 flex w-fit items-center gap-2 rounded-full bg-ink py-2.5 pr-5 pl-4 text-sm font-medium text-white">{online ? null : <><IconWifiOff size={20} aria-hidden className="text-cyan" />Sin internet: ves lo último guardado</>}</p>;
}

const STEP = 'flex items-center gap-4 px-3 py-3 text-ink';
/** En celular, para tener la página en la pantalla de inicio. Solo sale donde se puede y si todavía no está. */
export function Install() {
  const [how, setHow] = useState<'ask' | 'steps'>(), [inside, setInside] = useState(false), sheet = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (isApp()) return;
    const ready = () => setHow('ask'), done = () => setHow(undefined);
    if (window.instalar) ready();
    else if (isApple(navigator.userAgent, navigator.maxTouchPoints)) { setInside(isInside(navigator.userAgent)); setHow('steps'); }
    addEventListener('instalable', ready); addEventListener('appinstalled', done);
    return () => { removeEventListener('instalable', ready); removeEventListener('appinstalled', done); };
  }, []);
  useEffect(() => (how === 'steps' ? onlyCloses(sheet.current!) : undefined), [how]);
  if (!how) return null;
  const install = async () => {
    if (how === 'steps') { show(sheet.current!); return; }
    // El aviso sirve una sola vez; si la persona dice que no, el navegador da otro más adelante
    const once = window.instalar;
    window.instalar = null; setHow(undefined);
    await once?.prompt();
  };
  const close = () => hide(sheet.current!);
  return (
    <>
      <button type="button" onClick={() => void install()} className="install ml-auto inline-flex h-10 items-center gap-2 rounded-full border border-white/25 pr-4 pl-3 text-sm font-medium text-white transition-colors duration-200 active:bg-white/12 lg:hidden"><IconDownload size={20} aria-hidden className="text-cyan" />Instalar app</button>
      {how === 'steps' ? (
        <dialog ref={sheet} popover="auto" aria-label="Instalar ATHENEA+" onBlur={leaving} onClick={(e) => { if (e.target === e.currentTarget) close(); }} className="channels bg-white text-text">
          <div className="px-3 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between gap-4 pl-3">
              <p className="font-display text-item text-ink">Ten ATHENEA+ en tu celular</p>
              <button type="button" onClick={close} aria-label="Cerrar" className="grid size-11 shrink-0 place-items-center rounded-full text-ink active:bg-ice"><IconX size={24} aria-hidden /></button>
            </div>
            <ol className="mt-3 divide-y divide-line">
              {inside ? <li className={STEP}><IconDownload size={24} aria-hidden className="shrink-0 text-brand" /><span>Abre esta página en <strong className="font-medium">Safari</strong>. Desde aquí no se puede.</span></li> : null}
              <li className={STEP}><IconShare2 size={24} aria-hidden className="shrink-0 text-brand" /><span>Toca <strong className="font-medium">Compartir</strong>. En algunos iPhone está dentro de los tres puntos.</span></li>
              <li className={STEP}><IconSquareRoundedPlus size={24} aria-hidden className="shrink-0 text-brand" /><span>Elige <strong className="font-medium">Agregar a inicio</strong> y confirma.</span></li>
            </ol>
          </div>
        </dialog>
      ) : null}
    </>
  );
}
