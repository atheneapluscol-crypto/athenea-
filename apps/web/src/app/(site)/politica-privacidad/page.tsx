import type { Metadata } from 'next';
import { OwnerText, PageHead, Wrap } from '@/components/site/parts';
import { getSite } from '@/lib/public-api';

export const revalidate = 30;
export const metadata: Metadata = { title: 'Política de privacidad', alternates: { canonical: '/politica-privacidad' } };

export default async function LegalPage() {
  const { legal } = await getSite();
  return <><PageHead title="Política de privacidad" /><Wrap className="py-12 md:py-16"><OwnerText text={legal.privacy} /></Wrap></>;
}
