import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from './ui';

/** Un código recién creado: es la única vez que se ve. */
export const NewCode = ({ code, onDone, children }: { code: string; onDone: () => void; children: ReactNode }) => (
  <div role="status" className="flex max-w-md flex-col gap-4">
    <p className="text-muted">{children}</p>
    <p className="tnum rounded-xl border border-line bg-wash px-4 py-3 text-lg font-semibold tracking-[0.06em] text-ink select-all">{code}</p>
    <p className="flex gap-2"><Button variant="primary" onClick={() => void navigator.clipboard.writeText(code).then(() => toast.success('Código copiado'), () => toast.error('No se pudo copiar. Selecciónalo y cópialo a mano.'))}>Copiar código</Button><Button variant="ghost" onClick={onDone}>Ya lo guardé</Button></p>
  </div>
);
