'use client';
import { IconCheck, IconChevronDown, IconSearch } from '@tabler/icons-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { count } from '@/lib/format';
import { cx } from './ui';

export interface Option { value: string; label: string; depth?: number; count?: number; /** Lo que muestra el botón cuando está elegida. */ full?: string }

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Todas las palabras, en cualquier orden y sin importar tildes. */
export const matches = (option: Option, text: string) => { const where = fold(option.full ?? option.label); return fold(text).split(/\s+/).every((word) => where.includes(word)); };

/** Menú propio: el del sistema se ve distinto en cada equipo. Con muchas opciones se busca escribiendo; con `custom` se acepta lo escrito. */
export function Picker({ label, value, options, onChange, placeholder, custom = false, quiet = false, invalid, disabled, id, className, icon, align = 'left' }: {
  label: string; value: string; options: Option[]; onChange: (value: string) => void; placeholder?: string; custom?: boolean; quiet?: boolean; invalid?: boolean; disabled?: boolean; id?: string; className?: string; icon?: ReactNode; align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const [up, setUp] = useState(false);
  const root = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), focus = useRef<HTMLElement>(null);
  const list = useId();
  const searchable = custom || options.length > 9;
  const typed = text.trim();
  const found = typed ? options.filter((o) => matches(o, typed)) : options;
  const shown = custom && typed && !options.some((o) => fold(o.label) === fold(typed)) ? [...found, { value: typed, label: `Usar “${typed}”` }] : found;
  const current = options.find((o) => o.value === value);
  const chosen = current && (value || !placeholder) ? current.full ?? current.label : custom ? value : '';

  const show = () => {
    const box = button.current!.getBoundingClientRect();
    setUp(window.innerHeight - box.bottom < 340 && box.top > window.innerHeight - box.bottom);
    setText(''); setAt(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true);
  };
  const close = (back = true) => { setOpen(false); if (back) button.current?.focus({ preventScroll: true }); };
  const pick = (option?: Option) => { if (!option) return; close(); if (option.value !== value) onChange(option.value); };

  useLayoutEffect(() => { if (open) focus.current?.focus({ preventScroll: true }); }, [open]);
  useEffect(() => { if (open) document.getElementById(`${list}-${at}`)?.scrollIntoView({ block: 'nearest' }); }, [open, at, list]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Tab') return setOpen(false);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return close(); }
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); return pick(shown[at]); }
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, ...(searchable ? {} : { Home: 0, End: shown.length - 1 }) }[e.key];
    if (to !== undefined && shown.length) { e.preventDefault(); setAt((to + shown.length) % shown.length); }
  };
  const combo = { 'aria-controls': list, 'aria-activedescendant': shown.length ? `${list}-${at}` : undefined };

  return (
    <div ref={root} className={cx('relative min-w-0', className)}>
      <button ref={button} id={id} type="button" disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-invalid={invalid} aria-label={`${label}: ${chosen || placeholder || 'sin elegir'}`}
        onClick={() => (open ? close() : show())} onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); show(); } }}
        className={cx('group flex h-9 w-full min-w-0 items-center gap-1.5 rounded-lg font-medium transition-colors duration-150 disabled:opacity-50 pointer-coarse:h-11',
          quiet ? 'px-2.5 hover:bg-ink/6 aria-expanded:bg-ink/6' : 'border border-line-strong bg-sheet pr-2.5 pl-3 hover:border-ink/35 aria-expanded:border-ink/50 aria-invalid:border-bad', chosen ? 'text-ink' : 'text-muted')}>
        {icon}<span className="min-w-0 flex-1 truncate text-left">{chosen || placeholder}</span>
        <IconChevronDown size={15} aria-hidden className="shrink-0 text-muted transition-transform duration-200 ease-out group-aria-expanded:rotate-180" />
      </button>
      {open ? (
        <div className={cx('menu absolute z-30 w-max min-w-full max-w-[min(23rem,calc(100vw-2.5rem))] rounded-xl border border-line bg-sheet p-1 text-text shadow-float', align === 'right' ? 'right-0' : 'left-0', up ? 'bottom-full mb-1.5' : 'top-full mt-1.5')} onKeyDown={keys}>
          {searchable ? (
            <div className="relative mb-1 border-b border-line pb-1">
              <IconSearch size={15} aria-hidden className="absolute top-2.5 left-2.5 text-muted" />
              <input ref={focus as React.RefObject<HTMLInputElement>} role="combobox" aria-expanded aria-autocomplete="list" {...combo} aria-label={custom ? `Buscar o escribir: ${label}` : `Buscar: ${label}`} placeholder={custom ? 'Busca o escribe otra' : 'Buscar'} value={text} maxLength={60}
                onChange={(e) => { setText(e.target.value); setAt(0); }} className="h-9 w-full min-w-52 bg-transparent pr-2 pl-8 text-ink outline-none pointer-coarse:text-[1rem]" />
            </div>
          ) : null}
          <ul ref={searchable ? undefined : focus as React.RefObject<HTMLUListElement>} tabIndex={searchable ? undefined : -1} id={list} role="listbox" aria-label={label} {...(searchable ? {} : combo)} className="max-h-72 overflow-y-auto outline-none [scrollbar-width:thin]">
            {shown.map((o, i) => (
              <li key={o.value} id={`${list}-${i}`} role="option" aria-selected={o.value === value} onPointerMove={() => setAt(i)} onClick={() => pick(o)}
                style={{ paddingLeft: `${0.625 + (typed ? 0 : (o.depth ?? 0) * 0.875)}rem` }}
                className={cx('flex min-h-8 cursor-pointer items-center gap-3 rounded-lg py-1.5 pr-2.5 pointer-coarse:min-h-11', i === at && 'bg-ink/6', (o.value === value || o.depth === 0) && 'font-medium text-ink')}>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{typed ? o.full ?? o.label : o.label}</span>
                {o.value === value ? <IconCheck size={16} aria-hidden className="shrink-0 text-brand" /> : o.count === undefined ? null : <span className="tnum text-xs text-muted">{count(o.count)}</span>}
              </li>
            ))}
            {shown.length ? null : <li className="px-2.5 py-3 text-muted">Nada con “{typed}”</li>}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
