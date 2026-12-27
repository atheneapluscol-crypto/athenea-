'use client';
import { IconBrandWhatsapp, IconChecks } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';

const STEPS = [
  { title: 'Elige qué vas a ofrecer', text: 'Busca en el catálogo y escoge el plazo. No necesitas cuenta ni contraseña.' },
  { title: 'Consulta por WhatsApp', text: 'Un botón abre el chat con el producto y un código. Así sabemos de qué hablas desde el primer mensaje.' },
  { title: 'Cierra con tu cliente', text: 'Confirmamos precio y disponibilidad en el chat, y la venta queda lista ahí mismo.' },
];
const OPTIONS = [['30 días', '$ 37.000'], ['60 días', '$ 65.000'], ['120 días', '$ 120.000']];
/** Cuánto se queda en cada paso antes de seguir solo. */
const PACE = [2200, 2600];
const LAST = STEPS.length - 1;

/**
 * Una venta de principio a fin. Corre una vez al llegar a ella y se queda en el último paso; tocar un paso lleva a ese momento.
 * El servidor la entrega terminada: sin JavaScript, o con movimiento reducido, se ve completa.
 */
export function Sale() {
  const [step, setStep] = useState(LAST);
  const [auto, setAuto] = useState(false);
  const scene = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let first = true;
    const watch = new IntersectionObserver(([entry]) => {
      // Si ya estaba a la vista al cargar, no se devuelve: solo se prepara cuando aún no se ha visto
      if (entry!.isIntersecting) { watch.disconnect(); if (!first) setAuto(true); } else if (first) setStep(0);
      first = false;
    }, { threshold: 0.45 });
    watch.observe(scene.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!auto || step === LAST) return;
    const wait = setTimeout(() => setStep(step + 1), PACE[step]);
    return () => clearTimeout(wait);
  }, [auto, step]);

  return (
    <div className="grid gap-x-5 gap-y-12 lg:grid-cols-3">
      <ol className="lg:pr-8">
        {STEPS.map((s, i) => (
          <li key={s.title} className="sale-step" data-on={i === step}>
            <h3><button type="button" aria-current={i === step ? 'step' : undefined} onClick={() => { setAuto(false); setStep(i); }} className="w-full py-3 text-left font-display text-[1.625rem] leading-[1.12] font-medium tracking-[-0.025em] text-balance">{s.title}</button></h3>
            <div className="sale-text"><p className="max-w-[36ch] overflow-hidden text-pretty text-text">{s.text}</p></div>
          </li>
        ))}
      </ol>
      <figure className="lg:col-span-2">
        <div ref={scene} data-step={step} role="img" aria-label="Ejemplo de una venta: eliges el plazo de Game Pass Ultimate, la consulta llega a WhatsApp con su código y respondemos que está disponible." className="sale">
          <div className="sale-pick">
            <p className="font-display text-[1.625rem] leading-tight font-medium tracking-[-0.025em] text-ink md:text-[2rem]">Game Pass Ultimate</p>
            <div className="mt-6 grid gap-2.5 sm:grid-cols-3">{OPTIONS.map(([term, price], i) => <span key={term} className={`tnum flex justify-between gap-3 rounded-2xl border px-4 py-3 sm:block ${i ? 'border-line-strong' : 'border-brand bg-brand-wash text-ink'}`}><span className="block text-muted">{term}</span><span className="block font-medium text-ink sm:mt-0.5 sm:text-lg">{price}</span></span>)}</div>
            <span className="sale-press mt-6 inline-flex h-13 items-center gap-2.5 rounded-full bg-ink px-6 font-medium text-white"><IconBrandWhatsapp size={21} aria-hidden />Consultar por WhatsApp</span>
          </div>
          <div className="sale-chat">
            <div className="say say-mine sale-ask">
              <p>Hola ATHENEA+. Me interesa esto (consulta <span className="font-semibold text-cyan">K7M2XQ4P</span>):</p>
              <p className="tnum">• 1 x Game Pass Ultimate (30 días): $ 37.000</p>
              <IconChecks size={21} aria-hidden className="sale-read mt-1 ml-auto" />
            </div>
            <div className="say say-theirs sale-reply">
              <p>¡Hola! Ya veo tu consulta K7M2XQ4P. Está disponible, ¿te lo dejo listo?</p>
              <span aria-hidden className="sale-typing"><i /><i /><i /></span>
            </div>
            <div className="say say-mine sale-close"><p>Perfecto, mi cliente la quiere.</p></div>
          </div>
        </div>
        <figcaption className="mt-6 text-sm text-muted">Conversación de ejemplo.</figcaption>
      </figure>
    </div>
  );
}
