import { USUAL, readPreferences } from '@athenea/contracts';
import { describe, expect, it } from 'vitest';
import { centered, fit, placed, side } from '@/lib/crop';
import { flip, isUsual, moveSection, paired, step, visible } from '@/lib/taste';

describe('el panel al gusto', () => {
  it('mueve una sección dentro de su grupo y nunca al otro', () => {
    const menu = moveSection(USUAL.menu, 'productos', 'consultas');
    expect(menu.slice(0, 4)).toEqual(['soporte', 'productos', 'consultas', 'aspirantes']);
    expect(moveSection(menu, 'capacitaciones', null).slice(-2)).toEqual(['sesiones', 'capacitaciones']);
    expect(moveSection(menu, 'sesiones', 'consultas').slice(0, 7)).toEqual(menu.slice(0, 7));
  });
  it('un paso arriba o abajo dice antes de cuál queda', () => {
    const list = ['a', 'b', 'c'] as const;
    expect([step(list, 'b', -1), step(list, 'a', 1), step(list, 'b', 1)]).toEqual(['a', 'c', null]);
  });
  it('ocultar y mostrar es ida y vuelta, y reconoce cuando todo está como venía', () => {
    expect(visible(USUAL.menu, flip([], 'carga'))).not.toContain('carga');
    expect(flip(flip([], 'carga'), 'carga')).toEqual([]);
    expect([isUsual(USUAL), isUsual({ ...USUAL, accent: 'fucsia' }), isUsual({ ...USUAL, menuHidden: ['carga'] })]).toEqual([true, false, false]);
  });
  it('consultas y pendientes van lado a lado solo si quedan seguidas', () => {
    expect([paired(USUAL.blocks, 'consultas'), paired(['consultas', 'grafico', 'pendientes'], 'consultas'), paired(['consultas', 'cifras'], 'consultas'), paired(USUAL.blocks, 'grafico')]).toEqual([true, false, false, false]);
  });
  it('lee lo guardado aunque esté a medias o venga de otra versión', () => {
    expect(readPreferences(null)).toEqual(USUAL);
    expect(readPreferences({ size: 'l', menu: ['sesiones'], start: 'equipo' })).toMatchObject({ size: 'l', start: 'resumen', menu: ['sesiones', ...USUAL.menu.filter((s) => s !== 'sesiones')] });
  });
});

describe('acomodar la foto', () => {
  it('empieza centrada y nunca deja un borde vacío', () => {
    expect(placed(900, 600, centered(900, 600))).toEqual({ width: '150%', height: '100%', left: '-25%', top: '0%' });
    expect(fit(900, 600, { x: -500, y: 9000, zoom: 2 })).toEqual({ x: 150, y: 450, zoom: 2 });
    expect([fit(900, 600, { x: 0, y: 0, zoom: 0.1 }).zoom, fit(900, 600, { x: 0, y: 0, zoom: 99 }).zoom, side(900, 600, 2)]).toEqual([1, 4, 300]);
  });
});
