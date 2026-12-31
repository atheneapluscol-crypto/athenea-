import { describe, expect, it } from 'vitest';
import { daysOf, formLabel, monthly, optionLabel, optionsLine, productName, readText, splitLinks, splitOptions, terms } from '@/lib/product';

describe('nombres del catálogo', () => {
  it('se leen bien sin perder marcas, siglas ni medidas', () => {
    const full = (name: string) => productName(name).full;
    expect(full('GAME PASS ULTIMATE')).toBe('Game Pass Ultimate');
    expect(full('DISNEY+ CON ESPN + HBO MAX + YOUTUBE')).toBe('Disney+ con ESPN + HBO Max + YouTube');
    expect(full('CALL OF DUTY BLACK OPS III 2K26 3X1')).toBe('Call of Duty Black Ops III 2K26 3x1');
    expect(full('DOBLE BOGOTA INTERNET 500 MB / 910 MB + MOVIL POSPAGO')).toBe('Doble Bogotá Internet 500 MB / 910 MB + Móvil Pospago');
    expect(full('MISSION')).toBe('Mission');
  });
  it('separa el nombre de lo que lo precisa', () => {
    expect(productName('BORDERLANDS 3 / PS5 / PS4')).toMatchObject({ title: 'Borderlands 3', detail: 'PS5 / PS4' });
    expect(productName('APPLE TV / CUENTA COMPLETA (NO SIRVE EN MAC-IOS)')).toMatchObject({ title: 'Apple TV', detail: 'Cuenta Completa (No Sirve en Mac-iOS)' });
    expect(productName('DOBLE DIGITAL 500 / 900 MB (McAfee Premium 3 Equipos)')).toMatchObject({ title: 'Doble Digital 500 / 900 MB', detail: 'McAfee Premium 3 Equipos' });
    expect(productName('TV PLUS (100 CANALES) + MOVIL')).toMatchObject({ detail: null });
  });
  it('respeta lo que el dueño escribió con minúsculas', () => {
    expect(productName('Televisor Samsung 55 QLED').full).toBe('Televisor Samsung 55 QLED');
  });
  it('los de un proveedor empiezan en mayúscula y sin emojis; lo que ya está bien no se toca', () => {
    expect(['combo cepillo 5 en 1⚡', '⚡ Vibrador 😈 recargable', 'iPhone 15 funda', 'e.l.f. brillo', 'x6 vasos', '⚡'].map((n) => productName(n).full)).toEqual(['Combo cepillo 5 en 1', 'Vibrador recargable', 'iPhone 15 funda', 'E.l.f. brillo', 'x6 vasos', '⚡']);
  });
});

describe('plazos y opciones', () => {
  it('reconoce los días', () => {
    expect([daysOf('30 DIAS'), daysOf('365 días'), daysOf('1 DIA'), daysOf('PRINCIPAL'), daysOf('0 DIAS')]).toEqual([30, 365, 1, null, null]);
    expect(['30 DIAS', '1 DIA', 'PRINCIPAL', '500 MB', '1 Pant Netflix'].map(optionLabel)).toEqual(['30 días', '1 día', 'Principal', '500 MB', '1 Pant Netflix']);
  });
  it('los resume en una línea, en orden', () => {
    expect(optionsLine(['30 DIAS', '60 DIAS', '180 DIAS', '120 DIAS'])).toBe('30, 60, 120 y 180 días');
    expect(optionsLine(['PRINCIPAL', 'SECUNDARIA'])).toBe('Principal y Secundaria');
    expect(optionsLine(['100', '200', '300', '400', '500'])).toBe('100, 200 y 3 más');
    expect(optionsLine(['1 Pant Netflix / WIN+, Salud', 'MAX'])).toBe('2 opciones');
    expect(optionsLine([])).toBe('');
    expect([terms(['90 DIAS', '30 días', '30 DIAS']), terms(['30 DIAS', 'PERMANENTE']), terms([])]).toEqual([[30, 90], null, null]);
  });
  it('dice cuánto sale cada 30 días, solo en plazos más largos', () => {
    expect([monthly(65000, '60 DIAS'), monthly(37000, '30 DIAS'), monthly(null, '60 DIAS'), monthly(5000, 'PRINCIPAL')]).toEqual([32500, null, null, null]);
  });
  it('convierte combinaciones completas en dos preguntas', () => {
    const split = splitOptions(['WIN+, Salud', 'WIN+, Hogar', 'MAX, Salud', 'MAX, Hogar'], 'PLATAFORMAS Y MULTIASISTENCIA')!;
    expect(split.choices).toEqual([{ name: 'PLATAFORMAS', values: ['WIN+', 'MAX'] }, { name: 'MULTIASISTENCIA', values: ['Salud', 'Hogar'] }]);
    expect(split.at('MAX', 'Salud')).toBe(2);
    expect(splitOptions(['WIN+, Salud', 'WIN+, Hogar', 'MAX, Salud'], null)).toBeNull();
    expect(splitOptions(['30 DIAS', '60 DIAS', '90 DIAS', '120 DIAS'], null)).toBeNull();
  });
});

describe('descripciones', () => {
  it('distingue títulos, listas y párrafos escritos en WhatsApp', () => {
    expect(readText('🎮 *TIPOS DE CUENTA*\n\nElige una:\n- Principal\n- Secundaria\n\nImportante: no cambies la clave.')).toEqual([{
      title: 'Tipos de cuenta',
      blocks: [{ type: 'text', lead: null, text: 'Elige una:' }, { type: 'list', items: [{ lead: null, text: 'Principal' }, { lead: null, text: 'Secundaria' }] }, { type: 'text', lead: 'Importante', text: 'no cambies la clave.' }],
    }]);
  });
  it('reconoce las listas copiadas de la página anterior', () => {
    const [passage] = readText('Incluye:\n\n\n\n\n\nJuegos para consola.\n\n\n\nJuego en línea.\n\n📌 Aplican condiciones.');
    expect(passage!.blocks.map((b) => (b.type === 'list' ? b.items.length : b.text))).toEqual(['Incluye:', 2, 'Aplican condiciones.']);
  });
  it('un punto numerado en mayúsculas es un título, y un texto normal no cambia', () => {
    expect(readText('1. PRODUCTOS Y COMISIONES\n\nTexto').map((p) => p.title)).toEqual(['Productos y comisiones']);
    expect(readText('- 🏢 *PYMES:*Cédula con RUT.\n- 📺 *WIN+:* Solo clientes.')[0]!.blocks).toEqual([{ type: 'list', items: [{ lead: 'Pymes', text: 'Cédula con RUT.' }, { lead: 'Win+', text: 'Solo clientes.' }] }]);
    expect(readText('Hola.\nSegunda línea')).toEqual([{ title: null, blocks: [{ type: 'text', lead: null, text: 'Hola.\nSegunda línea' }] }]);
  });
  it('los enlaces se pueden abrir y no se comen el punto final', () => {
    expect(splitLinks('Entra a https://docs.google.com/forms/d/e/1/viewform.')).toEqual([{ text: 'Entra a ' }, { href: 'https://docs.google.com/forms/d/e/1/viewform', text: 'Abrir el formulario' }, { text: '.' }]);
    expect(splitLinks('sin enlaces')).toEqual([{ text: 'sin enlaces' }]);
  });
});

it('el formulario se llama como en los videos de capacitación, según la línea', () => {
  expect(['CLARO HOGAR', 'ETB', 'SERVICIOS FINANCIEROS', 'CENTRO DE GESTIONES'].map(formLabel)).toEqual(['Digitar venta', 'Digitar venta', 'Validar cupo', 'Abrir el formulario']);
});
