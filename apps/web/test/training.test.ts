import { describe, expect, it } from 'vitest';
import { pieceOf } from '@/components/site/glyphs';
import { spans } from '@/lib/copy';
import { around, autoplay, courseHome, courseMeta, fills, joining, lessonMeta, lessonPath, optional, parseVideo, posterUrl, upNext, videoLink } from '@/lib/training';

describe('videos y guías', () => {
  it('reconoce lo que se pegue de YouTube o de Bunny', () => {
    const id = 'aqz-KE-bpKQ', uuid = '0f8fad5b-d9cb-469f-a165-70867728950e';
    for (const link of [`https://youtu.be/${id}?si=abc`, `https://www.youtube.com/watch?v=${id}&t=30s`, `https://www.youtube.com/watch?app=desktop&v=${id}`, `https://youtube.com/shorts/${id}`, `https://www.youtube.com/embed/${id}`]) expect(parseVideo(link)).toBe(id);
    expect(parseVideo(`https://iframe.mediadelivery.net/embed/123/${uuid.toUpperCase()}?autoplay=true`)).toBe(uuid);
    for (const wrong of ['', 'hola', 'https://vimeo.com/123456', 'https://youtu.be/corto', `https://youtu.be/${id}demasiado`]) expect(parseVideo(wrong)).toBeNull();
  });
  it('al editar muestra el enlace completo de YouTube', () => {
    expect(parseVideo(videoLink('aqz-KE-bpKQ'))).toBe('aqz-KE-bpKQ');
    expect(videoLink(null)).toBe('');
  });
  it('la inicial vive en /unirme y no entra en la biblioteca; vacía no se ofrece', () => {
    const lesson = { id: 'l' } as never, start = { slug: 'empieza', initial: true, lessons: [lesson] }, other = { slug: 'vender', initial: false, lessons: [lesson] };
    expect([joining([other, start]), joining([other]), joining([{ ...start, lessons: [] }])]).toEqual([start, undefined, undefined]);
    expect(optional([other, start])).toEqual([other]);
    expect([courseHome(start), courseHome(other)]).toEqual(['/unirme', '/capacitaciones/vender']);
  });
  it('resume una capacitación', () => {
    expect(courseMeta([{ kind: 'video', durationSeconds: 600 }, { kind: 'video', durationSeconds: 780 }, { kind: 'guide', durationSeconds: 0 }])).toBe('2 videos, 1 guía, 23 min');
    expect(courseMeta([])).toBe('');
  });
  it('dice qué es cada pieza y cuánto dura', () => {
    expect([lessonMeta({ kind: 'video', hasDocument: true, durationSeconds: 180 }), lessonMeta({ kind: 'guide', hasDocument: true, durationSeconds: 480 }), lessonMeta({ kind: 'guide', hasDocument: false, durationSeconds: 0 }), lessonMeta({ kind: 'guide', hasDocument: true, guide: 'viajes', durationSeconds: 180 })]).toEqual(['Video, 3 min', 'Guía en PDF, 8 min', 'Guía', 'Guía interactiva, 3 min']);
  });
  it('pide la portada grande solo a YouTube', () => {
    expect(posterUrl('https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg')).toBe('https://i.ytimg.com/vi/aqz-KE-bpKQ/maxresdefault.jpg');
    expect(posterUrl('https://vz-1.b-cdn.net/x/thumbnail.jpg')).toBe('https://vz-1.b-cdn.net/x/thumbnail.jpg');
    expect(posterUrl(null)).toBeNull();
  });
  it('al reproducir arranca sin perder la firma del enlace', () => {
    expect(autoplay('https://www.youtube-nocookie.com/embed/x?rel=0')).toBe('https://www.youtube-nocookie.com/embed/x?rel=0&autoplay=1&enablejsapi=1');
    expect(autoplay('https://iframe.mediadelivery.net/embed/1/y?token=abc&expires=9')).toBe('https://iframe.mediadelivery.net/embed/1/y?token=abc&expires=9&autoplay=true');
  });
  it('el mosaico de una capacitación nunca deja huecos', () => {
    expect([0, 1, 2, 3, 4].map(around)).toEqual([[], [4], [4, 4], [4, 2, 2], [2, 2, 2, 2]]);
    const total = (n: number) => around(n).reduce<number>((sum, w) => sum + w, 0);
    for (let n = 2; n < 30; n++) {
      expect((total(n) - 8) % 6).toBe(0);
      // En tableta caben dos por fila: las angostas, más la que se ensancha, siempre completan
      for (const widths of [around(n), spans(n)]) expect((widths.filter((w) => w === 2).length + widths.filter((_, i) => fills(widths, i)).length) % 2).toBe(0);
    }
  });
  it('después de una pieza sigue la próxima, y al final las que ya pasaron', () => {
    expect([upNext([1, 2, 3, 4], 1, 5), upNext([1, 2, 3], 2, 5), upNext([1], 0, 5), upNext([1, 2, 3, 4], 0, 2)]).toEqual([[3, 4, 1], [1, 2], [], [2, 3]]);
    expect(lessonPath({ slug: 'vender' }, { id: 'a1' })).toBe('/capacitaciones/vender/a1');
  });
  it('cada nombre encuentra su figura', () => {
    expect(['Telecomunicaciones', 'Servicios financieros', 'Cómo vender tu primera cuenta', 'Vender internet y televisión', 'Digitación de venta hogar', 'Servicios digitales', 'Garantías'].map((n) => pieceOf(n))).toEqual(['signal', 'coin', 'bubble', 'signal', 'board', 'screen', 'star']);
    expect(pieceOf('Garantías', 'cap')).toBe('cap');
    // Las secciones de Tienda, como están escritas en el panel: ninguna repite figura
    const store = ['CELULARES', 'COMPUTACION', 'TV Y VIDEO', 'AUDIO Y SONIDO', 'GAMMING', 'FOTOGRAFIA', 'CONECTIVIDAD', 'HOGAR INTELIGENTE', 'ILUMINACION', 'ELECTRODOMESTICOS', 'HOGAR Y CUIDADO', 'ROPA Y CALZADO', 'CUIDADO PERSONAL', 'FAMILIA', 'HERRAMIENTAS Y AUTO', 'MOVILIDAD Y DEPORTE', 'HOGAR Y VIAJES', 'BOLD'];
    expect(new Set(store.map((n) => pieceOf(n))).size).toBe(store.length);
    expect(['Tienda', 'Viajes y turismo', 'Juegos', 'Servicios especiales'].map((n) => pieceOf(n))).toEqual(['parcel', 'plane', 'pad', 'diamond']);
  });
});
