import type { Piece } from '../../../figures/figures';
import { Img } from './img';

export type { Piece };

const NAMES: [RegExp, Piece][] = [
  // Las secciones de Tienda: cada una con lo que vende
  [/cocina/, 'pot'], [/mascota/, 'paw'], [/navid/, 'tree'], [/^hogar$/, 'sofa'], [/juguet/, 'blocks'], [/libro/, 'book'], [/pinat|regalo|fiesta/, 'gift'], [/^sex/, 'flame'], [/natural|bienestar/, 'leaf'], [/salud/, 'health'], [/defensa/, 'shield'], [/camping/, 'tent'],
  [/halloween/, 'pumpkin'], [/vehiculo|^auto|carro|moto\b/, 'car'], [/bisuter|joya/, 'gem'], [/tecnolog/, 'laptop'], [/^otros?$/, 'parcel'],
  [/celular/, 'phone'], [/comput|portatil/, 'laptop'], [/^tv\b/, 'screen'], [/audio|sonido/, 'speaker'], [/foto|camara/, 'camera'], [/hogar inteligente|domotica/, 'home'],
  [/ilumina|bombill/, 'bulb'], [/electrodom/, 'washer'], [/hogar y cuidado|limpieza|aseo/, 'spray'], [/herramient|repuesto/, 'gear'], [/movilidad|deporte|bicicleta/, 'bike'], [/hogar y viaj|maleta/, 'suitcase'],
  [/^bold$|datafono/, 'reader'], [/^conectividad$/, 'signal'],
  [/digitaci|formulari/, 'board'], [/publicid|anunci/, 'horn'],
  [/telecom|internet|movil|telefon|claro|tigo|movistar|etb/, 'signal'],
  [/financ|banc|credito|seguro/, 'coin'],
  [/juego|gam|xbox|playstation|nintendo|^pc$|suscripcion|moneda/, 'pad'],
  [/viaj|turis|vuelo|hotel/, 'plane'],
  [/ropa|calzado|moda/, 'shirt'], [/personal|belleza/, 'drop'], [/familia|bebe|infantil/, 'heart'],
  [/tienda|hogar|producto|video|electro|auto/, 'parcel'],
  [/referid|equipo|distribuidor/, 'network'],
  [/digital|stream|licenc|combo|musica|diseno|inteligencia|antivirus|apk/, 'screen'],
  [/especial/, 'diamond'],
  [/whatsapp|client|vend|venta/, 'bubble'],
];
/** La figura que corresponde a un nombre. Lo que no reconoce lleva la que se pida; si no, la estrella del logo. */
export const pieceOf = (name: string, other: Piece = 'star'): Piece => {
  const key = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return NAMES.find(([is]) => is.test(key))?.[1] ?? other;
};

/** El número cambia si cambia el archivo: quien ya lo tenía guardado recibe el nuevo. */
export const figureUrl = (piece: Piece | 'partes') => `/figuras/${piece}.svg?2`;
/** Una figura del sitio. Es un archivo aparte: el navegador lo guarda, y la página no la repite dibujada cada vez.
 * `eager`: a la vista al abrir, y entonces llega junto con la página que se adelanta. */
export function Glyph({ name = '', piece, className, eager }: { name?: string; piece?: Piece; className?: string; eager?: boolean }) {
  const Tag = eager ? Img : 'img';
  return <Tag src={figureUrl(piece ?? pieceOf(name))} alt="" width={200} height={200} loading={eager ? 'eager' : 'lazy'} decoding="async" className={`max-w-none ${className ?? ''}`} />;
}
