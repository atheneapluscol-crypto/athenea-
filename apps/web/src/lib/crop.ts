/** Qué parte de la foto se ve en el recuadro: el centro, en píxeles de la foto, y cuánto se acercó. */
export interface Crop { x: number; y: number; zoom: number }
export const MAX_ZOOM = 4;
const between = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export const centered = (w: number, h: number): Crop => ({ x: w / 2, y: h / 2, zoom: 1 });
/** El lado del cuadrado que se ve, en píxeles de la foto. */
export const side = (w: number, h: number, zoom: number) => Math.min(w, h) / zoom;
/** Nunca deja ver un borde vacío. */
export function fit(w: number, h: number, crop: Crop): Crop {
  const zoom = between(crop.zoom, 1, MAX_ZOOM), half = side(w, h, zoom) / 2;
  return { zoom, x: between(crop.x, half, w - half), y: between(crop.y, half, h - half) };
}
/** Cómo se pone la foto dentro del recuadro, en porcentajes de este. */
export function placed(w: number, h: number, { x, y, zoom }: Crop) {
  const seen = side(w, h, zoom), pct = (n: number) => `${+((n / seen) * 100).toFixed(3)}%`;
  return { width: pct(w), height: pct(h), left: pct(seen / 2 - x), top: pct(seen / 2 - y) };
}
/** El JPG cuadrado que se guarda, en base64. */
export function cut(image: HTMLImageElement, crop: Crop, size = 384): string {
  const { naturalWidth: w, naturalHeight: h } = image, seen = side(w, h, crop.zoom);
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size }), g = canvas.getContext('2d')!;
  // Una foto con transparencia no debe quedar en negro
  g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.imageSmoothingQuality = 'high';
  g.drawImage(image, crop.x - seen / 2, crop.y - seen / 2, seen, seen, 0, 0, size, size);
  for (const quality of [0.88, 0.75, 0.6]) { const data = canvas.toDataURL('image/jpeg', quality).split(',')[1]!; if (data.length < 190_000 || quality === 0.6) return data; }
  return '';
}
