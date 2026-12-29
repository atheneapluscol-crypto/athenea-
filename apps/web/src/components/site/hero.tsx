import Link from 'next/link';
import type { CSSProperties } from 'react';
import { mottoWords, plain } from '@/lib/copy';
import type { Site } from '@/lib/types';
import { Contact } from './channels';
import { Glyph } from './glyphs';
import { HeroStage } from './hero-stage';
import { Arrow, siteButton } from './parts';
import { Wordmark } from './wordmark';

// Posiciones fijas: el servidor y el navegador deben dibujar lo mismo
let seed = 420881;
const random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const dust = (length: number) => Array.from({ length }, () => ({ x: Math.round(random() * 1600), y: Math.round(random() * 900), r: (0.8 + random() * 1.7).toFixed(1), o: (0.2 + random() * 0.55).toFixed(2), fill: random() > 0.38 ? '#4ce4ff' : '#d8ebff' }));
// Dos capas que derivan y titilan a destiempo
const DUST = [dust(21), dust(21)], FALLEN = dust(26);
/** El polvo de la portada que sigue cayendo en la sección de abajo, cada vez más escaso. Quieto: ahí ya no compite con lo que se lee. */
export const Dust = () => <svg className="after-hero-dust" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMin slice" aria-hidden>{FALLEN.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={d.fill} opacity={d.o} />)}</svg>;
// Señales que corren por las líneas de la cuadrícula: [eje, línea desde el centro, segundos por vuelta, arranque]
const PULSES = [['x', -3, 9, 0], ['x', 2, 12, 5.5], ['y', -6, 10, 3], ['y', 5, 11, 7.5], ['x', 4, 13, 9]] as const;

/**
 * Lo que se vende, alrededor del logo. En computador cada figura cae en un cruce de la cuadrícula por donde pasan las
 * señales: [columna, línea] desde el centro y tamaño. En celular forman un arco sobre el logo, en el mismo orden.
 */
const NODES = [[-7, -3, 92], [-6, 2, 84], [-4, 4, 72], [5, 4, 72], [7, 2, 84], [8, -3, 92]] as const;

const Nodes = ({ lines }: { lines: { slug: string; name: string }[] }) => (
  // Las mismas líneas vienen enseguida con su nombre: aquí no se repiten a quien navega con teclado o lector
  <div className="hero-nodes" aria-hidden>
    {lines.slice(0, NODES.length).map((line, i) => {
      const [x, y, size] = NODES[i]!;
      return (
        <Link key={line.slug} href={`/categoria/${line.slug}`} tabIndex={-1} className="hero-node" style={{ '--x': `${x * 80 - 40}px`, '--y': `${y * 80 - 40}px`, '--size': `${size}px`, '--i': i } as CSSProperties}>
          <span className="live hv-float"><Glyph name={line.name} className="size-full" /></span><b>{line.name}</b>
        </Link>
      );
    })}
  </div>
);

function Motto({ words }: { words: string[] }) {
  return (
    <p className="hero-motto">
      <span className="sr-only">{words.join(', ')}</span>
      {words.flatMap((word, w) => {
        const start = 1.98 + w * 0.22;
        const letters = [...word];
        return [
          w ? <i key={`dot-${w}`} aria-hidden style={{ '--at': `${start - 0.04}s` } as CSSProperties} /> : null,
          <span key={word} aria-hidden>{letters.map((letter, i) => <b key={i} style={{ '--at': `${start}s`, '--off': i - (letters.length - 1) / 2 } as CSSProperties}>{letter}</b>)}</span>,
        ];
      })}
    </p>
  );
}

export function Hero({ hero, lines }: { hero: Site['hero']; lines: { slug: string; name: string }[] }) {
  const words = mottoWords(hero.subtitle);
  // Mientras el título sea solo la marca, el logo ya lo dice
  const isBrand = /^athenea\s*\+?$/i.test(hero.title.trim());
  return (
    <HeroStage>
      <div className="hero-glow"><div className="live hv-breathe" /></div>
      <div className="hero-grid" />
      <div className="hero-pulses">{PULSES.map(([axis, line, seconds, start]) => <i key={`${axis}${line}`} className={`live hv-pulse hv-pulse-${axis}`} style={{ '--line': line, '--for': `${seconds}s`, '--at': `${start}s` } as CSSProperties} />)}</div>
      <div className="hero-dust">{DUST.map((layer, n) => <svg key={n} className={`live hv-dust hv-dust-${n + 1}`} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden>{layer.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={d.fill} opacity={d.o} />)}</svg>)}</div>
      <div className="mx-auto flex min-h-[min(calc(100svh-7.5rem),54rem)] w-full max-w-[78rem] flex-col items-center justify-center px-6 pt-22 pb-14 text-center md:px-10">
        {lines.length ? <Nodes lines={lines} /> : null}
        <div className="hero-stage w-full max-w-[min(64rem,128svh)]">
          <div className="hero-flash" /><i className="hero-corner" /><i className="hero-corner" /><i className="hero-corner" /><i className="hero-corner" />
          <div className="relative">
            <i className="live hv-spark" /><i className="live hv-land" />
            <Wordmark className="block h-auto w-full" />
            <div className="hv-light"><i className="live hv-sheen" /></div><i className="live hv-glint" />
          </div>
          <div className="mt-[max(1rem,4cqw)]">{words ? <Motto words={words} /> : hero.subtitle ? <p className="mx-auto max-w-[40ch] text-lead text-pretty text-mist">{plain(hero.subtitle)}</p> : null}</div>
        </div>
        <div className="hero-copy mt-12 flex flex-col items-center md:mt-14">
          <h1 className={isBrand ? 'sr-only' : 'max-w-[24ch] font-display text-part text-white'}>{plain(hero.title)}</h1>
          <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row" style={{ '--i': 1 } as CSSProperties}>
            <Link href="/catalogo" className={siteButton('cyan', 'group')}>Ver catálogo<Arrow /></Link>
            <Contact className={siteButton('outline-dark')}>Escríbenos</Contact>
          </div>
        </div>
      </div>
    </HeroStage>
  );
}
