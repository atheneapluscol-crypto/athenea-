'use client';
import { IconPhotoMinus, IconPhotoPlus } from '@tabler/icons-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { MAX_ZOOM, centered, cut, fit, placed, side, type Crop } from '@/lib/crop';
import { Button, Dialog } from './ui';

/** Acomodar la foto: se arrastra y se acerca hasta que quede bien en el cuadro. */
export function PhotoCrop({ image, saving, onClose, onSave }: { image: HTMLImageElement; saving: boolean; onClose: () => void; onSave: (jpg: string) => void }) {
  const { naturalWidth: w, naturalHeight: h } = image, box = useRef<HTMLDivElement>(null), grab = useRef<{ x: number; y: number; from: Crop }>(undefined);
  const [crop, setCrop] = useState(() => centered(w, h));
  const change = (next: Partial<Crop>) => setCrop((c) => fit(w, h, { ...c, ...next }));
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], by = side(w, h, crop.zoom) / 20;
    if (to) { e.preventDefault(); change({ x: crop.x + to[0]! * by, y: crop.y + to[1]! * by }); }
  };
  useEffect(() => {
    const el = box.current!, wheel = (e: WheelEvent) => { e.preventDefault(); setCrop((c) => fit(w, h, { ...c, zoom: c.zoom * (1 - e.deltaY * 0.0015) })); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [w, h]);
  return (
    <Dialog open title="Acomoda tu foto" onClose={onClose} actions={<><Button variant="ghost" onClick={onClose}>Cancelar</Button><Button variant="primary" loading={saving} onClick={() => onSave(cut(image, crop))}>Usar esta foto</Button></>}>
      <div ref={box} role="group" tabIndex={0} aria-label="Foto. Muévela con las flechas" onKeyDown={keys}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); grab.current = { x: e.clientX, y: e.clientY, from: crop }; }}
        onPointerMove={(e) => { const g = grab.current; if (!g) return; const unit = side(w, h, g.from.zoom) / box.current!.clientWidth; change({ x: g.from.x - (e.clientX - g.x) * unit, y: g.from.y - (e.clientY - g.y) * unit }); }}
        onPointerUp={() => { grab.current = undefined; }} onPointerCancel={() => { grab.current = undefined; }}
        className="relative mx-auto mt-4 aspect-square w-full max-w-72 cursor-grab touch-none overflow-hidden rounded-3xl bg-wash select-none active:cursor-grabbing">
        <img src={image.src} alt="" draggable={false} style={placed(w, h, crop)} className="absolute max-w-none" />
      </div>
      <label className="mx-auto mt-4 flex max-w-72 items-center gap-3"><IconPhotoMinus size={18} aria-hidden /><input type="range" aria-label="Acercar" min={1} max={MAX_ZOOM} step={0.01} value={crop.zoom} onChange={(e) => change({ zoom: Number(e.target.value) })} className="slide min-w-0 flex-1" /><IconPhotoPlus size={18} aria-hidden /></label>
    </Dialog>
  );
}
