import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import BlogContentSources from '@/components/BlogContentSources';
import BlogInference from '@/components/BlogInference';
import BlogMentions from '@/components/BlogMentions';
import BlogRelations from '@/components/BlogRelations';
import BlogTech, { BlogTechPending } from '@/components/BlogTech';
import BlogTopicCloud from '@/components/BlogTopicCloud';
import BlogTopics from '@/components/BlogTopics';
import { MediaWordCloudPending } from '@/components/MediaWordCloud';
import SectionBoundary from '@/components/SectionBoundary';
import SimilarwebTraffic from '@/components/SimilarwebTraffic';
import SourceProfile from '@/components/SourceProfile';
import { plainText } from '@/lib/api';
import { getBlog, getPublicPage } from '@/lib/public-api';
import { breadcrumbSchema, pageMetadata, serializeJsonLd, shortText } from '@/lib/seo';
import { techPublicEnabled } from '@/lib/tech-flag';

// Rendered on every request, never cached or built: the blog's posts are the gateway's answer to this
// request (no-store reads, public-read.ts), so a post it has since hidden never lives on in a stored page.
// The in-page ?q= post filter runs in the browser.
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };
/**
 * The segment is a readable key or a legacy slug, which Next passes
 * percent-encoded; getPublicPage decodes it exactly once. The page registry resolves it; the blog itself is
 * read by its stable API slug. Unknown keys and a gateway 404 are the page's 404.
 */
async function blogOf(params: Props['params']) {
  const page = await getPublicPage('blog', (await params).slug);
  if (!page) notFound();
  const blog = await getBlog(page.stableId);
  if (!blog) notFound();
  return { page, blog };
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { page, blog } = await blogOf(params);
  const description =
    shortText(plainText(blog.description)) || `${shortText(blog.name, 60)}的最新文章、內文來源與共同話題，收錄於部落格觀察。`;
  return pageMetadata(page.canonicalPath, blog.name, description);
}
export default async function BlogDetailPage({ params }: Props) {
  const { page, blog } = await blogOf(params);
  const breadcrumb = breadcrumbSchema([
    ['/blogs/', '部落格目錄'],
    [page.canonicalPath, blog.name],
  ]);
  return (
    <>
      {/* Public blog name only; serializeJsonLd escapes '<'. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumb) }} />
      <SourceProfile
        blog={{ ...blog, canonicalPath: page.canonicalPath }}
        beforeContent={
          <SectionBoundary label="部落格關係">
            <Suspense fallback={null}>
              <BlogRelations slug={blog.slug} />
            </Suspense>
          </SectionBoundary>
        }
        cloud={
          <Suspense fallback={<MediaWordCloudPending />}>
            <BlogTopicCloud slug={blog.slug} />
          </Suspense>
        }
        sidebar={
          <>
            <BlogContentSources slug={blog.slug} />
            {/* Off unless BLOG_TECH_PUBLIC_ENABLED is 'true': no request, no section. Optional: streamed on its own. */}
            {techPublicEnabled() && (
              <Suspense fallback={<BlogTechPending />}>
                <BlogTech slug={blog.slug} />
              </Suspense>
            )}
            <SimilarwebTraffic slug={blog.slug} compact />
          </>
        }
      />
      <SectionBoundary label="部落格引用">
        <Suspense fallback={null}>
          <BlogMentions slug={blog.slug} />
        </Suspense>
      </SectionBoundary>
      <SectionBoundary label="共同話題">
        <Suspense fallback={null}>
          <BlogTopics slug={blog.slug} />
        </Suspense>
      </SectionBoundary>
      <SectionBoundary quiet>
        <Suspense fallback={null}>
          <BlogInference slug={blog.slug} />
        </Suspense>
      </SectionBoundary>
    </>
  );
}
