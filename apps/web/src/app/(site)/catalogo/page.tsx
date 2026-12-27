import { Catalog } from '@/components/site/catalog';
import { listingMetadata } from '@/lib/listing';

export const revalidate = 300;
export const generateMetadata = () => listingMetadata();
export default function CatalogPage() { return <Catalog />; }
