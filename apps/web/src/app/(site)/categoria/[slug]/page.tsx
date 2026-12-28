import { Catalog } from '@/components/site/catalog';
import { listingMetadata, pathTo } from '@/lib/listing';

export const revalidate = 21600;
export const generateStaticParams = () => [];
type Props = { params: Promise<{ slug: string }> };
export const generateMetadata = async ({ params }: Props) => listingMetadata((await params).slug);
export default async function CategoryPage({ params }: Props) { return <Catalog path={await pathTo((await params).slug)} />; }
