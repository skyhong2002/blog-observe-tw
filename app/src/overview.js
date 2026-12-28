import { readBlogGenres } from './blog-genres/store.ts';
import { overviewFailureDetails, overviewRead } from './overview-diagnostics.ts';
import { loadPostTags } from './post-tags.ts';
import { publicPost } from './public-post.ts';
import { loadHomeMentions, readHomeMentionCandidates } from './relations/home-feed.ts';
import { SharedSnapshot } from './shared-snapshot.ts';
import { TopicResponseCache } from './topics/cache.ts';
import { iconManifest } from './v1/favicon-routes.ts';
import { iconUrl } from './v1/icons.ts';

const overviewCaches = new WeakMap();
/** The homepage's narrow columns show at most three tags per title (lists show POST_TAG_LIMIT). */
const HOME_POST_TAG_LIMIT = 3;
/**
 * @param {any} pool
 * @param {{ home?: boolean, view?: string, onFailure?: (details: unknown) => void, candidates?: ReturnType<typeof createOverviewCandidates> }} options
 */
export function loadOverview(pool, { home = false, view = home ? 'home' : 'full', onFailure, candidates } = {}) {
  let cache = overviewCaches.get(pool);
  if (!cache) {
    cache = new TopicResponseCache(60000, 1);
    overviewCaches.set(pool, cache);
  }
  // Promise.all rejects before its siblings finish. Report that first failure immediately,
  // but keep this overview's slot until all the reads it started have settled.
  /** @type {PromiseWithResolvers<never>} */
  const failure = Promise.withResolvers();
  const together = (reads) =>
    Promise.all(reads).catch(async (error) => {
      failure.reject(error);
      await Promise.allSettled(reads);
      throw error;
    });
  const work = cache.get(
    `overview:${view}`,
    async () => {
      switch (view) {
        case 'home':
          return loadHomeProjection(pool, { onFailure, candidates, together });
        case 'articles': {
          const ids = await candidates?.articles().catch(() => undefined);
          return projectOverviewArticles(pool, await readOverviewPosts(pool, ids), onFailure);
        }
        case 'tags': {
          const [[tags], [[{ updatedAt }]]] = await together([
            readOverviewTags(pool),
            overviewRead(pool, 'full.totals', () =>
              pool.query("SELECT MAX(last_crawl_success_at) AS updatedAt FROM blogs WHERE status='verified'"),
            ),
          ]);
          return { tags, updatedAt };
        }
        default:
          return loadProjection(pool, { onFailure, together });
      }
    },
    // Reserve two of the eight slots so article and ranking traffic cannot block every homepage read.
    view === 'home' ? 8 : 6,
  );
  return Promise.race([work, failure.promise]);
}
export function invalidateOverviewCache(pool) {
  overviewCaches.get(pool)?.clear();
}

const blogFields = `b.id,b.slug,b.name,b.url,b.category,b.description,b.status,b.status_label AS statusLabel,
  b.last_crawl_success_at AS lastCrawlSuccessAt,b.last_published_at AS lastPublishedAt,
  b.expected_interval_hours AS expectedIntervalHours,(SELECT COUNT(*) FROM posts cp WHERE cp.blog_id=b.id AND (cp.published_at IS NULL OR cp.published_at<=UTC_TIMESTAMP())) AS postCount,
  latest.id latestPostId,latest.title latestPostTitle,latest.url latestPostUrl,latest.published_at latestPostPublishedAt`;
const latestJoin = `LEFT JOIN posts latest ON latest.id=(SELECT lp.id FROM posts lp WHERE lp.blog_id=b.id
  AND (lp.published_at IS NULL OR lp.published_at<=UTC_TIMESTAMP()) ORDER BY lp.published_at DESC,lp.id DESC LIMIT 1)`;
const blogDto = (row, icons) => {
  const { latestPostId, latestPostTitle, latestPostUrl, latestPostPublishedAt, ...blog } = row;
  return {
    ...blog,
    iconUrl: iconUrl(blog.slug, icons),
    postCount: Number(blog.postCount),
    latestPost: latestPostId
      ? { id: Number(latestPostId), title: latestPostTitle, url: latestPostUrl, publishedAt: latestPostPublishedAt }
      : null,
  };
};

/** Select the visible profiles before counting their posts; do not aggregate every
 * author's post links just to keep the first page. Both joins recheck public data. */
const authorsSql = (limit) => `SELECT chosen.id,chosen.displayName,chosen.blogSlug,chosen.blogName,
 COUNT(DISTINCT p.id) AS postCount
 FROM (SELECT a.id,a.display_name AS displayName,b.id blogId,b.slug AS blogSlug,b.name AS blogName
  FROM authors a JOIN blog_authors ba ON ba.author_id=a.id JOIN blogs b ON b.id=ba.blog_id
  WHERE a.status<>'rejected' AND ba.status='active' AND b.status='verified'
  ORDER BY a.display_name,b.slug LIMIT ${limit}) chosen
 LEFT JOIN post_authors pa ON pa.author_id=chosen.id AND pa.status='active'
 LEFT JOIN posts p ON p.id=pa.post_id AND p.blog_id=chosen.blogId
  AND (p.published_at IS NULL OR p.published_at<=UTC_TIMESTAMP())
 GROUP BY chosen.id,chosen.displayName,chosen.blogSlug,chosen.blogName
 ORDER BY chosen.displayName,chosen.blogSlug`;
export const HOME_AUTHORS_SQL = authorsSql(8);
export const FULL_AUTHORS_SQL = authorsSql(200);

const homeRecentFields = 'b.id,b.slug,b.name,b.url,b.last_published_at AS lastPublishedAt';
const homePostFields =
  'latest.id latestPostId,latest.title latestPostTitle,latest.url latestPostUrl,latest.published_at latestPostPublishedAt';
const homeRecentOrder = 'ORDER BY latest.published_at DESC,latest.id DESC,b.id';
const homeRecentSource = `FROM blogs b ${latestJoin} WHERE b.status='verified' AND latest.published_at IS NOT NULL`;

const publicPosts =
  "FROM posts p JOIN blogs b ON b.id=p.blog_id WHERE b.status='verified' AND (p.published_at IS NULL OR p.published_at<=UTC_TIMESTAMP())";
const latestPostOrder = 'ORDER BY p.published_at DESC,p.id DESC';

export function createOverviewCandidates(pool) {
  const snapshot = new SharedSnapshot();
  const articles = new SharedSnapshot(30_000);
  const readMentions = () => readHomeMentionCandidates(pool);
  const readRecent = async () => {
    const [rows] = await pool.query(`SELECT latest.id,latest.blog_id ${homeRecentSource} ${homeRecentOrder} LIMIT 40`);
    return rows.map((row) => [Number(row.id), Number(row.blog_id)]);
  };
  const readArticles = async () => {
    const [rows] = await pool.query(`SELECT p.id,p.blog_id ${publicPosts} ${latestPostOrder} LIMIT 240`);
    return rows.map((row) => [Number(row.id), Number(row.blog_id)]);
  };
  return {
    articles: () => articles.get('latest', readArticles),
    warmArticles: () => articles.warm('latest', readArticles),
    mentions: () => snapshot.get('mentions', readMentions),
    recent: () => snapshot.get('recent', readRecent),
    warmMentions: () => snapshot.warm('mentions', readMentions),
    warmRecent: () => snapshot.warm('recent', readRecent),
  };
}

async function readHomeRecent(pool, candidates) {
  if (candidates) {
    if (!candidates.length) return [[]];
    return pool.query(
      `SELECT ${homeRecentFields},${homePostFields}
       FROM posts latest JOIN blogs b ON b.id=latest.blog_id
       WHERE (latest.id, latest.blog_id) IN (?) AND b.status='verified' AND latest.published_at<=UTC_TIMESTAMP()
       ${homeRecentOrder} LIMIT 10`,
      [candidates],
    );
  }
  return pool.query(
    `SELECT ${homeRecentFields},${homePostFields}
     ${homeRecentSource} ${homeRecentOrder} LIMIT 10`,
  );
}

/** Homepage needs bounded body-link evidence, eight authors and ten recent blogs.
 * Keep the full overview contract available, but do not collect unused catalog/description rows.
 * Compact recentBlogs intentionally omit description and postCount: the home sidebar only
 * renders identity, the latest article and its timestamp. Full overview retains those fields.
 * All SQL reads remain fresh and use the same admission boundary as the full projection. */
async function loadHomeProjection(pool, { onFailure, candidates, together } = {}) {
  let mentions;
  try {
    mentions = await overviewRead(pool, 'home.mentions', () =>
      candidates
        ? candidates
            .mentions()
            .catch(() => undefined)
            .then((ids) => loadHomeMentions(pool, new Date(), ids))
        : loadHomeMentions(pool),
    );
  } catch (error) {
    // A slow/temporarily unavailable mentions query must not take down the
    // rest of the homepage. Keep the state explicit so an empty list is never
    // presented as proof that there are no relations.
    onFailure?.(overviewFailureDetails(error, pool));
    mentions = {
      days: 90,
      evidenceType: 'direct-link',
      location: 'body',
      limit: 8,
      truncated: false,
      generatedAt: new Date().toISOString(),
      status: 'unavailable',
      items: [],
    };
  }
  const [authorRows, totalRows] = await together([
    overviewRead(pool, 'home.authors', () => pool.query(HOME_AUTHORS_SQL)),
    overviewRead(pool, 'home.totals', () =>
      pool.query(`SELECT (SELECT COUNT(*) FROM blogs WHERE status='verified') AS blogs,
      (SELECT COUNT(*) FROM posts p JOIN blogs b ON b.id=p.blog_id WHERE b.status='verified' AND (p.published_at IS NULL OR p.published_at<=UTC_TIMESTAMP())) AS posts,
      (SELECT MAX(last_crawl_success_at) FROM blogs WHERE status='verified') AS updatedAt`),
    ),
  ]);
  const [recentRows] = await overviewRead(pool, 'home.recentBlogs', async () =>
    readHomeRecent(pool, await candidates?.recent().catch(() => undefined)),
  );
  const icons = await overviewRead(pool, 'home.icons', () => iconManifest());
  // One tag read for every article the homepage shows; a failure leaves titles untagged, never the page down.
  const shownIds = [...mentions.items.map((m) => m.postId), ...recentRows.map((r) => r.latestPostId)];
  const postTags = await overviewRead(pool, 'home.postTags', () => loadPostTags(pool, shownIds, HOME_POST_TAG_LIMIT)).catch((error) => {
    onFailure?.(overviewFailureDetails(error, pool));
    return new Map();
  });
  const tagsOf = (id) => postTags.get(Number(id)) ?? null;
  const row = totalRows[0][0];
  return {
    view: 'home',
    generatedAt: new Date().toISOString(),
    cacheSeconds: 0,
    posts: [],
    tags: [],
    mentions: {
      ...mentions,
      items: mentions.items.map((m) => {
        const found = tagsOf(m.postId);
        return found ? { ...m, postTags: found.tags, postTagCount: found.tagCount } : m;
      }),
    },
    authors: authorRows[0],
    blogs: [],
    recentBlogs: recentRows.map(({ latestPostId, latestPostTitle, latestPostUrl, latestPostPublishedAt, ...blog }) => ({
      ...blog,
      iconUrl: iconUrl(blog.slug, icons),
      latestPost: latestPostId
        ? {
            id: Number(latestPostId),
            title: latestPostTitle,
            url: latestPostUrl,
            publishedAt: latestPostPublishedAt,
            ...tagsOf(latestPostId),
          }
        : null,
    })),
    totals: { blogs: Number(row.blogs), posts: Number(row.posts) },
    updatedAt: row.updatedAt,
  };
}

function readOverviewPosts(pool, candidates) {
  if (candidates?.length === 0) return Promise.resolve([[]]);
  return overviewRead(pool, 'full.posts', () =>
    pool.query(
      `SELECT p.id,p.guid,p.title,p.url,p.summary,p.author,p.published_at AS publishedAt,p.image_url AS imageUrl,
      b.slug AS blogSlug,b.name AS blogName ${publicPosts}
      ${candidates ? 'AND (p.id, p.blog_id) IN (?)' : ''} ${latestPostOrder} LIMIT 200`,
      candidates ? [candidates] : [],
    ),
  );
}

function readOverviewTags(pool) {
  return overviewRead(pool, 'full.tags', () =>
    // Count per tag id first, then join the tag's text: grouping ~800k rows on slug/label strings took 3-4 s
    // (2026-11-09), this ~0.9 s with the same 100 rows. COUNT(*) is COUNT(DISTINCT p.id): post_tags' key is (post_id,tag_id).
    pool.query(`SELECT t.slug,t.label,agg.postCount,agg.blogCount FROM (
      SELECT pt.tag_id,COUNT(*) AS postCount,COUNT(DISTINCT p.blog_id) AS blogCount
      FROM post_tags pt JOIN posts p ON p.id=pt.post_id JOIN blogs b ON b.id=p.blog_id
      WHERE b.status='verified' AND pt.status='active' AND (p.published_at IS NULL OR p.published_at<=UTC_TIMESTAMP())
      GROUP BY pt.tag_id) agg
      JOIN tags t ON t.id=agg.tag_id WHERE t.visibility='public' AND t.status='active'
      ORDER BY agg.blogCount DESC,agg.postCount DESC,t.slug LIMIT 100`),
  );
}

async function projectOverviewArticles(pool, [posts], onFailure) {
  const postTags = await overviewRead(pool, 'full.postTags', () =>
    loadPostTags(
      pool,
      posts.map((p) => p.id),
    ),
  ).catch((error) => {
    onFailure?.(overviewFailureDetails(error, pool));
    return new Map();
  });
  const genres = await readBlogGenres(
    pool,
    posts.map((post) => post.blogSlug),
    () => {
      onFailure?.({ operation: 'full.genres', message: 'blog genres unavailable' });
    },
  );
  return {
    genreStatus: genres.status,
    posts: posts.map((post) =>
      publicPost({
        ...post,
        ...(genres.status === 'ready'
          ? {
              blogGenres:
                genres.blogs
                  .get(post.blogSlug)
                  ?.items.filter((item) => item.visible)
                  .map((item) => item.genre) ?? [],
            }
          : {}),
        ...postTags.get(Number(post.id)),
      }),
    ),
  };
}

/** Read-only projection for the shared Next UI. Counts describe indexed data,
 * not traffic, quality, or growth. No sibling database is queried. */
async function loadProjection(pool, { onFailure, together } = {}) {
  const [postRows, tagRows, authorRows, blogRows, totalRows, recentRows] = await together([
    readOverviewPosts(pool),
    readOverviewTags(pool),
    overviewRead(pool, 'full.authors', () => pool.query(FULL_AUTHORS_SQL)),
    overviewRead(pool, 'full.blogs', () =>
      pool.query(`SELECT ${blogFields} FROM blogs b ${latestJoin} WHERE b.status='verified' ORDER BY postCount DESC,b.name LIMIT 200`),
    ),
    overviewRead(pool, 'full.totals', () =>
      pool.query(`SELECT (SELECT COUNT(*) FROM blogs WHERE status='verified') AS blogs,
      (SELECT COUNT(*) FROM posts p JOIN blogs b ON b.id=p.blog_id WHERE b.status='verified' AND (p.published_at IS NULL OR p.published_at<=UTC_TIMESTAMP())) AS posts,
      (SELECT MAX(last_crawl_success_at) FROM blogs WHERE status='verified') AS updatedAt`),
    ),
    overviewRead(pool, 'full.recentBlogs', () =>
      pool.query(`SELECT ${blogFields} FROM blogs b ${latestJoin} WHERE b.status='verified' AND latest.published_at IS NOT NULL
      ORDER BY latest.published_at DESC,latest.id DESC,b.id LIMIT 20`),
    ),
  ]);
  const icons = await overviewRead(pool, 'full.icons', () => iconManifest());
  const articles = await projectOverviewArticles(pool, postRows, onFailure);
  const row = totalRows[0][0];
  return {
    generatedAt: new Date().toISOString(),
    cacheSeconds: 0,
    ...articles,
    tags: tagRows[0],
    authors: authorRows[0],
    blogs: blogRows[0].map((blog) => blogDto(blog, icons)),
    recentBlogs: recentRows[0].map((blog) => blogDto(blog, icons)),
    totals: { blogs: Number(row.blogs), posts: Number(row.posts) },
    updatedAt: row.updatedAt,
  };
}
