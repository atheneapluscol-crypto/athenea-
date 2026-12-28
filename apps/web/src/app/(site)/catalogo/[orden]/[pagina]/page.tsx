import { Catalog } from '@/components/site/catalog';
import { listingMetadata, placeFrom } from '@/lib/listing';

export const revalidate = 21600;
export const generateStaticParams = () => [];
export const generateMetadata = () => listingMetadata();
export default async function CatalogPlacePage({ params }: { params: Promise<{ orden: string; pagina: string }> }) { return <Catalog {...placeFrom(await params)} />; }
