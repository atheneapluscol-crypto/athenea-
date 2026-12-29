'use client';
import { IconCheck, IconX } from '@tabler/icons-react';
import { Chat, People, Warn, phone } from '@/components/people';
import { dateTime } from '@/lib/format';
import type { Applicant } from '@/lib/types';

/** 1234567890 -> 1.234.567.890 */
const thousands = (n: string) => n.replace(/\B(?=(\d{3})+$)/g, '.');

export default function Applicants() {
  return (
    <People<Applicant>
      title="Aspirantes" description="Personas que se postularon para vender: vieron la capacitación inicial y dejaron sus datos." path="/admin/applicants" cache="applicants" one="aspirante" search="Buscar por nombre, cédula o teléfono"
      empty="Aparecerán aquí cuando alguien termine la capacitación inicial en la página, en Únete, y deje sus datos."
      under={(a) => `${phone(a.phone)}, C.C. ${thousands(a.document)}`}
      middle={(a) => <><span className={`block truncate ${a.trained ? '' : 'text-muted'}`}>{a.trained ? 'Terminó la capacitación' : 'No la vio completa'}</span>{a.first ? <Warn>Ya se había registrado</Warn> : null}</>}
      details={(a) => (
        <>
          <Chat to={a.phone} name={a.name} text={`Hola ${a.name}, te escribimos de ATHENEA+. Recibimos tu registro para vender con nosotros.`} />
          {a.referredBy ? <p>Lo presentó {a.referredBy} como referido.</p> : null}
          {a.first ? <p>El {dateTime(a.first.createdAt)} {a.first.name} se registró con la misma cédula o el mismo número.</p> : null}
          <dl className="space-y-2.5">{a.answers.map((x) => <div key={x.question}><dt className="text-muted">{x.question}</dt><dd className="flex items-start gap-1.5 text-ink">{x.answer}{x.right === undefined ? null : x.right ? <IconCheck size={18} role="img" aria-label="Acertó" className="shrink-0 text-ok" /> : <IconX size={18} role="img" aria-label="No acertó" className="shrink-0 text-bad" />}</dd></div>)}</dl>
          <p className="text-xs text-muted">Se registró el {dateTime(a.createdAt)} y aceptó la política de privacidad (versión {a.policy}).{a.trained ? '' : ' No hay constancia de que terminara la capacitación: pudo verla en otro equipo.'}</p>
        </>
      )}
    />
  );
}
