import { Catalog } from '@/components/site/catalog';
import { listingMetadata } from '@/lib/listing';

export const revalidate = 21600;
export const generateMetadata = () => listingMetadata();
export default function CatalogPage() { return <Catalog />; }
