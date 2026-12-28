'use client';
import { Chat, People, Warn, phone } from '@/components/people';
import { dateTime } from '@/lib/format';
import type { Referral } from '@/lib/types';

export default function Referrals() {
  return (
    <People<Referral>
      title="Referidos" description="Personas que quieren vender, presentadas por tus distribuidores desde la página." path="/admin/referrals" cache="referrals" one="referido" search="Buscar por nombre, teléfono o código"
      empty="Aparecerán aquí cuando un distribuidor registre a alguien en la página, en la sección Referidos."
      under={(r) => `${phone(r.phone)}${r.city ? `, ${r.city}` : ''}`}
      middle={(r) => <><span className="block truncate"><span className="text-muted">Lo presentó </span>{r.referrerName}</span>{r.first ? <Warn>Antes lo registró {r.first.referrerName}</Warn> : null}</>}
      details={(r) => (
        <>
          <div className="flex flex-wrap gap-2">
            <Chat to={r.phone} name={r.name} text={`Hola ${r.name}, te escribimos de ATHENEA+. ${r.referrerName} nos contó que quieres vender con nosotros.`} />
            <Chat to={r.referrerPhone} name={r.referrerName} text={`Hola ${r.referrerName}, te escribimos de ATHENEA+ por tu referido ${r.name} (código ${r.code}).`} />
          </div>
          {r.first ? <p>{r.first.referrerName} registró este mismo número el {dateTime(r.first.createdAt)}.</p> : null}
          {r.note ? <p className="[overflow-wrap:anywhere]"><span className="text-muted">Le interesa: </span>{r.note}</p> : null}
          <p className="text-xs text-muted">Código <span className="tnum tracking-wide">{r.code}</span>. Registrado el {dateTime(r.createdAt)}, con su permiso para contactarlo. Lo presentó {r.referrerName}, {phone(r.referrerPhone)}.</p>
        </>
      )}
    />
  );
}
