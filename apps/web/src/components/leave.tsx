'use client';
import { useEffect, useRef } from 'react';
import { Button, Dialog } from './ui';

/** Pregunta qué hacer con lo escrito antes de ir a otra parte. */
export const LeaveDialog = ({ to, name, busy = false, onStay, onDiscard, onSave }: { to?: string; name: string; /** Todavía sube un archivo o termina de guardar lo de antes: hay que esperarlo. */ busy?: boolean; onStay: () => void; onDiscard: (to: string) => void; onSave: (to: string) => void }) => (
  <Dialog open={Boolean(to)} title="Tienes cambios sin guardar" onClose={onStay} actions={<>
    <Button variant="ghost" className="mr-auto -ml-3" onClick={onStay}>Quedarme</Button>
    <Button onClick={() => onDiscard(to!)}>Descartar</Button>
    <Button variant="primary" autoFocus loading={busy} onClick={() => onSave(to!)}>Guardar y salir</Button>
  </>}>{name} todavía no tiene lo último que escribiste.</Dialog>
);

/** Ctrl + Enter guarda desde cualquier campo. */
export function useSubmitKey(submit: () => void) {
  const latest = useRef(submit);
  useEffect(() => { latest.current = submit; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); latest.current(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
