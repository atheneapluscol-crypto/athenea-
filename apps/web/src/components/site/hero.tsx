import { IconArrowRight, IconBrandWhatsapp } from '@tabler/icons-react';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { mottoWords, plain, whatsappLink } from '@/lib/copy';
import type { Site } from '@/lib/types';
import { HeroStage } from './hero-stage';
import { siteButton } from './parts';
import { Wordmark } from './wordmark';

// Posiciones fijas: el servidor y el navegador deben dibujar lo mismo
let seed = 420881;
const random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const DUST = Array.from({ length: 38 }, () => ({ x: Math.round(random() * 1600), y: Math.round(random() * 900), r: (0.7 + random() * 1.3).toFixed(1), o: (0.12 + random() * 0.4).toFixed(2), fill: random() > 0.38 ? '#4ce4ff' : '#d8ebff' }));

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

export function Hero({ hero, whatsapp }: { hero: Site['hero']; whatsapp: string }) {
  const words = mottoWords(hero.subtitle);
  // Mientras el título sea solo la marca, el logo ya lo dice
  const isBrand = /^athenea\s*\+?$/i.test(hero.title.trim());
  return (
    <HeroStage>
      <div className="hero-glow" /><div className="hero-grid" />
      <svg className="hero-dust" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden>{DUST.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={d.fill} opacity={d.o} />)}</svg>
      <div className="mx-auto flex min-h-[min(calc(100svh-2.5rem),58rem)] w-full max-w-[78rem] flex-col items-center justify-center px-6 pt-24 pb-16 text-center md:px-10">
        <div className="hero-stage w-full max-w-[min(64rem,128svh)]">
          <div className="hero-flash" /><i className="hero-corner" /><i className="hero-corner" /><i className="hero-corner" /><i className="hero-corner" />
          <Wordmark className="block h-auto w-full" />
          <div className="mt-[max(1rem,4cqw)]">{words ? <Motto words={words} /> : hero.subtitle ? <p className="mx-auto max-w-[46ch] text-lg text-pretty text-mist">{plain(hero.subtitle)}</p> : null}</div>
        </div>
        <div className="hero-copy mt-12 flex flex-col items-center md:mt-14">
          <h1 className={isBrand ? 'sr-only' : 'max-w-[24ch] font-display text-[clamp(1.5rem,1.1rem+1.6vw,2.375rem)] leading-[1.15] font-medium tracking-[-0.02em] text-white'}>{plain(hero.title)}</h1>
          <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row" style={{ '--i': 1 } as CSSProperties}>
            <Link href="/catalogo" className={siteButton('cyan')}>Ver catálogo<IconArrowRight size={19} aria-hidden /></Link>
            <a href={whatsappLink(whatsapp)} target="_blank" rel="noopener" className={siteButton('outline-dark')}><IconBrandWhatsapp size={20} aria-hidden />Escribir por WhatsApp</a>
          </div>
        </div>
      </div>
    </HeroStage>
  );
}
