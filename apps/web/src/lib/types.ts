import type { ApplicantAnswer, OrderPeriod, OrderStatus, Page, ProductStatus, ReferralStatus, SiteKey, SiteValue, SurveyQuestion } from '@athenea/contracts';
import type { z } from 'zod';

export type PStatus = z.infer<typeof ProductStatus>;
export type Period = z.infer<typeof OrderPeriod>;
export type RStatus = z.infer<typeof ReferralStatus>;
export type Counted<T, S extends string> = Page<T> & { counts: Record<S, number> };
export type Site = { [K in SiteKey]: SiteValue<K> };

export interface ProductRow {
  id: string; sku: string; slug: string; name: string; imageUrls: string[]; categoryId: string; optionName: string | null;
  status: PStatus; position: number; minPrice: number | null; maxPrice: number | null; variantCount: number; updatedAt: string; /** Quién guardó de último y quién lo dio por revisado. */ updatedBy: string | null; reviewedAt: string | null; reviewedBy: string | null;
  category: { id: string; name: string };
}
export interface ProductFull extends Omit<ProductRow, 'category'> {
  description: string | null; formUrl: string | null; variants: { id: string; label: string; price: number | null; available: boolean; sku: string | null; supplier: string | null; warehouse: string | null }[];
}
export interface Category {
  id: string; slug: string; name: string; description: string | null; imageUrl: string | null; parentId: string | null;
  position: number; isActive: boolean; /** Los que se ven en la página. */ published: number; _count: { products: number };
}
export interface Order {
  id: string; code: string; total: number; createdAt: string;
  document?: string | null; status?: OrderStatus; statusNote?: string | null; updatedAt?: string;
  items: { id: string; productName: string; variantLabel: string; unitPrice: number | null; quantity: number; source: string | null }[];
}
export interface Referral {
  id: string; code: string; referrerName: string; referrerPhone: string; name: string; phone: string; city: string | null; note: string | null; status: RStatus; createdAt: string;
  /** Otro distribuidor registró antes a la misma persona. */
  first: { referrerName: string; createdAt: string } | null;
}
/** `trained` y `answers`: si terminó la capacitación inicial y qué respondió. `policy`: la versión de la política de privacidad que aceptó. */
export interface Applicant {
  id: string; name: string; phone: string; document: string; trained: boolean; answers: ApplicantAnswer[]; policy: string; status: RStatus; createdAt: string;
  /** Un registro anterior con la misma cédula o el mismo número. */
  first: { name: string; createdAt: string } | null;
  /** Quien la presentó como referida, si alguien lo hizo. */
  referredBy: string | null;
}
export interface ImportJob {
  id: string; fileName: string; status: 'INVALID' | 'READY' | 'QUEUED' | 'DONE' | 'FAILED'; failure: string | null; createdAt: string; finishedAt: string | null;
  /** `store`: es la plantilla de la Tienda. `skipped`: los que se dejaron por fuera al revisarla. */
  summary: { rows: number; products: number; created: number; updated: number; newCategories: string[]; store?: boolean; several?: number; same?: number; skipped?: number };
  errors?: { row: number; column: string; message: string }[];
}
export interface Lesson {
  id: string; title: string; summary: string | null; body: string | null; videoId: string | null; documentUrl: string | null; guide: string | null; durationSeconds: number; resources: { title: string; url: string }[];
  transcript: string | null; thumbUrl: string | null;
}
export interface Course { id: string; slug: string; title: string; description: string | null; coverUrl: string | null; published: boolean; initial: boolean; position: number; survey: SurveyQuestion[]; lessons: Lesson[] }
export interface Dashboard {
  products: Record<PStatus | 'noPrice' | 'noImage' | 'noReview', number>; orders: Record<Period | 'ALL', number>; applicants: Record<RStatus, number>; referrals: Record<RStatus, number>;
  support?: { pending: number; unread: number };
}
