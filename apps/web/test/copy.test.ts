import { describe, expect, it } from 'vitest';
import { attention, breakable, clock, duration, groupHours, mottoWords, plain, sentenceCase, spans } from '@/lib/copy';

const week = { open: true, from: '08:00', to: '22:00' }, end = { open: true, from: '09:00', to: '22:00' };
const hours = { monday: week, tuesday: week, wednesday: week, thursday: week, friday: week, saturday: end, sunday: end };

describe('textos del sitio', () => {
  it('una palabra muy larga se puede partir entre sílabas, y las demás quedan enteras', () => {
    expect(breakable('Telecomunicaciones').split('\u00ad')).toEqual(['Te', 'le', 'co', 'mu', 'ni', 'ca', 'cio', 'nes']);
    expect(breakable('Servicios financieros')).toBe('Servicios financieros');
  });
  it('pasa los nombres en mayúsculas a frase, con siglas y tildes', () => {
    expect(sentenceCase('SERVICIOS DIGITALES')).toBe('Servicios digitales');
    expect(sentenceCase('TV Y VIDEO')).toBe('TV y video');
    expect(sentenceCase('DISEÑO')).toBe('Diseño');
    expect(sentenceCase('ILUMINACION')).toBe('Iluminación');
    expect(sentenceCase('MUSICA')).toBe('Música');
    expect(sentenceCase('MACOS Y IPHONE')).toBe('macOS y iPhone');
    expect(sentenceCase('Juegos de PlayStation')).toBe('Juegos de PlayStation');
    expect(sentenceCase('PASO 2. SOLICITA LA COTIZACION')).toBe('Paso 2. Solicita la cotización');
    expect(sentenceCase('TARJETAS DEL BANCO DE BOGOTÁ')).toBe('Tarjetas del Banco de Bogotá');
    expect(sentenceCase('UN BANCO DE PREGUNTAS')).toBe('Un banco de preguntas');
    expect(sentenceCase('¡REGISTRA TUS VENTAS DE ETB EN BOGOTA!')).toBe('¡Registra tus ventas de ETB en Bogotá!');
  });
  it('el mosaico cierra parejo con cualquier cantidad de líneas', () => {
    for (let n = 1; n <= 16; n++) {
      const widths = spans(n);
      expect(widths).toHaveLength(n);
      let row = 0;
      for (const w of widths) { row += w; expect(row).toBeLessThanOrEqual(6); if (row === 6) row = 0; }
      expect(row).toBe(0);
    }
    expect(spans(0)).toEqual([]);
  });
  it('quita emojis sin tocar letras, números ni símbolos', () => {
    expect(plain('💰 ¿Cuándo se pagan las comisiones?')).toBe('¿Cuándo se pagan las comisiones?');
    expect(plain('🔐¿Cómo? 🏠📱\nWIN+ desde $ 9.500 #1 *ya*')).toBe('¿Cómo?\nWIN+ desde $ 9.500 #1 *ya*');
    expect(plain('👨‍👩‍👧 familia 🇨🇴 1️⃣')).toBe('familia 1');
  });
  it('anima el lema solo si son palabras sueltas', () => {
    expect(mottoWords('Conectamos, escuchamos y vendemos')).toEqual(['Conectamos', 'escuchamos', 'vendemos']);
    expect(mottoWords('CONECTAMOS • ESCUCHAMOS • VENDEMOS')).toHaveLength(3);
    expect(mottoWords('Vende más este mes')).toBeNull();
    expect(mottoWords(null)).toBeNull();
  });
  it('duración y hora', () => {
    expect([duration(20), duration(1380), duration(3600), duration(4800)]).toEqual(['1 min', '23 min', '1 h', '1 h 20 min']);
    expect([clock('00:30'), clock('08:00'), clock('12:00'), clock('22:05')]).toEqual(['12:30 a. m.', '8 a. m.', '12 p. m.', '10:05 p. m.']);
  });
});

describe('horario', () => {
  it('une los días seguidos iguales', () => {
    expect(groupHours(hours)).toEqual([{ days: 'Lunes a viernes', time: '8 a. m. a 10 p. m.' }, { days: 'Sábado y domingo', time: '9 a. m. a 10 p. m.' }]);
    expect(groupHours({ ...hours, saturday: week, sunday: week })).toEqual([{ days: 'Todos los días', time: '8 a. m. a 10 p. m.' }]);
    expect(groupHours({ ...hours, sunday: { ...end, open: false } }).at(-1)).toEqual({ days: 'Domingo', time: 'Cerrado' });
  });
  it('usa la hora de Colombia, no la del visitante', () => {
    // 2026-12-26 fue sábado. Bogotá es UTC-5
    expect(attention(hours, new Date('2026-12-26T14:00:00Z'))).toEqual({ open: true, text: 'Atendemos hasta las 10 p. m.' });
    expect(attention(hours, new Date('2026-12-26T13:59:00Z'))).toEqual({ open: false, text: 'Atendemos hoy desde las 9 a. m.' });
    expect(attention(hours, new Date('2026-12-28T03:00:00Z'))).toEqual({ open: false, text: 'Atendemos mañana desde las 8 a. m.' });
  });
  it('salta los días cerrados y no se cae si nunca se abre', () => {
    const closed = { open: false, from: '08:00', to: '22:00' };
    expect(attention({ ...hours, sunday: closed, monday: closed }, new Date('2026-12-27T15:00:00Z')).text).toBe('Atendemos el martes desde las 8 a. m.');
    const never = Object.fromEntries(Object.keys(hours).map((d) => [d, closed])) as typeof hours;
    expect(attention(never, new Date())).toEqual({ open: false, text: 'Escríbenos y te respondemos' });
  });
});
