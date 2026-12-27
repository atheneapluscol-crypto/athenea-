'use client';
import { IconAlertCircle, IconCheck, IconChevronDown, IconChevronLeft, IconChevronRight, IconPhoto, IconSearch } from '@tabler/icons-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { count } from '@/lib/format';

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

const BUTTON = 'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap select-none transition-[background-color,border-color,transform,opacity] duration-150 active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100';
const VARIANTS = {
  primary: 'bg-ink text-white shadow-button hover:bg-ink-soft',
  secondary: 'border border-line-strong bg-sheet text-ink shadow-button hover:bg-wash',
  ghost: 'text-text hover:bg-ink/6',
  danger: 'border border-line-strong bg-sheet text-bad hover:border-bad/40 hover:bg-bad-wash',
};
const SIZES = { md: 'h-9 px-3.5', sm: 'h-8 px-3', icon: 'size-9 pointer-coarse:size-10' };
type Look = { variant?: keyof typeof VARIANTS; size?: keyof typeof SIZES };
export const buttonClass = ({ variant = 'secondary', size = 'md' }: Look = {}) => cx(BUTTON, VARIANTS[variant], SIZES[size]);

export function Button({ variant, size, loading, className, children, disabled, type = 'button', ...props }: ComponentProps<'button'> & Look & { loading?: boolean }) {
  return (
    <button type={type} aria-busy={loading} disabled={disabled || loading} className={cx(buttonClass({ variant, size }), className)} {...props}>
      {loading ? <span className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden /> : null}{children}
    </button>
  );
}
export const LinkButton = ({ variant, size, className, ...props }: ComponentProps<typeof Link> & Look) => <Link className={cx(buttonClass({ variant, size }), className as string)} {...props} />;

const TONES = { ok: 'bg-ok-wash text-ok', warn: 'bg-warn-wash text-warn', bad: 'bg-bad-wash text-bad', info: 'bg-brand-wash text-brand', idle: 'bg-ink/6 text-muted' };
export type Tone = keyof typeof TONES;
export const Badge = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <span className={cx('inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-2 text-xs font-medium whitespace-nowrap', TONES[tone])}>
    <span className="size-1.5 rounded-full bg-current" aria-hidden />{children}
  </span>
);

export function PageHeader({ title, description, children, back }: { title: ReactNode; description?: ReactNode; children?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        {back ? <Link href={back.href} className="mb-1.5 -ml-1 inline-flex items-center gap-0.5 rounded text-muted hover:text-ink"><IconChevronLeft size={16} />{back.label}</Link> : null}
        <h1 className="text-xl tracking-[-0.015em]">{title}</h1>
        {description ? <p className="mt-1 max-w-[70ch] text-muted">{description}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </header>
  );
}

/** Marco con línea fina. Es el único contenedor del panel; no se anida. */
export const Frame = ({ className, ...props }: ComponentProps<'div'>) => <div className={cx('overflow-hidden rounded-xl border border-line bg-sheet', className)} {...props} />;

export function Section({ title, description, children, action }: { title: string; description?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="border-t border-line pt-6 first:border-0 first:pt-0">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div><h2 className="text-base">{title}</h2>{description ? <p className="mt-0.5 max-w-[65ch] text-muted">{description}</p> : null}</div>{action}
      </div>
      {children}
    </section>
  );
}

export function Field({ label, hint, error, children, className }: { label: string; hint?: ReactNode; error?: string; children: (props: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode; className?: string }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block font-medium text-ink">{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': note ? `${id}-n` : undefined })}
      {note ? <p id={`${id}-n`} className={cx('mt-1.5 text-xs', error ? 'text-bad' : 'text-muted')}>{note}</p> : null}
    </div>
  );
}
export const Input = ({ className, ...props }: ComponentProps<'input'>) => <input className={cx('field h-9', className)} {...props} />;
export const Textarea = ({ className, ...props }: ComponentProps<'textarea'>) => <textarea className={cx('field block min-h-20 resize-y', className)} {...props} />;
export const Select = ({ className, wrapperClass, ...props }: ComponentProps<'select'> & { wrapperClass?: string }) => (
  <span className={cx('relative block', wrapperClass)}>
    <select className={cx('field h-9 appearance-none truncate pr-8', className)} {...props} />
    <IconChevronDown size={15} className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-muted" aria-hidden />
  </span>
);
export const Checkbox = ({ className, indeterminate, ...props }: Omit<ComponentProps<'input'>, 'type'> & { indeterminate?: boolean }) => (
  <input type="checkbox" ref={(el) => { if (el) el.indeterminate = Boolean(indeterminate); }} className={cx('size-4 shrink-0 cursor-pointer rounded', className)} {...props} />
);
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={cx('relative h-5 w-9 shrink-0 rounded-full transition-colors duration-150 before:absolute before:-inset-2.5', checked ? 'bg-brand' : 'bg-line-strong')}>
      <span className={cx('absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow-button transition-transform duration-200 ease-out', checked && 'translate-x-4')} />
    </button>
  );
}

export function Search({ value, onSearch, placeholder, className }: { value: string; onSearch: (value: string) => void; placeholder: string; className?: string }) {
  const [text, setText] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  const latest = useRef(onSearch);
  useEffect(() => { latest.current = onSearch; });
  useEffect(() => { if (document.activeElement !== ref.current) setText(value); }, [value]);
  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(() => latest.current(text.trim()), 250);
    return () => clearTimeout(timer);
  }, [text, value]);
  useEffect(() => {
    const focus = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); ref.current?.focus(); ref.current?.select(); } };
    window.addEventListener('keydown', focus);
    return () => window.removeEventListener('keydown', focus);
  }, []);
  return (
    <div className={cx('relative', className)}>
      <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" aria-hidden />
      <input ref={ref} type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} maxLength={80}
        className="field h-9 pr-16 pl-8.5 [&::-webkit-search-cancel-button]:hidden" />
      <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-line px-1.5 font-sans text-xs text-muted pointer-coarse:hidden">Ctrl K</kbd>
    </div>
  );
}

export function Tabs({ items, value, onChange }: { items: { value: string; label: string; count?: number }[]; value: string; onChange: (value: string) => void }) {
  return (
    <div className="flex overflow-x-auto border-b border-line bg-wash px-1.5 pt-1.5 [scrollbar-width:none]" role="group" aria-label="Filtrar por estado">
      {items.map((t) => (
        <button key={t.value} type="button" aria-pressed={t.value === value} onClick={() => onChange(t.value)}
          className={cx('-mb-px flex h-9 items-center gap-1.5 rounded-t-lg border border-b-0 px-3 font-medium whitespace-nowrap transition-colors duration-150 -outline-offset-2',
            t.value === value ? 'border-line bg-sheet text-ink' : 'border-transparent text-muted hover:text-ink')}>
          {t.label}{t.count === undefined ? null : <span className="tnum text-xs text-muted">{count(t.count)}</span>}
        </button>
      ))}
    </div>
  );
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  return (
    <nav aria-label="Páginas" className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-muted">
      <span className="tnum">{count((page - 1) * pageSize + 1)} a {count(Math.min(page * pageSize, total))} de {count(total)}</span>
      <span className="flex items-center gap-1">
        <Button variant="ghost" size="icon" aria-label="Página anterior" disabled={page <= 1} onClick={() => onPage(page - 1)}><IconChevronLeft size={16} /></Button>
        <span className="tnum px-1">Página {page} de {pages}</span>
        <Button variant="ghost" size="icon" aria-label="Página siguiente" disabled={page >= pages} onClick={() => onPage(page + 1)}><IconChevronRight size={16} /></Button>
      </span>
    </nav>
  );
}

export const Skeleton = ({ className }: { className?: string }) => <span className={cx('block animate-pulse rounded-md bg-ink/7', className)} aria-hidden />;
export const SkeletonRows = ({ rows = 8 }: { rows?: number }) => (
  <div role="status" aria-label="Cargando" className="divide-y divide-line">
    {Array.from({ length: rows }, (_, i) => <div key={i} className="flex items-center gap-4 px-4 py-3.5"><Skeleton className="size-9" /><Skeleton className="h-4 w-1/3" /><Skeleton className="ml-auto h-4 w-24" /><Skeleton className="h-7 w-20" /></div>)}
  </div>
);
export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="flex flex-col items-center px-6 py-14 text-center"><p className="text-base font-medium text-ink">{title}</p>{children ? <p className="mt-1 max-w-[46ch] text-muted">{children}</p> : null}{action ? <div className="mt-4">{action}</div> : null}</div>;
}
export const Failed = ({ error, retry }: { error: Error; retry: () => void }) => (
  <div role="alert" className="flex flex-col items-center px-6 py-14 text-center">
    <IconAlertCircle size={22} className="text-bad" /><p className="mt-2 font-medium text-ink">No se pudo cargar</p><p className="mt-1 max-w-[46ch] text-muted">{error.message}</p>
    <Button className="mt-4" onClick={retry}>Reintentar</Button>
  </div>
);

export function Thumb({ src, className }: { src?: string | null; className?: string }) {
  const [broken, setBroken] = useState<string>();
  return (
    <span className={cx('grid shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-wash text-muted', className)}>
      {/* Las imágenes pueden venir de cualquier dominio, por eso no pasan por next/image */}
      {src && broken !== src ? <img src={src} alt="" loading="lazy" decoding="async" className="size-full object-cover" onError={() => setBroken(src)} /> : <IconPhoto size={16} aria-hidden />}
    </span>
  );
}

export function Confirm({ open, title, children, action, onConfirm, onClose, loading }: { open: boolean; title: string; children: ReactNode; action: string; onConfirm: () => void; onClose: () => void; loading?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => { if (open) ref.current?.showModal(); else ref.current?.close(); }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={titleId} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl bg-sheet p-0 text-text shadow-float">
      <div className="p-6">
        <h2 id={titleId} className="text-lg">{title}</h2><div className="mt-2 text-muted">{children}</div>
        <div className="mt-6 flex justify-end gap-2"><Button autoFocus onClick={onClose}>Cancelar</Button><Button variant="danger" loading={loading} onClick={onConfirm}>{action}</Button></div>
      </div>
    </dialog>
  );
}

/** Barra fija al pie de un formulario: siempre se sabe si hay algo sin guardar. */
export function SaveBar({ dirty, saving, onSave, onDiscard, label = 'Guardar cambios' }: { dirty: boolean; saving: boolean; onSave: () => void; onDiscard: () => void; label?: string }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-5 mt-8 flex items-center justify-end gap-2 border-t border-line bg-sheet px-5 py-3 sm:-mx-8 sm:px-8">
      <span className="mr-auto flex items-center gap-1.5 text-muted" role="status">{dirty ? 'Cambios sin guardar' : <><IconCheck size={15} className="text-ok" />Todo guardado</>}</span>
      <Button variant="ghost" disabled={!dirty || saving} onClick={onDiscard}>Descartar</Button>
      <Button variant="primary" disabled={!dirty} loading={saving} onClick={onSave}>{label}</Button>
    </div>
  );
}
export { cx };
