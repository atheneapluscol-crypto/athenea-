import { sitemapPart } from '@/lib/sitemap';

export const revalidate = 21600;
export const dynamic = 'force-static';
export const generateStaticParams = () => [];
export const GET = async (_: Request, { params }: { params: Promise<{ parte: string }> }) => sitemapPart((await params).parte);
