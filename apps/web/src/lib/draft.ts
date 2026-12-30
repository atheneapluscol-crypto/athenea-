import { useLayoutEffect, useRef, useState } from 'react';

/** Lo que se está escribiendo, frente a lo último guardado. */
export function useDraft<T extends object>(start: T | (() => T)) {
  const [saved, setSaved] = useState(start), [form, setForm] = useState(saved);
  const latest = useRef(form);
  useLayoutEffect(() => { latest.current = form; });
  /**
   * `sent` ya se guardó y quedó como `stored`. Lo que se haya escrito mientras tanto no se borra: sigue ahí, sin guardar.
   * Devuelve si no se escribió nada. `sum` pone lo escrito sobre lo guardado, si hace falta acomodarlo.
   */
  const settle = (sent: T, stored: T, sum = (written: T) => written) => {
    const quiet = latest.current === sent;
    setSaved(stored); setForm((f) => (f === sent ? stored : sum(f)));
    return quiet;
  };
  return { saved, setSaved, form, setForm, settle, dirty: JSON.stringify(form) !== JSON.stringify(saved) };
}
