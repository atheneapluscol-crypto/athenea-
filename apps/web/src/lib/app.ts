/** El aviso de Chrome de que la página se puede instalar. */
export interface InstallPrompt extends Event { prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }> }
declare global { interface Window { instalar?: InstallPrompt | null } }
/**
 * Va en la página y corre antes de que se vea. Marca `data-app` si está abierta desde su ícono y no en una pestaña, para que
 * salga de una vez como app; y guarda lo que a veces llega antes de que la página despierte: el aviso de instalar, y el toque en un video
 * (`data-play`), que con internet lento se perdía.
 */
export const EARLY = "if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)document.documentElement.dataset.app='';addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.instalar=e;dispatchEvent(new Event('instalable'))});addEventListener('click',function(e){var b=e.target.closest('[data-play]');if(b)b.dataset.play='tocado'},true)";
export const isApp = () => 'app' in document.documentElement.dataset;
/** iPhone y iPad no avisan: ahí se agrega a mano. El iPad dice ser un Mac, pero un Mac no tiene pantalla táctil. */
export const isApple = (agent: string, touches: number) => /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touches > 1);
/** Dentro de Instagram, Facebook o TikTok no aparece «Agregar a inicio»: hay que abrirla en Safari. */
export const isInside = (agent: string) => /Instagram|FBAN|FBAV|musical_ly|BytedanceWebview|Line\//.test(agent);

/** El iPhone no arma la pantalla de arranque con el manifiesto: hay que darle una imagen de su tamaño exacto. Se dibuja aquí en vez de guardar una por cada modelo. */
export async function splash() {
  const [width, height] = [screen.width, screen.height].sort((a, b) => a - b) as [number, number], canvas = document.createElement('canvas'), brand = new Image();
  canvas.width = width * devicePixelRatio; canvas.height = height * devicePixelRatio;
  brand.src = '/brand/wordmark.svg'; await brand.decode();
  const paint = canvas.getContext('2d')!, light = paint.createRadialGradient(width / 2, height * 0.45, 0, width / 2, height * 0.45, height * 0.45);
  paint.scale(devicePixelRatio, devicePixelRatio);
  light.addColorStop(0, '#0a2f6e'); light.addColorStop(1, '#030917');
  paint.fillStyle = light; paint.fillRect(0, 0, width, height);
  const wide = width * 0.6, tall = (wide * 246) / 857;
  paint.drawImage(brand, (width - wide) / 2, height * 0.45 - tall / 2, wide, tall);
  document.head.append(Object.assign(document.createElement('link'), { rel: 'apple-touch-startup-image', media: '(orientation: portrait)', href: canvas.toDataURL('image/png') }));
}
