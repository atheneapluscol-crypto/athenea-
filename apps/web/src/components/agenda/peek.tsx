'use client';
import { IconCopy, IconExternalLink, IconLink, IconPencil, IconRepeat, IconTrash, IconUser, IconX } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { Item } from '@/lib/agenda';
import { platform } from '@/lib/live';
import { Button, buttonClass, cx } from '../ui';
import { LinkField } from './fields';
import { Float } from './float';
import { dayName, slotName, stateOf, when } from './parts';

/** Lo que se ve al tocar algo: de qué se trata y lo que más se hace con eso. */
export function PeekCard({ item, from, now, today, usual, following, onLink, onToggle, onEdit, onAgain, onDelete, onOutside, onClose }: {
  item: Item; from: 'item' | 'row'; now: number; today: string; usual?: string; following: number; onLink: (url: string) => Promise<boolean>; onToggle: () => void; onEdit: () => void; onAgain: () => void; onDelete: () => void; onOutside: (target: Element) => void; onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null), [link, setLink] = useState(''), [saving, setSaving] = useState(false);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  const session = item.kind === 'session' ? item.session : undefined, { over, live, urgent, late, done } = stateOf({ ...item, item }, now), url = session?.joinUrl;
  const save = async () => { setSaving(true); if (await onLink(link.trim())) setLink(''); setSaving(false); };
  return (
    <Float anchor={`[data-${from}="${item.key}"]`} follow={`${item.day}${item.time}${item.minutes}`} label={item.title} onOutside={onOutside} onClose={onClose} className="sm:w-[21rem]">
      <div ref={ref} tabIndex={-1} className="p-4 outline-none max-sm:pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="-mt-1.5 -mr-1.5 mb-1 flex items-center">
          <p className={cx('mr-auto flex items-center gap-1.5 text-xs font-medium', live ? 'text-brand' : late || urgent ? 'text-warn' : 'text-muted')}>{live ? <span aria-hidden className="size-1.5 rounded-full bg-current" /> : null}{session ? over ? 'Ya terminó' : when(item, now) : done ? 'Hecho' : late ? 'Atrasado' : 'Pendiente'}</p>
          <Button variant="ghost" size="icon" aria-label="Editar" title="Editar" onClick={onEdit}><IconPencil size={17} /></Button>
          {session ? <Button variant="ghost" size="icon" aria-label="Programar otra igual" title="Programar otra igual" onClick={onAgain}><IconCopy size={17} /></Button> : null}
          <Button variant="ghost" size="icon" aria-label="Eliminar" title="Eliminar" onClick={onDelete}><IconTrash size={17} /></Button>
          <Button variant="ghost" size="icon" aria-label="Cerrar" title="Cerrar" onClick={onClose}><IconX size={18} /></Button>
        </div>
        <h2 className={cx('text-lg leading-snug [overflow-wrap:anywhere]', done && 'text-muted line-through')}>{item.title}</h2>
        <p className="tnum mt-0.5 text-text">{dayName(item.day, today)}, {slotName(item, item.kind).toLowerCase()}</p>
        {session ? (
          <>
            {session.host || following ? <ul className="mt-2.5 space-y-1 text-muted">
              {session.host ? <li className="flex gap-2"><IconUser size={16} aria-hidden className="mt-0.5 shrink-0" /><span>La dicta {session.host}</span></li> : null}
              {following ? <li className="flex gap-2"><IconRepeat size={16} aria-hidden className="mt-0.5 shrink-0" />{following === 1 ? 'Se repite una semana más' : `Se repite ${following} semanas más`}</li> : null}
            </ul> : null}
            {session.description ? <p className="mt-2.5 line-clamp-4 whitespace-pre-line text-text">{session.description}</p> : null}
            {url ? (
              <div className="mt-4 flex gap-2">
                {over ? null : <a href={url} target="_blank" rel="noopener" className={cx(buttonClass({ variant: 'primary' }), 'min-w-0 flex-1')}><IconExternalLink size={16} aria-hidden className="shrink-0" /><span className="truncate">Entrar a {platform(url)}</span></a>}
                <Button onClick={() => void navigator.clipboard.writeText(url).then(() => toast.success('Enlace copiado'), () => toast.error('No se pudo copiar'))}><IconLink size={16} aria-hidden />Copiar enlace</Button>
              </div>
            ) : over ? null : (
              <form noValidate className="mt-4 border-t border-line pt-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
                <p className={cx('mb-1.5 font-medium', urgent ? 'text-warn' : 'text-ink')}>Falta el enlace para entrar</p>
                <LinkField aria-label="Enlace para entrar" value={link} usual={usual} onChange={setLink} />
                {link.trim() ? <Button type="submit" variant="primary" className="mt-2 w-full" loading={saving}>Guardar el enlace</Button> : null}
              </form>
            )}
          </>
        ) : <Button className="mt-4 w-full" variant={done ? 'secondary' : 'primary'} onClick={onToggle}>{done ? 'Volver a dejarlo pendiente' : 'Marcar como hecho'}</Button>}
      </div>
    </Float>
  );
}
