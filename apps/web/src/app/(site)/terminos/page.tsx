import type { Metadata } from 'next';
import { PageHead, Wrap } from '@/components/site/parts';
import { Prose } from '@/components/site/prose';
import { getSite } from '@/lib/public-api';

export const revalidate = 21600;
export const metadata: Metadata = { title: 'Términos y condiciones', alternates: { canonical: '/terminos' } };

export default async function LegalPage() {
  const { legal } = await getSite();
  return <><PageHead title="Términos y condiciones" /><Wrap className="pt-8 pb-16 md:pt-10 md:pb-24"><Prose text={legal.terms} /></Wrap></>;
}
