import { Injectable } from '@nestjs/common';
import type { ReferralInput, ReferralPatch, ReferralQuery, ReferralReceipt } from '@athenea/contracts';
import type { z } from 'zod';
import { PrismaService } from '../../platform/prisma.service.js';
import { shortCode, whatsappUrl } from '../../platform/text.js';
import { SiteService } from '../site/index.js';

@Injectable()
export class ReferralsService {
  constructor(private readonly db: PrismaService, private readonly site: SiteService) {}

  /** Repetir el envío, por un doble clic o meses después, devuelve el mismo registro: nunca crea otro. */
  async create({ consent: _, ...data }: z.output<typeof ReferralInput>): Promise<ReferralReceipt> {
    const contact = await this.site.get('contact');
    const pair = { referrerPhone_phone: { referrerPhone: data.referrerPhone, phone: data.phone } };
    const receipt = ({ code, referrerName, name }: { code: string; referrerName: string; name: string }, already: boolean) => ({
      code, already, whatsappUrl: whatsappUrl(contact.whatsapp, `Hola ATHENEA+, soy ${referrerName}. Registré a ${name} como referido (código ${code}).`),
    });
    try {
      return receipt(await this.db.referral.create({ data: { ...data, code: shortCode() } }), false);
    } catch (error) {
      const before = (error as { code?: string }).code === 'P2002' ? await this.db.referral.findUnique({ where: pair }) : null;
      if (!before) throw error;
      return receipt(before, true);
    }
  }

  /** `first`: otro distribuidor registró antes a esa misma persona. Lo ve solo el dueño, que decide a quién le cuenta. */
  async list({ status, q, page, pageSize }: z.output<typeof ReferralQuery>) {
    const like = { contains: q, mode: 'insensitive' as const }, digits = q?.replace(/\D/g, '');
    const base = q ? { OR: [{ code: like }, { name: like }, { referrerName: like }, ...(digits && digits.length > 3 ? [{ phone: { contains: digits } }, { referrerPhone: { contains: digits } }] : [])] } : {};
    const [items, groups] = await Promise.all([
      this.db.referral.findMany({ where: { ...base, status }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
      this.db.referral.groupBy({ by: ['status'], where: base, _count: true }),
    ]);
    const firsts = new Map((await this.db.referral.findMany({
      where: { phone: { in: items.map((i) => i.phone) } }, distinct: ['phone'], orderBy: [{ phone: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }], select: { id: true, phone: true, referrerName: true, createdAt: true },
    })).map((f) => [f.phone, f]));
    const counts = { NEW: 0, CONTACTED: 0, JOINED: 0, DISCARDED: 0, ...Object.fromEntries(groups.map((g) => [g.status, g._count])) };
    return {
      items: items.map((item) => { const first = firsts.get(item.phone); return { ...item, first: first && first.id !== item.id ? { referrerName: first.referrerName, createdAt: first.createdAt } : null }; }),
      total: status ? counts[status] : Object.values(counts).reduce((a, b) => a + b, 0), counts, page, pageSize,
    };
  }

  setStatus(id: string, { status }: z.output<typeof ReferralPatch>) { return this.db.referral.update({ where: { id }, data: { status } }); }
  /** Quien aparece aquí puede pedir que se borren sus datos. */
  async remove(id: string) { await this.db.referral.delete({ where: { id } }); }
}
