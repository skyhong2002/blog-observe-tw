import ArticleThumbnail from '@/components/ArticleThumbnail';
import BlogIcon from '@/components/BlogIcon';
import Link from '@/components/NoPrefetchLink';
import PostTags from '@/components/PostTags';
import RelativeTime from '@/components/RelativeTime';
import SourceLink from '@/components/SourceLink';
import { displayTitle, type Post, plainText } from '@/lib/api';
import { blogLink } from '@/lib/page-links';
import { contextSourceText, MISSING, type SearchEvidence } from '@/lib/search';

/** Markup copied from tag.observe.tw ArticleListItem, commit afe0a65.
 * Blog data keeps source links and tags; news-only discovery/attribution is omitted. */
export default function ArticleListItem({
  post,
  snippet,
  matchSource,
  evidence,
  hideBlog = false,
}: {
  post: Post;
  /** On the blog's own page every row is that blog: its icon and name are left out. */
  hideBlog?: boolean;
  /** Search hit context from /api/search, already plain text and ≤240 characters. */
  snippet?: string | null;
  /** Where the search matched; shown as a small label beside the snippet. */
  matchSource?: 'body' | 'metadata' | null;
  /** Search hits only: the gateway's article id, match version and snippet source, each 未提供 when not sent. */
  evidence?: SearchEvidence;
}) {
  const article = {
    ...post,
    url: post.url ?? null,
    image: post.imageUrl ?? null,
    description: plainText(post.summary),
    authors: post.author ? [post.author] : [],
    media: post.blogSlug,
    mediaTitle: post.blogName,
  };
  const href = article.url;
  const showMedia = Boolean(article.media) && !hideBlog;
  // Display text only: entities are decoded once here; post.title itself is left as the gateway sent it.
  const shownTitle = displayTitle(post.title);
  const match = /^\[([^\]]{1,20})\]\s*([\s\S]+)$/.exec(shownTitle);
  const headline = match ? { section: match[1], title: match[2] } : { section: null, title: shownTitle || '未提供標題' };
  const title = (
    <>
      {headline.section && <span className="mr-1.5 text-xs font-normal text-brand-700 dark:text-brand-400">{headline.section}</span>}
      {headline.title}
    </>
  );
  return (
    <li id={article.id ? `article-${article.id}` : undefined} className="scroll-mt-32 py-2.5 max-sm:py-2">
      <article className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {/* Phones: at most two lines of title, one of tags and one of source, so a screen holds more articles. */}
          <h3 className="text-[15px] font-medium leading-6 max-sm:line-clamp-2">
            {href ? (
              <Link href={href} className="hover:text-brand-700 dark:hover:text-brand-400">
                {title}
              </Link>
            ) : (
              title
            )}
          </h3>
          <PostTags tags={post.tags} total={post.tagCount} max={5} oneLineOnPhones />
          {(snippet || matchSource) && (
            <p className="mt-1 line-clamp-3 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
              {matchSource && (
                <span className="mr-1.5 rounded bg-brand-50 px-1 text-[10px] text-brand-800 dark:bg-brand-950 dark:text-brand-300">
                  {matchSource === 'body' ? '內文相符' : '公開資料相符'}
                </span>
              )}
              {snippet}
            </p>
          )}
          {evidence && (
            <p data-search-evidence="" className="mt-0.5 text-[11px] leading-5 text-zinc-500 dark:text-zinc-400">
              {evidence.articleId === null ? `文章 ID ${MISSING}` : `文章 #${evidence.articleId}`} · 比對版本{' '}
              {evidence.matchVersion ?? MISSING} · 片段來源 {contextSourceText(evidence.contextSource)}
              {evidence.snippetNormalization && evidence.snippetNormalization !== 'NFKC-then-lowercase'
                ? ` · 片段正規化 ${evidence.snippetNormalization}`
                : ''}
            </p>
          )}
          {!snippet && article.description && (
            <p className="mt-1 hidden text-xs leading-5 text-zinc-500 group-data-[summaries=true]/list:line-clamp-2 dark:text-zinc-400">
              {article.description}
            </p>
          )}
          {evidence && post.author?.trim() && (
            <p className="mt-0.5 text-[13px] leading-5 text-zinc-600 [overflow-wrap:anywhere] dark:text-zinc-400">
              作者 <bdi>{post.author}</bdi>
            </p>
          )}
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[13px] max-sm:flex-nowrap leading-6 text-zinc-600 max-sm:leading-5 dark:text-zinc-400">
            {showMedia && article.media && (
              <Link
                {...blogLink(article.media, post.blogCanonicalPath)}
                className="inline-flex min-w-0 items-center gap-1.5 font-medium text-brand-700 hover:underline dark:text-brand-400"
              >
                <BlogIcon media={article.media} title={article.mediaTitle} />
                <span className="min-w-0 max-sm:truncate">{article.mediaTitle}</span>
              </Link>
            )}
            {article.publishedAt ? <RelativeTime value={article.publishedAt} /> : <span>發文日期不明</span>}
            {!evidence && article.authors.length > 0 && (
              <span className="max-w-40 truncate max-sm:hidden">{article.authors.join('、')}</span>
            )}
            {/* Reading happens on the author's site: phones say so with a short 原站 ↗, wider screens name the host. */}
            <SourceLink url={article.url} className="!min-h-6 shrink-0 !text-[13px] sm:hidden" />
            <SourceLink url={article.url} showHost className="!min-h-6 !text-[13px] max-sm:hidden" />
          </div>
        </div>
        {href && <ArticleThumbnail src={article.image} href={href} title={headline.title} />}
      </article>
    </li>
  );
}
