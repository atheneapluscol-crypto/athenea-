import { IconBrandBluesky, IconBrandFacebook, IconBrandInstagram, IconBrandLinkedin, IconBrandReddit, IconBrandThreads, IconBrandTiktok, IconBrandX, IconBrandYoutube } from '@tabler/icons-react';
import Link from 'next/link';
import { byApp, channelUrl, handle, isSoon } from '@/lib/channels';
import { groupHours } from '@/lib/copy';
import type { Site } from '@/lib/types';
import { Attention } from './attention';
import { APP_ICONS } from './app-icons';
import type { NavLink } from './header';
import { H2, Wrap } from './parts';

const SOCIAL = [
  ['instagram', 'Instagram', IconBrandInstagram], ['facebook', 'Facebook', IconBrandFacebook], ['tiktok', 'TikTok', IconBrandTiktok], ['youtube', 'YouTube', IconBrandYoutube], ['x', 'X', IconBrandX],
  ['linkedin', 'LinkedIn', IconBrandLinkedin], ['threads', 'Threads', IconBrandThreads], ['bluesky', 'Bluesky', IconBrandBluesky], ['reddit', 'Reddit', IconBrandReddit],
] as const;

const NEWS_MESSAGE = 'Hola ATHENEA+, quiero recibir novedades y promociones.';

export function Footer({ contact, channels, links }: { contact: Site['contact']; channels: Site['channels']; links: NavLink[] }) {
  const open = SOCIAL.filter(([key]) => contact[key]), coming = SOCIAL.filter(([key]) => !contact[key]);
  // El WhatsApp directo no se expone en público: el equipo escribe directo a quienes se registran.
  const groups = byApp(channels).filter((group) => group.app !== 'whatsapp');
  return (
    <footer id="contacto" className="bg-night text-mist max-lg:pb-(--tabs)">
      <Wrap className="grid gap-x-16 gap-y-12 pt-20 pb-16 md:grid-cols-[1.3fr_1fr] md:pt-28">
        <div>
          <H2 className="max-w-[14ch] text-white">Pregunta antes de vender</H2>
          <p className="mt-4 max-w-[42ch] text-lead text-pretty md:mt-5">Un solo canal de soporte en la pestaña <Link href="/soporte" className="text-white underline underline-offset-4 hover:text-cyan">Soporte</Link>. Ingresa con tu cédula para resolver dudas y seguir tus pedidos en tiempo real.</p>
          {groups.length ? (
            <div className="mt-9 border-t border-white/10 pt-7">
              <p id="canales-difusion" className="text-sm font-medium text-white">Canales de comunicación y novedades</p>
              <ul aria-labelledby="canales-difusion" className="mt-4 grid gap-x-8 gap-y-6 sm:grid-cols-3">
                {groups.map((group) => {
                  const Icon = APP_ICONS[group.app];
                  return (
                    <li key={group.app}>
                      <p className="flex items-center gap-2 font-medium text-white"><Icon size={20} aria-hidden className="text-cyan" />{group.name}</p>
                      <ul className="mt-1.5 max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-5">{group.channels.map((channel, i) => (
                        <li key={i}>{isSoon(channel) ? <p className="py-1.5 leading-snug">{channel.name}<span className="block text-sm">{handle(channel)}</span></p> : <a href={channelUrl(channel, NEWS_MESSAGE)} target="_blank" rel="noopener" className="block py-1.5 leading-snug transition-colors duration-200 hover:text-white">{channel.name}<span className="tnum block truncate text-sm">{handle(channel)}</span></a>}</li>
                      ))}</ul>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </div>
        <div className="md:justify-self-end">
          <Attention hours={contact.hours} />
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-8 gap-y-2">
            {groupHours(contact.hours).map((h) => <div key={h.days} className="contents"><dt>{h.days}</dt><dd className="tnum text-white">{h.time}</dd></div>)}
          </dl>
          {open.length ? <ul aria-label="Redes sociales" className="mt-8 flex flex-wrap gap-2">{open.map(([key, label, Icon]) => <li key={key}><a href={contact[key]!} target="_blank" rel="noopener" aria-label={`ATHENEA+ en ${label}`} className="grid size-11 place-items-center rounded-full border border-white/20 text-white transition-colors duration-200 hover:border-white/60 hover:bg-white/8"><Icon size={24} aria-hidden /></a></li>)}</ul> : null}
          {coming.length ? (
            <div className="mt-6 text-sm">
              <p id="redes-pronto">Muy pronto también en</p>
              <ul aria-labelledby="redes-pronto" className="mt-2.5 flex flex-wrap gap-x-4 gap-y-3 text-mist/70">{coming.map(([key, label, Icon]) => <li key={key} title={label}><Icon size={24} aria-hidden /><span className="sr-only">{label}</span></li>)}</ul>
            </div>
          ) : null}
        </div>
      </Wrap>
      <Wrap><div className="flex flex-col gap-6 border-t border-white/10 py-8 text-sm md:flex-row md:items-center md:justify-between">
        <img src="/brand/wordmark.svg" alt="" width={122} height={35} loading="lazy" className="h-[35px] w-auto self-start" />
        <ul className="flex flex-wrap gap-x-6 gap-y-3">
          {[...links, { href: '/#nosotros', label: 'Nosotros' }, { href: '/politica-privacidad', label: 'Privacidad' }, { href: '/terminos', label: 'Términos' }].map((l) => <li key={l.href}><Link href={l.href} className="hover:text-white hover:underline">{l.label}</Link></li>)}
        </ul>
        <p>© {new Date().getFullYear()} ATHENEA+ Distribuidores</p>
      </div></Wrap>
    </footer>
  );
}
