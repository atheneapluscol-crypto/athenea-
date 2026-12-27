import { IconChecks } from '@tabler/icons-react';
import type { CSSProperties } from 'react';

const step = (i: number) => ({ '--i': i }) as CSSProperties;

/** Muestra de lo que pasa en WhatsApp. El primer mensaje usa el mismo formato que arma la API. */
export function Chat() {
  return (
    <figure>
      <div className="chat flex flex-col gap-3 rounded-3xl bg-night p-5 text-[0.9375rem] leading-relaxed text-white md:p-8">
        <div style={step(0)} className="ml-auto max-w-[88%] rounded-2xl rounded-br-md bg-azure px-4 py-3">
          <p>Hola ATHENEA+. Me interesa esto (consulta <span className="font-semibold text-cyan">K7M2XQ4P</span>):</p>
          <p>• 1 x Game Pass Ultimate (30 días): $ 37.000</p>
          <span className="mt-1 flex justify-end text-cyan"><IconChecks size={16} aria-label="Leído" /></span>
        </div>
        <div style={step(1)} className="mr-auto max-w-[88%] rounded-2xl rounded-bl-md bg-night-up px-4 py-3"><p>¡Hola! Ya veo tu consulta K7M2XQ4P. Está disponible, ¿te lo dejo listo?</p></div>
        <div style={step(2)} className="ml-auto max-w-[88%] rounded-2xl rounded-br-md bg-azure px-4 py-3"><p>Perfecto, mi cliente la quiere.</p></div>
      </div>
      <figcaption className="mt-3 text-sm text-muted">Conversación de ejemplo.</figcaption>
    </figure>
  );
}
