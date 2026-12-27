import { describe, expect, it } from 'vitest';
import { autoplay, courseMeta, lessonMeta, parseVideo, posterUrl, videoLink } from '@/lib/training';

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
  it('resume una capacitación', () => {
    expect(courseMeta([{ kind: 'video', durationSeconds: 600 }, { kind: 'video', durationSeconds: 780 }, { kind: 'guide', durationSeconds: 0 }])).toBe('2 videos, 1 guía, 23 min');
    expect(courseMeta([])).toBe('');
  });
  it('dice qué es cada pieza y cuánto dura', () => {
    expect([lessonMeta({ kind: 'video', hasDocument: true, durationSeconds: 180 }), lessonMeta({ kind: 'guide', hasDocument: true, durationSeconds: 480 }), lessonMeta({ kind: 'guide', hasDocument: false, durationSeconds: 0 })]).toEqual(['Video, 3 min', 'Guía en PDF, 8 min', 'Guía']);
  });
  it('pide la portada grande solo a YouTube', () => {
    expect(posterUrl('https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg')).toBe('https://i.ytimg.com/vi/aqz-KE-bpKQ/maxresdefault.jpg');
    expect(posterUrl('https://vz-1.b-cdn.net/x/thumbnail.jpg')).toBe('https://vz-1.b-cdn.net/x/thumbnail.jpg');
    expect(posterUrl(null)).toBeNull();
  });
  it('al reproducir arranca sin perder la firma del enlace', () => {
    expect(autoplay('https://www.youtube-nocookie.com/embed/x?rel=0')).toBe('https://www.youtube-nocookie.com/embed/x?rel=0&autoplay=1');
    expect(autoplay('https://iframe.mediadelivery.net/embed/1/y?token=abc&expires=9')).toBe('https://iframe.mediadelivery.net/embed/1/y?token=abc&expires=9&autoplay=true');
  });
});
