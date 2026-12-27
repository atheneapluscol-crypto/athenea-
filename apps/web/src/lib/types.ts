import type { OrderStatus, Page, ProductStatus, ReferralStatus, SiteKey, SiteValue, UserStatus } from '@athenea/contracts';
import type { z } from 'zod';

export type PStatus = z.infer<typeof ProductStatus>;
export type OStatus = z.infer<typeof OrderStatus>;
export type RStatus = z.infer<typeof ReferralStatus>;
export type Counted<T, S extends string> = Page<T> & { counts: Record<S, number> };
export type Site = { [K in SiteKey]: SiteValue<K> };

export interface ProductRow {
  id: string; sku: string; slug: string; name: string; imageUrls: string[]; categoryId: string; optionName: string | null;
  status: PStatus; position: number; minPrice: number | null; maxPrice: number | null; variantCount: number; updatedAt: string;
  category: { id: string; name: string };
}
export interface ProductFull extends Omit<ProductRow, 'category'> {
  description: string | null; variants: { id: string; label: string; price: number | null; available: boolean }[];
}
export interface Category {
  id: string; slug: string; name: string; description: string | null; imageUrl: string | null; parentId: string | null;
  position: number; isActive: boolean; _count: { products: number };
}
export interface Order {
  id: string; code: string; customerName: string | null; customerPhone: string | null; note: string | null; status: OStatus; total: number; createdAt: string;
  items: { id: string; productName: string; variantLabel: string; unitPrice: number | null; quantity: number }[];
}
export interface Referral {
  id: string; code: string; referrerName: string; referrerPhone: string; name: string; phone: string; city: string | null; note: string | null; status: RStatus; createdAt: string;
  /** Otro distribuidor registró antes a la misma persona. */
  first: { referrerName: string; createdAt: string } | null;
}
export interface ImportJob {
  id: string; fileName: string; status: 'INVALID' | 'READY' | 'QUEUED' | 'DONE' | 'FAILED'; failure: string | null; createdAt: string; finishedAt: string | null;
  summary: { rows: number; products: number; created: number; updated: number; newCategories: string[] };
  errors?: { row: number; column: string; message: string }[];
}
export interface Lesson {
  id: string; title: string; summary: string | null; body: string | null; videoId: string | null; documentUrl: string | null; durationSeconds: number; resources: { title: string; url: string }[];
}
export interface Course { id: string; slug: string; title: string; description: string | null; coverUrl: string | null; published: boolean; position: number; lessons: Lesson[] }
export interface PanelUser { id: string; name: string; email: string; status: z.infer<typeof UserStatus>; createdAt: string }
export interface AuditEntry { id: string; actorName: string; method: string; path: string; fields: string[]; createdAt: string }
export interface Dashboard {
  products: Record<PStatus | 'noPrice' | 'noImage', number>; orders: Record<OStatus, number>; referrals: Record<RStatus, number>;
  last30Days: { orders: number; sold: number; soldTotal: number; topProducts: { name: string; count: number }[] };
}
