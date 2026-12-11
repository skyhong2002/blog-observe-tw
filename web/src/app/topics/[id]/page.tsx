import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import TopicDetailView, { TopicDetailFromUrl } from '@/components/public/TopicDetail';
import { TOPIC_DETAIL_PERIOD } from '@/lib/page-links';
import { getPublicPage, publicJsonOrNull } from '@/lib/public-api';
import { topicApiPath } from '@/lib/public-query';
import { breadcrumbSchema, pageMetadata, serializeJsonLd, shortText, topicRobots } from '@/lib/seo';
import { type TopicDetail, topicPageDescription } from '@/lib/topics';
import type { PublicLoad } from '@/lib/use-public-json';

// Rendered on every request, never cached or built: which of a topic's articles may be shown is decided
// by the gateway per request (an article hidden on one site must not live on in a stored page), so like
// every public page this one is not ISR, and its page-registry and topic reads are no-store (public-read.ts).
// The page is the 30-day view; ?days=7|90 and further history pages are read in the browser from /api/topics/:id.
// When the period has no articles, the payload's `history` (articles the topic matched before) is shown instead.
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };
/**
 * The segment is a readable key or a legacy tag:/rss: id, which Next passes
 * percent-encoded; getPublicPage decodes it exactly once. The page registry resolves it to the stable
 * tag:<hash> that the topic API is read by. Unknown keys and a gateway 404
 * are the page's 404; so is a 410 (all evidence revoked) that reaches a render
 * at all, since the gateway answers 410 for the page URL first. generateMetadata and the page share both reads, so a
 * missing topic is never streamed as a 200.
 */
async function topicOf(params: Props['params']) {
  const page = await getPublicPage('topic', (await params).id);
  if (!page) notFound();
  const data = await publicJsonOrNull<TopicDetail>(topicApiPath(page.stableId, TOPIC_DETAIL_PERIOD));
  if (!data?.topic) notFound();
  return { page, data, topic: data.topic };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { page, topic } = await topicOf(params);
  const label = shortText(topic.label, 60);
  // Keeps its self canonical; a topic with at most TOPIC_NOINDEX_MAX_POSTS articles is kept out of search (seo.ts).
  return { ...pageMetadata(page.canonicalPath, `「${label}」話題`, topicPageDescription(label)), ...topicRobots(page.posts) };
}

export default async function Page({ params }: Props) {
  const { page, data, topic } = await topicOf(params);
  const baseline: PublicLoad<TopicDetail> = { status: 'ready', data };
  const breadcrumb = breadcrumbSchema([
    ['/topics/', '大家正在寫什麼'],
    [page.canonicalPath, topic.label],
  ]);
  // API reads use the stable id; tabs and links the canonical path.
  const view = { id: page.stableId, path: page.canonicalPath };
  return (
    <>
      {/* Public topic label only; serializeJsonLd escapes '<'. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumb) }} />
      <Suspense fallback={<TopicDetailView {...view} days={TOPIC_DETAIL_PERIOD} load={baseline} />}>
        <TopicDetailFromUrl {...view} baseline={baseline} />
      </Suspense>
    </>
  );
}
