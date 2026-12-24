// Stand-in for the blog gateway that answers only invented data (fixture-data.mjs): no database, no
// recording of the real site, no network. Same scenario switch as snapshot-gateway.mjs.
//
//   node docs/design-review/tools/fixture-gateway.mjs --port 18491
//   node docs/design-review/tools/fixture-gateway.mjs --check     every answer against web/src/lib/public-contracts.ts
//
//   GET /__state?data=normal|empty|error|loading&session=out|in|admin
// Writes are never performed: an admin or reader POST answers a harmless sample result.
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as F from './fixture-data.mjs';

const args = process.argv.slice(2);
const port = Number(args[args.indexOf('--port') + 1] || 18491);
const web = resolve(dirname(fileURLToPath(import.meta.url)), '../../../web');
const { publicKindOf } = await import(join(web, 'src/lib/public-paths.ts'));
const { EMPTY, PATHS } = await import(join(web, 'test/public-payloads.ts'));
const { validPublicPayload } = await import(join(web, 'src/lib/public-contracts.ts'));

let scenario = { data: 'normal', session: 'out' };
let held = [];
const updatedAt = F.ago(24 * 60e3);
const blogOf = (key) => F.BLOGS.find((b) => b.slug === key || b.canonicalPath === `/blogs/${key}/`);
const topicOf = (key) => F.TOPICS.find((t) => t.id === key || t.label === key);
const entity = (t) => t.id.slice(4);
const page = (rows, cursor, size) => {
  const at = Number(cursor ?? 0) || 0;
  return { rows: rows.slice(at, at + size), next: at + size < rows.length ? String(at + size) : null };
};
const profileMention = (i) => {
  const { postId, postTitle, postUrl, publishedAt, sourceBlogSlug, sourceBlogName, sourceBlogCanonicalPath, sourceIconUrl, quote, postTags, postTagCount } = F.mention(i);
  return { postId: postId * 100 + i, postTitle, postUrl, publishedAt, sourceBlogSlug, sourceBlogName, sourceBlogCanonicalPath, sourceIconUrl, quote, postTags, postTagCount };
};
const overview = () => ({
  posts: F.RECENT.slice(0, 60), tags: F.tagRows, authors: [], blogs: F.BLOGS.slice(0, 48),
  recentBlogs: F.BLOGS.slice(0, 20).map((b) => { const p = F.postsOf(b, 1)[0]; return { ...b, latestPost: { id: p.id, title: p.title, url: p.url, publishedAt: p.publishedAt, tags: p.tags, tagCount: p.tagCount } }; }),
  totals: { blogs: F.BLOGS.length, posts: 18764 }, updatedAt,
});

/** The invented answer for one public path, or null for "not found". */
function answer(kind, url) {
  const { pathname, searchParams: q } = new URL(url, 'http://x');
  const parts = pathname.split('/').slice(1).map(decodeURIComponent);
  const days = Number(q.get('days') ?? 30);
  switch (kind) {
    case 'overview': return overview();
    case 'articleOverview': return { posts: F.RECENT.slice(0, 60), genreStatus: 'ready' };
    case 'tagOverview': return { tags: F.tagRows, updatedAt };
    case 'homeOverview': {
      const all = overview();
      return { ...all, view: 'home', generatedAt: updatedAt, cacheSeconds: 0, posts: [], tags: [], blogs: [], recentBlogs: all.recentBlogs.slice(0, 10), mentions: { ...EMPTY.homeOverview.mentions, generatedAt: updatedAt, truncated: true, items: Array.from({ length: 8 }, (_, i) => F.mention(i)) } };
    }
    case 'homeTopics': return { ...EMPTY.homeTopics, generatedAt: updatedAt, items: F.TOPICS.slice(0, 8).map(({ blogList, ...t }) => t), cloudItems: F.TOPICS.map(({ blogList, ...t }) => t), cloudTruncated: false, truncated: true };
    case 'mentions': { const { rows, next } = page(Array.from({ length: 36 }, (_, i) => F.mention(i)), q.get('cursor'), 12); return { ...EMPTY.mentions, generatedAt: updatedAt, items: rows, nextCursor: next }; }
    case 'collectionCount': return { blogs: F.BLOGS.length };
    case 'catalog': return F.catalog(q);
    case 'authors': return EMPTY.authors;
    case 'search': {
      const term = (q.get('q') ?? '').toLowerCase();
      const rows = F.RECENT.filter((p) => (!q.get('blog') || p.blogSlug === q.get('blog')) && `${p.title} ${p.blogName} ${p.tags.map((t) => t.label)}`.toLowerCase().includes(term));
      const at = (Number(q.get('page') ?? 1) - 1) * 20;
      return { items: rows.slice(at, at + 20).map((p) => ({ ...p, snippet: p.summary, matchSource: 'metadata', articleId: p.id, contextSource: 'title' })), pagination: { page: Number(q.get('page') ?? 1), pageSize: 20, hasMore: rows.length > at + 20 }, coverage: { limit: 1000, scannedPosts: 1000, truncated: false }, query: q.get('q') };
    }
    case 'topics': return { days, order: q.get('order') === 'blogs' ? 'blogs' : 'heat', vocabulary: F.vocabulary, matchingPolicy: F.matchingPolicy, coverage: { datedPosts: 900 * days / 30, unknownDatePosts: 9, bodyObservedPosts: 820, matchedPosts: 611, cappedPosts: 0 }, items: [...F.TOPICS].sort((a, b) => (q.get('order') === 'blogs' ? b.blogs - a.blogs : b.heat * b.blogs - a.heat * a.blogs)), truncated: false, minimumBlogs: 2, limit: 100 };
    case 'topic': {
      const t = topicOf(parts[2]);
      if (!t) return null;
      const blogs = t.blogList.map((b) => blogOf(b.slug));
      const articles = blogs.flatMap((b, i) => F.postsOf(b, 2, b.id + i)).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, 30);
      return { days, vocabulary: F.vocabulary, matchingPolicy: F.matchingPolicy, topic: { id: t.id, label: t.label, canonicalPath: t.canonicalPath, source: t.source, canonicalId: t.id, matchingStatus: 'active', matchingRule: t.matchingRule, matchingReason: t.matchingReason }, blogs: blogs.map((b, i) => ({ id: b.id, slug: b.slug, canonicalPath: b.canonicalPath, name: b.name, iconUrl: b.iconUrl, posts: Math.max(1, 6 - Math.floor(i / 4)), score: 9 - i * 0.2, titlePosts: 1, bodyOnlyPosts: 0 })), articles: articles.map(({ id, title, url, publishedAt, imageUrl, blogSlug, blogCanonicalPath, blogName }) => ({ id, title, url, publishedAt, imageUrl, blogSlug, blogCanonicalPath, blogName, iconUrl: blogOf(blogSlug).iconUrl })), truncated: false };
    }
    case 'relations': return F.relations(days);
    case 'traffic': return q.get('blog') ? { ...F.TRAFFIC, blogs: F.TRAFFIC.blogs.filter((b) => b.slug === blogOf(q.get('blog'))?.slug) } : F.TRAFFIC;
    case 'tag': {
      const row = F.tagRows.find((t) => t.slug === parts[2]);
      if (!row) return null;
      const posts = F.RECENT.filter((p) => p.tags.some((t) => t.slug === row.slug));
      return { tag: { id: 1, slug: row.slug, label: row.label }, posts, blogs: [...new Set(posts.map((p) => p.blogSlug))].map((s) => ({ ...blogOf(s), postCount: posts.filter((p) => p.blogSlug === s).length })) };
    }
    case 'blogPage': case 'topicPage': {
      if (kind === 'topicPage') { const t = topicOf(parts[3]); return t ? { page: { entityId: entity(t), stableId: t.id, slug: t.label, canonicalPath: t.canonicalPath, windowDays: 90, posts: t.posts, blogs: t.blogs, currentVersion: 'fixture' } } : null; }
      const b = blogOf(parts[3]);
      return b ? { page: { entityId: String(b.id), stableId: b.slug, slug: `${b.slug}.example`, canonicalPath: b.canonicalPath, windowDays: 90, posts: b.postCount, blogs: 1, currentVersion: 'fixture' } } : null;
    }
    default: {
      const b = blogOf(parts[2]);
      if (!b) return null;
      // The last invented blog has no collected articles yet.
      const sparse = b.id === F.BLOGS.length;
      if (kind === 'blog') return { blog: { ...b, ...(sparse ? { postCount: 0, lastPublishedAt: null, postingIntervalHours: null } : {}), authors: b.authorCount > 1 ? ['阿晴', '小滿', '一然'].map((displayName, i) => ({ id: i + 1, displayName, isPrimary: i === 0 })) : [], tags: sparse ? [] : F.tagRows.slice(0, 14), tagsUrl: null, genreState: { status: 'ready', items: sparse ? [] : F.genresOf(b).map(({ value, label }) => ({ genre: value, label, source: 'ai', visible: true, agrees: 2, disagrees: 0, adminOverride: null })) } }, posts: sparse ? [] : F.postsOf(b, 50) };
      if (sparse) return kind === 'blogTech' ? { generatedAt: updatedAt, method: F.techMethod, blog: F.techBlog(b) } : { ...EMPTY[kind], ...(kind === 'blogRelations' ? { blogId: b.id, nodes: [b] } : {}) };
      if (kind === 'blogRelations') {
        const all = F.relations(90);
        const outgoing = all.edges.filter((e) => e.sourceBlogId === b.id), incoming = all.edges.filter((e) => e.targetBlogId === b.id);
        return { ...all, blogId: b.id, outgoing, incoming, evidence: [], evidenceTruncated: false, nonBodyEvidence: [], nonBodyEvidenceTruncated: false, sharedTags: { status: 'not-enabled' }, textSimilarity: { status: 'not-enabled' }, profileTruncated: false };
      }
      if (kind === 'blogMentions') return { ...EMPTY.blogMentions, items: Array.from({ length: 6 }, (_, i) => profileMention(i)), truncated: true };
      if (kind === 'blogMentionFeed') { const { rows, next } = page(Array.from({ length: 32 }, (_, i) => profileMention(i)), q.get('cursor'), 20); return { ...EMPTY.blogMentionFeed, items: rows, nextCursor: next }; }
      if (kind === 'blogTopics') return { days, vocabulary: F.vocabulary, matchingPolicy: F.matchingPolicy, items: F.TOPICS.slice(b.id % 5, 24 + (b.id % 5)).map(({ blogList, ...t }) => ({ ...t, posts: Math.max(1, Math.round(t.posts / 6)), blogs: 1 })), truncated: false, minimumBlogs: 1 };
      if (kind === 'blogInference') return { label: 'AI 推定', overridden: false, provenance: { coverage: 'rss-summary', modelAlias: 'fixture', updatedAt }, profile: { bio: '作者記錄日常與工具，文章以長文為主，常附上自己拍的照片與實作步驟。', topics: ['生活', '工具', '旅行'] }, topics: [] };
      if (kind === 'blogContent') return { blog: { slug: b.slug, name: b.name, platform: 'wordpress', lastMethod: 'rss-content', status: 'ok', lastAttemptAt: updatedAt, lastSuccessAt: updatedAt }, sources: [{ status: 'ok', source: 'rss-content', completeness: 'full', count: b.postCount }], publicContent: 'summary-only' };
      if (kind === 'tech' ) return F.tech(q);
      if (kind === 'blogTech') return { generatedAt: updatedAt, method: F.techMethod, blog: F.techBlog(b) };
      return null;
    }
  }
}
const publicAnswer = (kind, url) => (kind === 'tech' ? F.tech(new URL(url, 'http://x').searchParams) : kind === 'blogQueue' ? F.queue(new URL(url, 'http://x').searchParams) : answer(kind, url));

if (args.includes('--check')) {
  const b = F.BLOGS[0].slug, t = encodeURIComponent(F.TOPICS[0].id);
  const paths = { ...PATHS, blogPage: `/api/pages/blogs/${b}.example`, topicPage: `/api/pages/topics/${encodeURIComponent(F.TOPICS[0].label)}`, topic: `/api/topics/${t}?days=30`, traffic: `/api/traffic?blog=${b}`, tag: `/api/tags/${encodeURIComponent(F.tagRows[0].slug)}`, mentions: '/api/mentions', blogQueue: '/api/blog-queue', tech: '/api/tech', search: '/api/search?q=AI&page=1&limit=20', blog: `/api/blogs/${b}`, ...Object.fromEntries(['relations', 'topics', 'inference', 'content', 'mentions', 'tech'].map((s) => [`blog${s[0].toUpperCase()}${s.slice(1)}`, `/api/blogs/${b}/${s}${s === 'relations' || s === 'topics' ? '?days=90' : ''}`])), blogMentionFeed: `/api/blogs/${b}/mentions/all` };
  let bad = 0;
  for (const [kind, path] of Object.entries(paths)) {
    const ok = publicKindOf(path) === kind && validPublicPayload(kind, publicAnswer(kind, path));
    if (!ok) bad++;
    console.log(ok ? 'ok  ' : 'FAIL', kind, path);
  }
  process.exit(bad ? 1 : 0);
}

const send = (res, status, type, body, extra = {}) => { res.writeHead(status, { 'content-type': type, 'cache-control': 'private, no-store', ...extra }); res.end(body); };
const json = (res, status, value) => send(res, status, 'application/json; charset=utf-8', JSON.stringify(value));

function privateAnswer(req, res, url) {
  const { pathname, searchParams: q } = new URL(url, 'http://x');
  const { session, data } = scenario;
  const user = session === 'admin' ? F.ADMIN : session === 'in' ? F.READER : null;
  if (pathname === '/auth/me') return json(res, 200, { enabled: true, user });
  if (pathname.startsWith('/auth/google')) return send(res, 302, 'text/plain', '', { location: '/login/' });
  if (!user) return json(res, 401, { error: 'login required' });
  if (pathname === '/api/me/capabilities') return json(res, 200, { admin: session === 'admin' });
  if (data === 'loading') return void held.push(res);
  if (data === 'error') return json(res, 503, { error: 'unavailable' });
  const empty = data === 'empty';
  if (pathname.startsWith('/auth/me/api-keys')) return json(res, 200, { csrfToken: 'fixture', max: 3, keys: empty ? [] : [{ id: '7', label: '個人閱讀器', prefix: 'wb_live_demo', createdAt: F.ago(50 * 864e5), lastUsedAt: F.ago(7e6) }] });
  if (pathname === '/api/me/follows') return json(res, 200, { follows: empty ? [] : F.FOLLOWS });
  if (pathname === '/api/me/sites') return json(res, 200, empty ? { claims: [], recommendations: [], requests: [], challenges: [] } : F.MY_SITES);
  if (pathname.startsWith('/api/admin/')) {
    if (session !== 'admin') return json(res, 403, { error: 'forbidden' });
    if (req.method !== 'GET') return json(res, 200, { results: [{ id: 900, status: 'approved' }, { id: 901, status: 'deferred' }] });
    if (pathname === '/api/admin/session') return json(res, 200, { csrfToken: 'fixture' });
    if (pathname === '/api/admin/discovery') return json(res, 200, empty ? { candidates: [], nextCursor: null } : F.adminCandidates(q));
    if (pathname === '/api/admin/blogs') return json(res, 200, empty ? { partial: false, blogs: [] } : F.ADMIN_BLOGS);
    if (pathname === '/api/admin/accounts') return json(res, 200, empty ? { ...F.ADMIN_ACCOUNTS, accounts: [] } : F.ADMIN_ACCOUNTS);
    if (pathname === '/api/admin/audits') return json(res, 200, empty ? { items: [], nextCursor: null } : F.ADMIN_AUDITS);
  }
  return json(res, 404, { error: 'not in fixture' });
}

createServer((req, res) => {
  const url = req.url ?? '/';
  try {
    if (url.startsWith('/__state')) {
      const p = new URL(url, 'http://x').searchParams;
      scenario = { data: p.get('data') ?? 'normal', session: p.get('session') ?? 'out' };
      for (const r of held) if (!r.writableEnded) json(r, 503, { error: 'released' });
      held = [];
      return json(res, 200, scenario);
    }
    if (url === '/healthz') return send(res, 200, 'text/plain', 'ok');
    if (/^\/(?:auth|me)(?:[/?]|$)|^\/api\/(?:me|admin)(?:[/?]|$)/.test(url)) return privateAnswer(req, res, url);
    if (/^\/api\/blogs\/[^/]+\/follow$/.test(url)) return json(res, scenario.session === 'out' ? 401 : 200, { ok: true });
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'read-only fixture' });
    // Two thirds of the blogs have an icon; fixture-capture.mjs draws /favicons/<slug>.png.
    if (url === '/api/icons') return json(res, 200, Object.fromEntries(F.BLOGS.filter((b) => b.iconUrl).map((b) => [b.slug, { revision: 'fixture' }])));
    if (url.startsWith('/api/blog-suggestions')) return json(res, 200, { state: 'new', home: 'https://new-blog.example/' });
    if (url === '/api/status') return scenario.data === 'error' ? json(res, 503, { error: 'unavailable' }) : json(res, 200, { status: 'ok', version: 'v1', updatedAt, endpoints: [{ path: '/api/v1/blogs', summary: '查詢收錄的部落格' }, { path: '/api/v1/articles', summary: '查詢近期文章' }, { path: '/api/v1/topics', summary: '查詢共同話題' }] });
    const kind = publicKindOf(url);
    if (!kind) return json(res, 404, { error: 'not in fixture' });
    if (scenario.data === 'loading') return void held.push(res);
    if (scenario.data === 'error') return json(res, 503, { error: 'Service unavailable' });
    if (scenario.data === 'empty') return json(res, 200, EMPTY[kind]);
    const body = publicAnswer(kind, url);
    return body ? json(res, 200, body) : json(res, 404, { error: 'not found' });
  } catch (error) {
    console.error(url, error);
    if (!res.headersSent) json(res, 502, { error: 'fixture gateway error' });
  }
}).listen(port, '127.0.0.1', () => console.log(`fixture gateway on 127.0.0.1:${port}`));
