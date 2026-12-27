import { IconBrandFacebook, IconBrandInstagram, IconBrandTiktok, IconBrandWhatsapp } from '@tabler/icons-react';
import Link from 'next/link';
import { groupHours, whatsappLink } from '@/lib/copy';
import type { Site } from '@/lib/types';
import { Attention } from './attention';
import type { NavLink } from './header';
import { H2, siteButton, Wrap } from './parts';

export function Footer({ contact, links }: { contact: Site['contact']; links: NavLink[] }) {
  const social = [
    { url: contact.instagram, label: 'Instagram', Icon: IconBrandInstagram },
    { url: contact.facebook, label: 'Facebook', Icon: IconBrandFacebook },
    { url: contact.tiktok, label: 'TikTok', Icon: IconBrandTiktok },
  ].filter((s) => s.url);
  const phone = contact.whatsapp.replace(/^57(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3');
  return (
    <footer id="contacto" className="bg-night text-mist">
      <Wrap className="grid gap-x-16 gap-y-12 pt-20 pb-16 md:grid-cols-[1.3fr_1fr] md:pt-28">
        <div>
          <H2 className="max-w-[14ch] text-white">Pregunta antes de vender</H2>
          <p className="mt-4 max-w-[40ch] text-lead text-pretty md:mt-5">Resolvemos dudas de precios, disponibilidad y comisiones por WhatsApp.</p>
          <a href={whatsappLink(contact.whatsapp)} target="_blank" rel="noopener" className={siteButton('cyan', 'mt-8')}><IconBrandWhatsapp size={20} aria-hidden />Escribir al {phone}</a>
        </div>
        <div className="md:justify-self-end">
          <Attention hours={contact.hours} />
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-8 gap-y-2">
            {groupHours(contact.hours).map((h) => <div key={h.days} className="contents"><dt>{h.days}</dt><dd className="tnum text-white">{h.time}</dd></div>)}
          </dl>
          {social.length ? <ul className="mt-8 flex gap-2">{social.map(({ url, label, Icon }) => <li key={label}><a href={url!} target="_blank" rel="noopener" aria-label={`ATHENEA+ en ${label}`} className="grid size-11 place-items-center rounded-full border border-white/20 text-white transition-colors duration-200 hover:border-white/60 hover:bg-white/8"><Icon size={24} aria-hidden /></a></li>)}</ul> : null}
        </div>
      </Wrap>
      <Wrap><div className="flex flex-col gap-6 border-t border-white/10 py-8 text-sm md:flex-row md:items-center md:justify-between">
        <img src="/brand/wordmark.svg" alt="" width={122} height={35} loading="lazy" className="h-[35px] w-auto self-start" />
        <ul className="flex flex-wrap gap-x-6 gap-y-3">
          {[...links, { href: '/politica-privacidad', label: 'Privacidad' }, { href: '/terminos', label: 'Términos' }].map((l) => <li key={l.href}><Link href={l.href} className="hover:text-white hover:underline">{l.label}</Link></li>)}
        </ul>
        <p>© {new Date().getFullYear()} ATHENEA+ Distribuidores</p>
      </div></Wrap>
    </footer>
  );
}
