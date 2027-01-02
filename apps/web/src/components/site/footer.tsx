import { IconBrandBluesky, IconBrandDiscord, IconBrandFacebook, IconBrandInstagram, IconBrandLinkedin, IconBrandReddit, IconBrandTelegram, IconBrandThreads, IconBrandTiktok, IconBrandX, IconBrandYoutube, type Icon } from '@tabler/icons-react';
import Link from 'next/link';
import { APPS, sortOut } from '@/lib/channels';
import { groupHours } from '@/lib/copy';
import type { Site } from '@/lib/types';
import { Attention } from './attention';
import { Contact } from './channels';
import type { NavLink } from './header';
import { H2, siteButton, Wrap } from './parts';

const SOCIAL = [
  ['instagram', 'Instagram', IconBrandInstagram], ['facebook', 'Facebook', IconBrandFacebook], ['tiktok', 'TikTok', IconBrandTiktok], ['youtube', 'YouTube', IconBrandYoutube], ['x', 'X', IconBrandX],
  ['linkedin', 'LinkedIn', IconBrandLinkedin], ['threads', 'Threads', IconBrandThreads], ['bluesky', 'Bluesky', IconBrandBluesky], ['reddit', 'Reddit', IconBrandReddit],
] as const;
const APP_ICONS = { telegram: IconBrandTelegram, discord: IconBrandDiscord };
/** Quien vende por internet en Colombia debe enlazar en su página a la autoridad de protección al consumidor (Ley 1480 de 2011, art. 50). */
const SIC = 'https://www.sic.gov.co';

const LINK = 'flex items-center gap-2.5 py-2 transition-colors duration-200 hover:text-white md:py-1.5';
/** Lo que en celular ya está siempre en la barra de abajo (`tab-bar.tsx`): allí no se repite. */
const IN_TABS = ['/catalogo', '/capacitaciones', '/#gestiones'];
/** En computador, una columna con su título; en celular, los enlaces sueltos en dos columnas. */
const Column = ({ id, title, items }: { id: string; title: string; items: NavLink[] }) => (
  <div className="max-md:contents">
    <p id={id} className="font-medium text-white max-md:hidden">{title}</p>
    <ul aria-labelledby={id} className="max-md:contents md:mt-2">{items.map((l) => <li key={l.href} className={IN_TABS.includes(l.href) ? 'max-md:hidden' : undefined}><Link href={l.href} className={LINK}>{l.label}</Link></li>)}</ul>
  </div>
);

/** El cierre de la página: preguntar, con su botón y su horario, y después el índice. Lo que todavía no existe se nombra una sola vez. */
export function Footer({ contact, channels, links }: { contact: Site['contact']; channels: Site['channels']; links: NavLink[] }) {
  const { open: apps, soon: appsSoon } = sortOut(channels);
  const found: { href: string; label: string; Icon: Icon }[] = [...SOCIAL.flatMap(([key, label, Icon]) => (contact[key] ? [{ href: contact[key], label, Icon }] : [])), ...apps.map(({ app, url, label }) => ({ href: url, label, Icon: APP_ICONS[app] }))];
  const soon: { label: string; Icon: Icon }[] = [...appsSoon.map((app) => ({ label: APPS[app], Icon: APP_ICONS[app] })), ...SOCIAL.flatMap(([key, label, Icon]) => (contact[key] ? [] : [{ label, Icon }]))];
  // Gestiones y Preguntas solo si la página las tiene
  const index: [string, string, NavLink[]][] = [
    ['pie-vender', 'Vender', links.filter((l) => ['/catalogo', '/#gestiones', '/referidos'].includes(l.href))],
    ['pie-aprender', 'Aprender', [...links.filter((l) => l.href === '/capacitaciones'), { href: '/unirme', label: 'Únete' }, ...links.filter((l) => l.href === '/#preguntas')]],
    ['pie-empresa', 'ATHENEA+', [{ href: '/#nosotros', label: 'Nosotros' }, { href: '/politica-privacidad', label: 'Privacidad' }, { href: '/terminos', label: 'Términos' }]],
  ];
  return (
    <footer id="contacto" className="foot bg-night text-mist max-lg:pb-(--tabs)">
      <Wrap className="grid gap-x-8 gap-y-8 pt-16 pb-10 md:grid-cols-4 md:pt-24 md:pb-14">
        <div className="md:col-span-2 lg:col-span-3">
          <H2 className="text-balance text-white">Pregunta antes de vender</H2>
          <p className="mt-4 max-w-[46ch] text-lead text-pretty md:mt-5">Te respondemos en el chat de la página. Entras solo con tu cédula, y ahí mismo sigues tus pedidos.</p>
          <Contact className={siteButton('cyan', 'mt-7')}>Preguntar por chat</Contact>
        </div>
        <div className="md:col-span-2 lg:col-span-1 lg:pt-2.5">
          <Attention hours={contact.hours} />
          <dl className="mt-3 grid grid-cols-2 gap-x-8 gap-y-3 lg:grid-cols-1">
            {groupHours(contact.hours).map((h) => <div key={h.days}><dt className="text-sm">{h.days}</dt><dd className="tnum text-white">{h.time}</dd></div>)}
          </dl>
        </div>
      </Wrap>
      <Wrap><div className="grid gap-x-8 border-t border-white/10 pt-6 pb-8 max-md:grid-cols-2 md:grid-cols-4 md:pt-12 md:pb-14">
        {index.map(([id, title, items]) => <Column key={id} id={id} title={title} items={items} />)}
        <div className="max-md:col-span-full max-md:mt-6">
          <p id="pie-redes" className="font-medium text-white max-md:sr-only">Síguenos</p>
          {/* En celular, solo el dibujo, en su círculo */}
          <ul aria-labelledby="pie-redes" className="max-md:flex max-md:flex-wrap max-md:gap-2.5 md:mt-2">
            {found.map(({ href, label, Icon }) => <li key={href}><a href={href} target="_blank" rel="noopener" className={`${LINK} max-md:size-11 max-md:justify-center max-md:rounded-full max-md:border max-md:border-white/20`}><Icon size={20} aria-hidden className="shrink-0 text-white" /><span className="max-md:sr-only">{label}</span></a></li>)}
          </ul>
          {soon.length ? (
            <div className="mt-5 text-sm md:mt-4">
              <p id="pie-pronto">Muy pronto también en</p>
              <ul aria-labelledby="pie-pronto" className="mt-2.5 flex flex-wrap gap-3.5 text-mist/70">{soon.map(({ label, Icon }) => <li key={label} title={label}><Icon size={20} aria-hidden /><span className="sr-only">{label}</span></li>)}</ul>
            </div>
          ) : null}
        </div>
      </div></Wrap>
      {/* Abajo a la derecha flota el botón del chat: en celular le queda al lado el logo, que va de último, y en computador la fila termina antes */}
      <Wrap><div className="flex flex-col gap-x-10 gap-y-3 border-t border-white/10 py-6 text-sm whitespace-nowrap lg:flex-row lg:items-center lg:py-8 lg:max-[84rem]:pr-16">
        <Link href="/" aria-label="ATHENEA+, inicio" className="shrink-0 self-start max-lg:order-last max-lg:mt-4 lg:mr-auto"><img src="/brand/wordmark.svg" alt="" width={122} height={35} loading="lazy" className="h-[35px] w-auto" /></Link>
        <p className="tnum">© {new Date().getFullYear()} HARS GROUP · NIT 902.035.125-5</p>
        <a href={SIC} target="_blank" rel="noopener" className="transition-colors duration-200 hover:text-white">Superintendencia de Industria y Comercio</a>
      </div></Wrap>
    </footer>
  );
}
