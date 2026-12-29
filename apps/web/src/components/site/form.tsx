import { useId, type ComponentProps, type ReactNode } from 'react';

const FIELD = 'block w-full rounded-xl border border-line-strong bg-white px-4 text-base text-ink transition-colors duration-150 hover:border-ink/45 aria-invalid:border-bad';
export type Errors = Partial<Record<string, string>>;

export function Field({ label, optional, error, area, className = '', ...input }: { label: string; optional?: boolean; error?: string; area?: boolean; className?: string } & ComponentProps<'input'>) {
  const id = useId();
  const props = { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? `${id}-e` : undefined, required: !optional };
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block font-medium text-ink">{label}{optional ? <span className="font-normal text-muted"> (opcional)</span> : null}</label>
      {area ? <textarea {...props} {...(input as unknown as ComponentProps<'textarea'>)} rows={3} className={`${FIELD} resize-y py-3`} /> : <input {...props} {...input} className={`${FIELD} h-12`} />}
      {error ? <p id={`${id}-e`} className="mt-1.5 text-sm text-bad">{error}</p> : null}
    </div>
  );
}

/** El permiso para usar los datos, siempre sin marcar. */
export const Consent = ({ checked, error, onChange, children }: { checked: boolean; error?: string; onChange: (on: boolean) => void; children: ReactNode }) => (
  <>
    <label className="flex max-w-[60ch] cursor-pointer items-start gap-3">
      <input type="checkbox" checked={checked} aria-invalid={error ? true : undefined} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-5 shrink-0 cursor-pointer" />
      <span className="text-pretty text-text">{children}</span>
    </label>
    {error ? <p className="mt-1.5 pl-8 text-sm text-bad">{error}</p> : null}
  </>
);

/** Los diez números de un celular, sin el 57. */
export const phoneDigits = (phone: string) => phone.replace(/\D/g, '').replace(/^57(?=\d{10}$)/, '');
export const PHONE_ERROR = 'Escribe los 10 números';
/** Lleva a lo primero que hay que corregir. */
export const focusWrong = (form: HTMLFormElement | null) => { requestAnimationFrame(() => form?.querySelector<HTMLElement>('[aria-invalid], [data-wrong]')?.focus()); };
