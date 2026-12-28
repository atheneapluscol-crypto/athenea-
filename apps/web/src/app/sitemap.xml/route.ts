import { sitemapIndex } from '@/lib/sitemap';

export const revalidate = 21600;
export const dynamic = 'force-static';
export const GET = () => sitemapIndex();
