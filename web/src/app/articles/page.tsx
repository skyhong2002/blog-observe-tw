import { Suspense } from 'react';
import ArticlesView, { ArticlesFromUrl } from '@/components/public/Articles';
import { articleFiltersOf } from '@/lib/article-filters';
import { articleOverview } from '@/lib/public-api';
import { searchParamsOf } from '@/lib/search';
import { staticPageMetadata } from '@/lib/seo';

// Rendered per request (no-store reads, public-read.ts): the server page lists the latest posts;
// ?q=&page=&blog= full-text search runs in the browser through the public /api/search.
export const dynamic = 'force-dynamic';
export const metadata = staticPageMetadata('/articles/');

export default async function ArticlesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const asked = searchParamsOf(params);
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, item);
  }
  const filters = articleFiltersOf(query);
  // A search must still start when the unrelated latest-posts overview is busy.
  const { posts, genreStatus } = asked.q ? { posts: [] } : await articleOverview();
  const pending = asked.q ? ({ status: 'pending' } as const) : null;
  return (
    <Suspense fallback={<ArticlesView asked={asked} latest={posts} search={pending} filters={filters} genreStatus={genreStatus} />}>
      <ArticlesFromUrl latest={posts} genreStatus={genreStatus} />
    </Suspense>
  );
}
