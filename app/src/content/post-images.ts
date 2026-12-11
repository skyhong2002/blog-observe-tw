import * as cheerio from 'cheerio';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import { articleIdentityKey, type FeedCrawlerOptions, isAllowedCrawlUrl, politeFetch } from '../crawl/feed.ts';
import { reserveBudget } from '../jobs/budget.ts';

/**
 * Article thumbnails (user rule 2026-12-12): every post should carry a list thumbnail, taken from its own page's
 * og:image. Feeds fill posts.image_url when they can; this module fills the rest from the article page, and never
 * replaces an image the feed already gave. post_image_checks remembers each page read so no article is fetched
 * twice for nothing: found and none are final, a failed read is retried after FAILED_RETRY_DAYS.
 */
export const POST_IMAGE_PAGES_DAILY = 8000;
export const POST_IMAGE_FRESH_DAYS = 3;
export const FAILED_RETRY_DAYS = 7;
/** og:image sits in <head>; nothing past the first 512 KiB is parsed. */
const HEAD_BYTES = 512 * 1024;
const MAX_IMAGE_URL = 1024;
const SELECTORS = [
  'meta[property="og:image"]',
  'meta[property="og:image:secure_url"]',
  'meta[property="og:image:url"]',
  'meta[name="og:image"]',
  'meta[name="twitter:image"]',
  'meta[property="twitter:image"]',
  'meta[name="twitter:image:src"]',
];

/** The page's own preview image (og:image, then twitter:image, then image_src) as an absolute http(s) URL, or null. */
export function extractArticleImage(html: string, pageUrl: string): string | null {
  const $ = cheerio.load(html.length > HEAD_BYTES ? html.slice(0, HEAD_BYTES) : html);
  const values = [
    ...SELECTORS.flatMap((selector) =>
      $(selector)
        .toArray()
        .map((element) => $(element).attr('content')),
    ),
    $('link[rel="image_src"]').first().attr('href'),
  ];
  for (const value of values) {
    const raw = value?.trim();
    if (!raw || /^data:/i.test(raw)) continue;
    try {
      const url = new URL(raw, pageUrl);
      if (!/^https?:$/.test(url.protocol) || !isAllowedCrawlUrl(url.href) || url.href.length > MAX_IMAGE_URL) continue;
      return url.href;
    } catch {}
  }
  return null;
}

export type ImageCheckStatus = 'found' | 'none' | 'failed';

/** Fills a missing posts.image_url (a feed image is never replaced) and records the read. */
export async function savePostImage(pool: Pool, postId: number, image: string | null, status: ImageCheckStatus, now: Date) {
  if (image) await pool.execute("UPDATE posts SET image_url=? WHERE id=? AND (image_url IS NULL OR image_url='')", [image, postId]);
  const next = status === 'failed' ? new Date(now.getTime() + FAILED_RETRY_DAYS * 86_400_000) : null;
  await pool.execute(
    'INSERT INTO post_image_checks(post_id,status,checked_at,next_check_at) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE status=VALUES(status),checked_at=VALUES(checked_at),next_check_at=VALUES(next_check_at)',
    [postId, status, now, next],
  );
}

/** Cursor of the backward walk over older posts: the last post handed out, newest first. */
export type ImageCursor = { publishedAt: string; id: number };
const MISSING = "(p.image_url IS NULL OR p.image_url='') AND b.status='verified' AND p.published_at<=UTC_TIMESTAMP()";
const COLUMNS = 'p.id,p.url,p.published_at,b.url blog_url';

/**
 * Posts to read, in order: new posts of the last few days, failed reads that are due, then the backward walk over
 * every older post. Each query reads one index range (posts_published or post_image_checks_due).
 */
export async function selectImageCandidates(pool: Pool, cursor: ImageCursor | null, now: Date, limit: number) {
  const fresh = new Date(now.getTime() - POST_IMAGE_FRESH_DAYS * 86_400_000);
  const [recent] = await pool.query<RowDataPacket[]>(
    `SELECT ${COLUMNS} FROM posts p JOIN blogs b ON b.id=p.blog_id LEFT JOIN post_image_checks c ON c.post_id=p.id
     WHERE p.published_at>=? AND ${MISSING} AND c.post_id IS NULL ORDER BY p.published_at DESC,p.id DESC LIMIT ?`,
    [fresh, limit],
  );
  const [due] = await pool.query<RowDataPacket[]>(
    `SELECT ${COLUMNS} FROM post_image_checks c JOIN posts p ON p.id=c.post_id JOIN blogs b ON b.id=p.blog_id
     WHERE c.next_check_at<=? AND ${MISSING} ORDER BY c.next_check_at LIMIT ?`,
    [now, limit],
  );
  const after = cursor ? new Date(cursor.publishedAt) : fresh;
  // Walk posts_published newest first and stop at LIMIT. Left to itself, production's optimizer started from blogs
  // and filesorted every candidate post (0.7–1.4 s each run); this order reads 1–13 ms.
  const [older] = await pool.query<RowDataPacket[]>(
    `SELECT ${COLUMNS} FROM posts p FORCE INDEX (posts_published) STRAIGHT_JOIN blogs b ON b.id=p.blog_id LEFT JOIN post_image_checks c ON c.post_id=p.id
     WHERE (p.published_at<? OR (p.published_at=? AND p.id<?)) AND ${MISSING} AND c.post_id IS NULL
     ORDER BY p.published_at DESC,p.id DESC LIMIT ?`,
    [after, after, cursor?.id ?? 0, limit],
  );
  return { recent, due, older };
}

export type ImageBatchOptions = FeedCrawlerOptions & {
  cursor?: ImageCursor | null;
  limit?: number;
  maxDurationMs?: number;
  signal?: AbortSignal;
  now?: () => Date;
};
export type ImageBatchResult = {
  found: number;
  none: number;
  failed: number;
  truncated: boolean;
  /** Where the next run continues the backward walk; null starts again from the newest posts. */
  cursor: ImageCursor | null;
};

/** One bounded run: at most `limit` article pages, each read once for its og:image. */
export async function runPostImageBatch(pool: Pool, options: ImageBatchOptions = {}): Promise<ImageBatchResult> {
  const now = () => options.now?.() ?? new Date(),
    limit = Math.max(1, Math.min(50, options.limit ?? 10)),
    deadline = Date.now() + Math.max(1000, Math.min(120_000, options.maxDurationMs ?? 110_000));
  const given = options.cursor;
  const cursor =
    given && Number.isSafeInteger(given.id) && given.id > 0 && Number.isFinite(new Date(given.publishedAt).getTime()) ? given : null;
  const result: ImageBatchResult = { found: 0, none: 0, failed: 0, truncated: false, cursor };
  const { recent, due, older } = await selectImageCandidates(pool, cursor, now(), limit);
  // The walk reached the oldest post: start over from the top next time (new rows behind the cursor, e.g. a blog
  // verified later, are picked up on the next pass; read posts are skipped by post_image_checks).
  if (!older.length) result.cursor = null;
  const seen = new Set<number>();
  for (const [row, walk] of [
    ...recent.map((r) => [r, false] as const),
    ...due.map((r) => [r, false] as const),
    ...older.map((r) => [r, true] as const),
  ]) {
    if (seen.size >= limit) break;
    if (seen.has(Number(row.id))) continue;
    if (options.signal?.aborted || Date.now() >= deadline) {
      result.truncated = true;
      break;
    }
    if (!(await reserveBudget(pool, [{ scope: 'images:pages', amount: 1, limit: POST_IMAGE_PAGES_DAILY }], now()))) {
      result.truncated = true;
      break;
    }
    seen.add(Number(row.id));
    const status = await readPostImage(pool, row, options, now);
    result[status]++;
    if (walk) result.cursor = { publishedAt: new Date(row.published_at).toISOString(), id: Number(row.id) };
  }
  return result;
}

async function readPostImage(pool: Pool, row: RowDataPacket, options: FeedCrawlerOptions, now: () => Date): Promise<ImageCheckStatus> {
  const postId = Number(row.id);
  let status: ImageCheckStatus = 'failed',
    image: string | null = null;
  try {
    const response = await politeFetch(
      String(row.url),
      { accept: 'text/html,application/xhtml+xml;q=0.9' },
      {
        ...options,
        timeoutMs: Math.min(options.timeoutMs ?? 15_000, 20_000),
      },
    );
    const final = response.url || String(row.url);
    // Only the article's own page counts: a redirect to the homepage or another post would lend a wrong picture.
    if (response.ok && /text\/html|application\/xhtml/i.test(response.headers.get('content-type') || '')) {
      if (articleIdentityKey(final) === articleIdentityKey(String(row.url))) {
        image = extractArticleImage(await response.text(), final);
        status = image ? 'found' : 'none';
      } else {
        await response.body?.cancel();
        status = 'none';
      }
    } else {
      await response.body?.cancel();
      // A page that is gone has no picture to wait for; other errors are retried.
      if ([404, 410].includes(response.status)) status = 'none';
    }
  } catch {
    status = 'failed';
  }
  await savePostImage(pool, postId, image, status, now());
  return status;
}
