import { Catalog } from '@/components/site/catalog';
import { listingMetadata, pathTo, placeFrom } from '@/lib/listing';

export const revalidate = 21600;
export const generateStaticParams = () => [];
type Props = { params: Promise<{ slug: string; orden: string; pagina: string }> };
export const generateMetadata = async ({ params }: Props) => listingMetadata((await params).slug);
export default async function CategoryPlacePage({ params }: Props) { const place = placeFrom(await params); return <Catalog path={await pathTo((await params).slug)} {...place} />; }
