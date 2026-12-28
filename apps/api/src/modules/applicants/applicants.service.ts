import { Injectable } from '@nestjs/common';
import { JOIN_QUESTIONS, type ApplicantInput, type MemberInput, type ReferralPatch, type ReferralQuery } from '@athenea/contracts';
import type { z } from 'zod';
import { PrismaService } from '../../platform/prisma.service.js';
import { SiteService } from '../site/index.js';
import { ProgressService } from '../training/index.js';

/** Quienes se registraron para vender. No haber terminado la capacitación no lo impide: se anota, y el dueño lo ve. */
@Injectable()
export class ApplicantsService {
  constructor(private readonly db: PrismaService, private readonly progress: ProgressService, private readonly site: SiteService) {}

  /** Repetir el envío no crea otro, y no se avisa que ya estaba: quien pregunta puede no ser esa persona. */
  async create({ consent: _, visitor, answers, ...data }: z.output<typeof ApplicantInput>): Promise<void> {
    const [trained, { version }] = await Promise.all([this.progress.trained(visitor), this.site.get('legal')]);
    await this.db.applicant.createMany({ data: { ...data, trained, policy: version, answers: JOIN_QUESTIONS.map((q) => ({ question: q.text, answer: answers[q.id] })) }, skipDuplicates: true });
  }

  /** Solo sí o no: ni el nombre ni nada más sale de aquí. */
  async known({ document }: z.output<typeof MemberInput>): Promise<{ registered: boolean }> {
    return { registered: (await this.db.applicant.findFirst({ where: { document }, select: { id: true } })) !== null };
  }

  /** `first`: un registro anterior con la misma cédula o el mismo número. `referredBy`: quién presentó a esa persona, si alguien lo hizo. */
  async list({ status, q, page, pageSize }: z.output<typeof ReferralQuery>) {
    const like = { contains: q, mode: 'insensitive' as const }, digits = q?.replace(/\D/g, '');
    const base = q ? { OR: [{ name: like }, ...(digits && digits.length > 3 ? [{ phone: { contains: digits } }, { document: { contains: digits } }] : [])] } : {};
    const [items, groups] = await Promise.all([
      this.db.applicant.findMany({ where: { ...base, status }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
      this.db.applicant.groupBy({ by: ['status'], where: base, _count: true }),
    ]);
    const phones = { in: items.map((i) => i.phone) }, oldest = [{ createdAt: 'asc' as const }, { id: 'asc' as const }];
    const [alike, referrals] = await Promise.all([
      this.db.applicant.findMany({ where: { OR: [{ phone: phones }, { document: { in: items.map((i) => i.document) } }] }, orderBy: oldest, take: 1_000, select: { id: true, name: true, phone: true, document: true, createdAt: true } }),
      this.db.referral.findMany({ where: { phone: phones }, distinct: ['phone'], orderBy: [{ phone: 'asc' }, ...oldest], select: { phone: true, referrerName: true } }),
    ]);
    const counts = { NEW: 0, CONTACTED: 0, JOINED: 0, DISCARDED: 0, ...Object.fromEntries(groups.map((g) => [g.status, g._count])) };
    return {
      items: items.map((item) => {
        const first = alike.find((a) => a.phone === item.phone || a.document === item.document);
        return { ...item, first: first && first.id !== item.id ? { name: first.name, createdAt: first.createdAt } : null, referredBy: referrals.find((r) => r.phone === item.phone)?.referrerName ?? null };
      }),
      total: status ? counts[status] : Object.values(counts).reduce((a, b) => a + b, 0), counts, page, pageSize,
    };
  }

  setStatus(id: string, { status }: z.output<typeof ReferralPatch>) { return this.db.applicant.update({ where: { id }, data: { status } }); }
  /** Quien aparece aquí puede pedir que se borren sus datos. */
  async remove(id: string) { await this.db.applicant.delete({ where: { id } }); }
}
