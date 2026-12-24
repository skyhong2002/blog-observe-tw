// Entirely invented data for design-review screenshots: no real blog, author, reader or article.
// Names are made up, every address is under .example (RFC 2606). Deterministic: the same input always
// gives the same page, so two versions can be photographed under identical conditions.
export const NOW = Date.parse('2026-12-20T10:20:00+08:00');
const HOUR = 3600e3;
const DAY = 24 * HOUR;
export const iso = (ms) => new Date(ms).toISOString();
export const ago = (ms) => iso(NOW - ms);

/** Small deterministic generator (mulberry32), one per topic so adding rows in one place moves nothing else. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash64 = (text) => {
  let out = '';
  for (let i = 0; i < 8; i++) {
    let h = 2166136261 ^ (i * 16777619);
    for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
    out += (h >>> 0).toString(16).padStart(8, '0');
  }
  return out;
};

const NAMES = [
  ['晨光筆記', 'morning-notes', '生活'],
  ['山腳下的廚房', 'foothill-kitchen', '美食'],
  ['慢速鐵道', 'slow-rail', '旅遊'],
  ['Kernel 茶水間', 'kernel-pantry', '科技'],
  ['紙本時間', 'paper-hours', '閱讀'],
  ['南風建築散步', 'southwind-arch', '設計'],
  ['一個人的觀測站', 'solo-observatory', '科學'],
  ['Mori 的底片盒', 'mori-film', '攝影'],
  ['後陽台植物誌', 'balcony-flora', '生活'],
  ['Debug 到天亮', 'debug-till-dawn', '科技'],
  ['巷口電影院', 'alley-cinema', '影評'],
  ['島嶼步道手冊', 'island-trails', '旅遊'],
  ['半熟工程師', 'medium-rare-dev', '科技'],
  ['字型控的抽屜', 'type-drawer', '設計'],
  ['咖啡與統計', 'coffee-and-stats', '科學'],
  ['The Quiet Terminal — notes on small tools and long evenings', 'quiet-terminal', '科技'],
  ['阿土伯看農業', 'farm-watch', '生活'],
  ['讀冊巷', 'reading-lane', '閱讀'],
  ['小書桌大宇宙', 'desk-universe', '科學'],
  ['週末木工房', 'weekend-woodshop', '手作'],
  ['海邊的資料庫', 'seaside-db', '科技'],
  ['不專業影評人', 'amateur-critic', '影評'],
  ['灶咖日記', 'stove-diary', '美食'],
  ['地圖迷路中', 'lost-in-maps', '旅遊'],
  ['遊戲櫃', 'game-shelf', '遊戲'],
  ['夜車廣播', 'night-train-radio', '音樂'],
  ['深夜編輯台', 'late-desk', '閱讀'],
  ['Pixel 與麵包', 'pixel-and-bread', '設計'],
  ['法律人的午休', 'legal-lunch', '社會'],
  ['五樓的貓', 'fifth-floor-cat', '生活'],
  ['雨天資安筆記', 'rainy-infosec', '科技'],
  ['跑步的語言學', 'running-linguist', '語言'],
  ['老屋修繕日誌', 'old-house-log', '手作'],
  ['台語練習簿', 'taigi-workbook', '語言'],
  ['獨立樂評', 'indie-ear', '音樂'],
  ['開源小鎮', 'oss-town', '科技'],
  ['護理站的窗', 'ward-window', '社會'],
  ['二手書與雨', 'used-books-rain', '閱讀'],
  ['露營新手村', 'camp-rookie', '旅遊'],
  ['家庭實驗室', 'home-lab', '科技'],
  ['手沖曲線', 'pour-curve', '美食'],
  ['城市聲音採集', 'city-field-recording', '音樂'],
  ['理財慢半拍', 'slow-finance', '財經'],
  ['教室後排', 'back-row', '教育'],
  ['觀鳥的早晨', 'bird-morning', '科學'],
  ['介面考古學', 'ui-archaeology', '設計'],
  ['短篇練習', 'short-drafts', '閱讀'],
  ['移居第三年', 'third-year-abroad', '旅遊'],
];
const TITLES = [
  '把十年的照片整理成一個資料夾之後',
  '用 Raspberry Pi 做一台只會播歌的收音機',
  '花東縱谷三天兩夜：不開車也能走完的路線',
  '為什麼我又回來寫部落格',
  '讀《看不見的城市》：城市是記憶的索引',
  '第一次自己換水龍頭，花了四個小時',
  '從 RSS 讀者的角度看 2026 年的個人網站',
  'SQLite 在小型專案裡夠用嗎？一年後的回顧',
  '冬天的滷肉飯與三個容易失敗的地方',
  '賞鳥入門：望遠鏡倍率不是越高越好',
  '台北老公寓的採光，我們試過的五種方法',
  '寫給剛開始學寫程式的你',
  '年底閱讀清單：今年讀完的 24 本書',
  '一台二手底片機的維修紀錄',
  '本機 LLM 能不能幫忙整理筆記？實測三個星期',
  '搬到海邊工作一年：網路、濕氣與孤獨',
  '關於截止日期，我學到的幾件事',
  '合歡山北峰看雲海的時間表',
  '自架相簿服務的備份策略（附設定檔）',
  '這個月聽的五張專輯',
  '設計系統不是元件庫',
  '跟長輩解釋什麼是釣魚簡訊',
  '麵包失敗學：水量、溫度與耐心',
  '把部落格從 WordPress 搬到靜態網站的完整過程，以及那些沒有人提醒我的小地方',
];
const TAGS = ['生活', '程式設計', '閱讀', '旅行', '攝影', '開源', '料理', '電影', '自架服務', '設計', '寫作', '音樂', '咖啡', '登山', 'RSS', 'AI', '手作', '資安', '鐵道', '植物', '語言學習', '老屋', '天文', '理財'];
const TOPIC_WORDS = ['AI', '部落格', '旅行', 'RSS', '自架服務', '底片', '咖啡', '花東', '開源', '老屋', '獨立書店', '露營', '電影節', '滷肉飯', '語言學習', '合歡山', 'SQLite', '賞鳥', '靜態網站', '黑膠', '資安', '年終回顧', '數位遊牧', '字型', '手沖', '鐵道', 'Raspberry Pi', '田野錄音', '木工', '雲海', '植物', '望遠鏡', '隱私', '設計系統', '閱讀清單', '釣魚簡訊', '天文', '備份', '獨立遊戲', '樂團', '城市散步', '共筆', '冬至', '跨年', '農業', '護理', '法律', '教育', '理財', '台語'];
const QUOTES = [
  '這個做法是從這篇文章學來的，作者把每一步都拍了照片，連失敗的地方也沒有省略。',
  '前陣子讀到一篇談個人網站的文章，裡面說「慢慢寫比常常寫重要」，我一直記著。',
  '路線參考了這份手冊，不過第二天我們改走另一邊，風景更好。',
  '備份的部分建議直接看原文，設定檔寫得比我清楚很多。',
  '同一張專輯，這裡有完全相反的意見，兩篇一起讀很有意思。',
];

export const BLOGS = NAMES.map(([name, slug, category], i) => {
  const r = rng(i + 11);
  const posts = Math.round(18 + r() * r() * 1600);
  const latest = Math.round((i < 24 ? i * 2.7 + 0.4 : 40 + (i - 24) * 71) * HOUR);
  return {
    id: i + 1,
    slug,
    canonicalPath: `/blogs/${slug}.example/`,
    name,
    url: `https://${slug}.example/`,
    category,
    // A third of the blogs offer no icon, as on the real site: their first character stands in.
    iconUrl: i % 3 === 2 ? null : `https://icons.example/${slug}.svg`,
    statusLabel: ['BlogBlog.Club 名單自動收錄', 'RSS 自動驗證', '已核對部落格入口', 'IndieWeb 名單自動收錄'][i % 4],
    description: '記錄日常、工具與走過的地方。文章不定期更新，歡迎用 RSS 訂閱。',
    lastCrawlSuccessAt: ago((0.4 + (i % 6)) * HOUR),
    lastPublishedAt: ago(latest),
    expectedIntervalHours: 168,
    postingIntervalHours: [24, 72, 168, 336, 720][i % 5],
    crawlIntervalHours: 6,
    postCount: posts,
    authorCount: i % 7 === 3 ? 3 : 1,
    siteKind: ['personal', 'personal', 'personal', 'group', 'unknown', 'personal', 'organization'][i % 7],
    robots: { outcome: i % 9 === 4 ? 'partial' : i % 11 === 7 ? 'unreachable' : i % 5 === 1 ? 'missing' : 'allowed', httpStatus: i % 11 === 7 ? 503 : i % 5 === 1 ? 404 : 200, error: null, disallow: i % 9 === 4 ? ['/wp-admin/', '/search'] : [], checkedAt: ago(9 * HOUR), readableAt: ago(9 * HOUR) },
  };
});

const GENRES = { 生活: 'life', 美食: 'food', 旅遊: 'travel', 科技: 'tech', 閱讀: 'reading', 設計: 'design', 攝影: 'photography', 遊戲: 'games', 財經: 'finance' };
const GENRE_LABELS = { tech: '技術', programming: '程式' };
/** The directory's tags: one or two per blog, none for every ninth, as on the real site. */
export const genresOf = (b) => {
  if (b.id % 9 === 0) return [];
  const own = GENRES[b.category] ?? 'culture';
  return [[own, GENRE_LABELS[own] ?? (own === 'culture' ? '藝文' : b.category)], ...(b.category === '科技' && b.id % 2 ? [['programming', '程式']] : b.id % 4 === 1 ? [['diary', '日記']] : [])].map(([value, label]) => ({ value, label }));
};
const tagOf = (label) => ({ slug: label, label });
let serial = 5000;
export function postsOf(blog, count, seed = blog.id) {
  const r = rng(seed * 97);
  const first = NOW - Date.parse(blog.lastPublishedAt);
  return Array.from({ length: count }, (_, i) => {
    const title = TITLES[(blog.id * 5 + i * 7) % TITLES.length];
    const id = blog.id * 1000 + i;
    const tags = [TAGS[(blog.id + i) % TAGS.length], TAGS[(blog.id * 3 + i * 5) % TAGS.length], TAGS[(i * 7 + 2) % TAGS.length]];
    const shown = [...new Set(tags)].map(tagOf);
    return {
      id,
      guid: `fixture-${id}`,
      title,
      url: `${blog.url}posts/${id}`,
      summary: `${QUOTES[(blog.id + i) % QUOTES.length]}這次把過程重新整理，補上當時沒寫清楚的細節，也附上之後修正的部分。`,
      author: blog.authorCount > 1 ? ['阿晴', '小滿', '一然'][i % 3] : null,
      publishedAt: ago(first + i * (blog.postingIntervalHours * (0.6 + r() * 0.8)) * HOUR),
      blogSlug: blog.slug,
      blogCanonicalPath: blog.canonicalPath,
      blogName: blog.name,
      imageUrl: (blog.id + i) % 3 === 0 ? `https://images.example/${(blog.id + i) % 12}.svg` : null,
      blogGenres: genresOf(blog).map((g) => g.value),
      tags: shown,
      tagCount: shown.length + (i % 4 === 0 ? 3 : 0),
    };
  });
}
export const RECENT = BLOGS.flatMap((b) => postsOf(b, 5)).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

export const topicId = (label) => `tag:${hash64(label)}`;
export const TOPICS = TOPIC_WORDS.map((label, i) => {
  const r = rng(i + 500);
  const blogs = Math.max(2, Math.round(31 * Math.exp(-i / 14)));
  const posts = blogs + Math.round(blogs * (0.4 + r() * 1.8));
  const titlePosts = Math.round(posts * (0.2 + r() * 0.5));
  return {
    id: topicId(label),
    label,
    canonicalPath: `/topics/${encodeURIComponent(label)}/`,
    source: i % 13 === 9 ? 'rss-category' : 'tag-vocabulary',
    score: +(blogs * 1.7 + r()).toFixed(2),
    posts,
    blogs,
    titlePosts,
    bodyOnlyPosts: posts - titlePosts,
    recentShare: posts / 900,
    baselineShare: posts / 900 / (0.7 + r() * 2.6),
    lift: +(0.7 + r() * 2.6).toFixed(2),
    heat: +(0.8 + r() * 3).toFixed(2),
    matchingRule: i % 17 === 5 ? 'title-only' : 'title-and-body',
    matchingReason: i % 17 === 5 ? 'high-document-frequency-title-only' : null,
    blogList: Array.from({ length: blogs }, (_, n) => BLOGS[(i * 7 + n * 5) % BLOGS.length]).map(({ slug, name, iconUrl }) => ({ slug, name, iconUrl })).filter((b, n, all) => all.findIndex((x) => x.slug === b.slug) === n),
  };
});
export const vocabulary = { status: 'ready', source: 'tag-vocabulary', version: 'fixture-2026-12-20', coverage: 'observed-article-window', syncedAt: ago(3 * HOUR), window: { since: ago(90 * DAY), until: ago(0) }, invalidTagCount: 0 };
export const matchingPolicy = { version: 'fixture', policyVersion: 'fixture', titleWeight: 3, bodyWeight: 1, sameBlogDecay: 0.5, sources: ['tag-vocabulary', 'rss-category'], recentBackfillHours: 48, frequency: { baselineDays: 365, highFrequencyRatio: 0.02, reason: 'high-document-frequency-title-only', version: 'fixture' } };

export const mention = (i) => {
  const post = RECENT[(i * 3 + Math.floor(i / 3)) % RECENT.length];
  const source = BLOGS.find((b) => b.slug === post.blogSlug);
  const target = BLOGS[(source.id + 6 + i * 5) % BLOGS.length] === source ? BLOGS[0] : BLOGS[(source.id + 6 + i * 5) % BLOGS.length];
  const quote = QUOTES[i % QUOTES.length];
  return {
    postId: post.id, postTitle: post.title, postUrl: post.url, postImageUrl: post.imageUrl, publishedAt: ago((i * 5 + 1.2) * HOUR),
    sourceBlogId: source.id, sourceBlogSlug: source.slug, sourceBlogName: source.name, sourceBlogCanonicalPath: source.canonicalPath, sourceIconUrl: source.iconUrl,
    targetBlogId: target.id, targetBlogSlug: target.slug, targetBlogName: target.name, targetBlogCanonicalPath: target.canonicalPath, targetHomeUrl: target.url,
    targetUrl: `${target.url}posts/${target.id * 1000}`, targetDomain: `${target.slug}.example`, targetIconUrl: target.iconUrl,
    evidenceType: 'direct-link', location: 'body', anchor: '這篇文章', context: quote, quote: `${quote}…`, postTags: post.tags.slice(0, 3), postTagCount: post.tagCount,
    observedAt: ago((i * 5 + 1) * HOUR), matchVersion: 'fixture', contextSource: 'body',
  };
};

const EDGE_SEED = 77;
export function relations(days) {
  const r = rng(EDGE_SEED + days);
  const size = { 7: 16, 30: 34, 90: 46 }[days] ?? 34;
  const nodes = BLOGS.slice(0, size).map(({ id, slug, name, iconUrl, canonicalPath }) => ({ id, slug, name, iconUrl, canonicalPath }));
  const edges = [];
  const seen = new Set();
  const add = (s, t, count, mutual) => {
    const key = `${s}>${t}`;
    if (s === t || seen.has(key)) return;
    seen.add(key);
    edges.push({ sourceBlogId: s, targetBlogId: t, sourceBlogCanonicalPath: BLOGS[s - 1].canonicalPath, targetBlogCanonicalPath: BLOGS[t - 1].canonicalPath, count, share: +(0.05 + r() * 0.4).toFixed(3), firstMentionAt: ago(days * 0.8 * DAY), lastMentionAt: ago(r() * days * 0.7 * DAY), mutual });
  };
  for (let i = 1; i <= size; i++) add(i, 1 + Math.floor(r() * r() * size), 1 + Math.floor(r() * (days / 8)), false);
  for (let i = 0; i < Math.floor(size / 5); i++) {
    const [a, b] = [1 + i * 2, 4 + i * 3];
    if (b > size) break;
    seen.delete(`${a}>${b}`);
    seen.delete(`${b}>${a}`);
    for (let n = edges.length - 1; n >= 0; n--) if ((edges[n].sourceBlogId === a && edges[n].targetBlogId === b) || (edges[n].sourceBlogId === b && edges[n].targetBlogId === a)) edges.splice(n, 1);
    add(a, b, 2 + Math.floor(r() * 6), true);
    add(b, a, 1 + Math.floor(r() * 4), true);
  }
  const incoming = new Map();
  for (const e of edges) {
    const row = incoming.get(e.targetBlogId) ?? { blogId: e.targetBlogId, mentions: 0, incomingBlogs: 0 };
    row.mentions += e.count;
    row.incomingBlogs++;
    incoming.set(e.targetBlogId, row);
  }
  const mutual = edges.filter((e) => e.mutual && e.sourceBlogId < e.targetBlogId).map((e) => ({ sourceBlogId: e.sourceBlogId, targetBlogId: e.targetBlogId, forwardCount: e.count, reverseCount: edges.find((x) => x.sourceBlogId === e.targetBlogId && x.targetBlogId === e.sourceBlogId)?.count ?? 1 }));
  return {
    days, generatedAt: ago(0.3 * HOUR), nodes, edges,
    mostMentioned: [...incoming.values()].sort((a, b) => b.incomingBlogs - a.incomingBlogs || b.mentions - a.mentions),
    mutual,
    coverage: { observedPosts: 4210, totalPosts: 4388, failedPosts: 22, unknownDatePosts: 9, unresolvedLinks: 731, truncatedPosts: 3, graphTruncated: false, aggregationTruncated: false, noBodyPosts: 156, sampledAt: ago(HOUR), method: 'distinct-published-article-to-blog/body-only', nonBodyLinks: { sidebar: 120, blogroll: 340, comment: 12 } },
  };
}

const MONTHS = ['202606', '202607', '202608', '202609', '202610', '202611'];
export const TRAFFIC = {
  source: 'similarweb-extension', scope: 'domain', limitations: '整個網域的估算，不是單一部落格的實際流量。',
  blogs: BLOGS.map((b, i) => {
    const r = rng(i + 900);
    const status = i % 8 === 5 ? 'no-data' : i % 13 === 7 ? 'pending' : i % 17 === 9 ? 'blocked' : 'ready';
    const base = 400 + r() * r() * 90000;
    return {
      slug: b.slug, canonicalPath: b.canonicalPath, name: b.name, domain: `${b.slug}.example`, status, fetchedAt: status === 'pending' ? null : ago((2 + (i % 20)) * DAY),
      traffic: status === 'ready' ? { monthly: MONTHS.map((month) => ({ month, visits: Math.round(base * (0.7 + r() * 0.7)) })), globalRank: Math.round(9e7 / base), countryRank: { code: 'TW', rank: Math.round(2e6 / base) + 1000 }, category: 'computers_electronics_and_technology', topCountries: [{ code: 'TW', share: 0.71 }, { code: 'HK', share: 0.12 }, { code: 'US', share: 0.06 }] } : null,
    };
  }),
};

const TECH = [['wordpress', 'WordPress', 'cms', '6.8'], ['hugo', 'Hugo', 'cms', '0.139'], ['ghost', 'Ghost', 'cms', '5.9'], ['astro', 'Astro', 'framework', '5.1'], ['nextjs', 'Next.js', 'framework', ''], ['jquery', 'jQuery', 'library', '3.7.1'], ['ga4', 'Google Analytics', 'analytics', ''], ['plausible', 'Plausible', 'analytics', ''], ['cloudflare', 'Cloudflare', 'cdn', ''], ['github-pages', 'GitHub Pages', 'hosting', '']];
export const techMethod = { id: 'passive-existing-response', partial: true, additionalRequests: false, description: '僅辨識既有公開回應中的部分線索。' };
export function techBlog(b) {
  const i = b.id;
  const status = i % 9 === 0 ? 'unknown' : i % 14 === 5 ? 'failed' : i % 19 === 7 ? 'blocked' : 'detected';
  const seen = status === 'detected' || status === 'unknown';
  const picks = status === 'detected' ? [TECH[i % 5], TECH[5 + (i % 3)], TECH[8 + (i % 2)]] : [];
  return {
    id: i, slug: b.slug, name: b.name, url: `https://weblog.tw${b.canonicalPath}`, sourceUrl: b.url, iconUrl: b.iconUrl, status,
    observedAt: seen ? ago(i * HOUR) : null, lastAttemptAt: ago(i * HOUR), errorCode: status === 'failed' ? 'timeout' : status === 'blocked' ? 'robots' : null, evidenceSourceUrl: seen ? b.url : null,
    coverage: seen ? { partial: true, method: 'passive-existing-response', sourceType: 'html', htmlTruncated: false } : null,
    detections: picks.map(([id, name, category, version]) => ({ id, name, category, version, confidence: 90, ruleId: id, ruleVersion: '1', observedAt: ago(i * HOUR), evidence: [{ kind: 'generator', value: `${name} ${version}`.trim() }] })),
  };
}
export function tech(params) {
  const all = BLOGS.map(techBlog);
  const count = (s) => all.filter((x) => x.status === s).length;
  const q = params.get('q') ?? '', technology = params.get('technology') ?? '', status = params.get('status') ?? '';
  const items = all.filter((x) => (!q || `${x.name} ${x.slug}`.toLowerCase().includes(q.toLowerCase())) && (!technology || x.detections.some((d) => d.id === technology)) && (!status || x.status === status));
  const limit = Math.min(100, Number(params.get('limit') ?? 50));
  return {
    generatedAt: ago(HOUR), method: techMethod,
    coverage: { totalBlogs: all.length, scannedBlogs: all.length, truncated: false, detected: count('detected'), unknown: count('unknown'), failed: count('failed'), blocked: count('blocked'), notObserved: 0 },
    technologies: TECH.map(([id, name, category, version]) => { const blogs = all.filter((x) => x.detections.some((d) => d.id === id)).length; return { id, name, category, blogs, versions: version ? [{ version, blogs }] : [] }; }).filter((t) => t.blogs).sort((a, b) => b.blogs - a.blogs),
    items: items.slice(0, limit), pagination: { limit, nextCursor: null, total: items.length }, filters: { q, technology, status },
  };
}

const QUEUE_REASONS = [null, 'homepage_timeout', 'rss_not_found', 'listing_not_chinese', 'feed_entries_outside_publication', null];
const QUEUE = Array.from({ length: 64 }, (_, i) => {
  const state = ['waiting', 'failed', 'listed', 'rejected', 'failed'][i % 5];
  const listed = state === 'listed' ? BLOGS[i % BLOGS.length] : null;
  return {
    url: listed?.url ?? `https://candidate-${String(i + 1).padStart(2, '0')}.example/`, name: listed?.name ?? (i % 3 ? `候選部落格 ${i + 1}` : null),
    source: ['reader-suggestion', 'blogblog-club', 'indieweb-wiki', 'article-link', 'blogroll'][i % 5 === 2 ? 0 : (i * 2) % 5], state,
    addedAt: ago((i * 7 + 2) * HOUR), checkedAt: state === 'waiting' ? null : ago((i * 7 + 1) * HOUR), reason: state === 'failed' ? (QUEUE_REASONS[1 + (i % 4)] ?? null) : null, slug: listed?.slug ?? null,
    ...(listed ? { contentStatus: 'ready', contentPosts: listed.postCount } : {}),
  };
});
export function queue(params) {
  const q = params.get('q') ?? '', state = params.get('state') ?? '', source = params.get('source') ?? '';
  const page = Number(params.get('page') ?? 1);
  const rows = QUEUE.filter((x) => (!q || x.url.includes(q)) && (!state || x.state === state) && (!source || x.source === source));
  const count = (key, value) => QUEUE.filter((x) => x[key] === value).length;
  return {
    filters: { q, state, source, page, sort: params.get('sort') ?? 'added', dir: params.get('dir') ?? 'desc' },
    pagination: { page, pages: Math.max(1, Math.ceil(rows.length / 25)), total: rows.length },
    states: Object.fromEntries(['waiting', 'failed', 'listed', 'rejected'].map((s) => [s, count('state', s)])),
    sources: Object.fromEntries([...new Set(QUEUE.map((x) => x.source))].map((s) => [s, count('source', s)])),
    items: rows.slice((page - 1) * 25, page * 25),
  };
}

export function catalog(params) {
  const q = (params.get('q') ?? '').toLowerCase(), category = params.get('category') ?? '', status = params.get('status') ?? '', kind = params.get('kind') ?? '', genre = params.get('genre') ?? '';
  const sort = params.get('sort') ?? 'latest';
  const dir = params.get('dir') ?? (['name', 'category', 'status'].includes(sort) ? 'asc' : 'desc');
  const rows = BLOGS.filter((b) => (!q || `${b.name} ${b.url} ${b.category}`.toLowerCase().includes(q)) && (!category || b.category === category) && (!status || b.statusLabel === status) && (!kind || b.siteKind === kind) && (!genre || genresOf(b).some((g) => g.value === genre)));
  const key = { name: (b) => b.name, category: (b) => b.category, posts: (b) => b.postCount, authors: (b) => b.authorCount, crawl: (b) => Date.parse(b.lastCrawlSuccessAt), status: (b) => b.statusLabel }[sort] ?? ((b) => Date.parse(b.lastPublishedAt));
  rows.sort((a, b) => { const x = key(a), y = key(b); return (typeof x === 'string' ? x.localeCompare(y, 'zh-TW') : x - y) * (dir === 'asc' ? 1 : -1); });
  const tally = (get) => [...BLOGS.reduce((m, b) => m.set(get(b), (m.get(get(b)) ?? 0) + 1), new Map())].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count);
  const limit = Math.min(200, Number(params.get('limit') ?? 50)), page = Number(params.get('page') ?? 1);
  return {
    blogs: rows.slice((page - 1) * limit, page * limit).map((b) => ({ ...b, genres: genresOf(b), tags: [tagOf(TAGS[b.id % TAGS.length]), tagOf(TAGS[(b.id * 5) % TAGS.length])] })),
    totals: { blogs: BLOGS.length, posts: BLOGS.reduce((n, b) => n + b.postCount, 0), withUrls: BLOGS.length, authors: BLOGS.reduce((n, b) => n + b.authorCount, 0) },
    updatedAt: ago(0.4 * HOUR), categories: tally((b) => b.category), genreStatus: 'ready', genres: [...BLOGS.flatMap(genresOf).reduce((m, g) => m.set(g.value, { ...g, count: (m.get(g.value)?.count ?? 0) + 1 }), new Map()).values()].sort((a, b) => b.count - a.count), statuses: tally((b) => b.statusLabel), kinds: tally((b) => b.siteKind),
    pagination: { page, pages: Math.max(1, Math.ceil(rows.length / limit)), pageSize: limit, total: rows.length },
    filters: { q: params.get('q') ?? '', category, genre, status, kind, sort, dir, page, limit },
  };
}
export const tagRows = TAGS.map((label, i) => ({ slug: label, label, postCount: Math.round(420 * Math.exp(-i / 7)) + 6, blogCount: Math.max(2, Math.round(26 * Math.exp(-i / 9))) }));

/* Private pages: an invented reader and administrator. ------------------------------------------- */
export const READER = { id: 4242, email: 'reader@example.com', name: '林小美', picture: null, role: 'reader' };
export const ADMIN = { id: 1, email: 'admin@example.com', name: '站務示範', picture: null, role: 'admin' };
export const FOLLOWS = [BLOGS[0], BLOGS[2], BLOGS[15]].map(({ slug, name, url, category, iconUrl, canonicalPath }) => ({ slug, name, url, category, iconUrl, canonicalPath }));
export const MY_SITES = {
  claims: [
    { id: 31, home: 'https://my-notebook.example/', status: 'verified', method: 'about', relationship: 'both', verifiedAt: ago(9 * DAY), candidateStatus: 'approved', slug: BLOGS[4].slug, lastCrawlSuccessAt: ago(2 * HOUR), requestedAt: ago(9 * DAY), processedAt: ago(9 * DAY - HOUR) },
    { id: 32, home: 'https://second-draft.example/', status: 'pending', method: 'meta', relationship: 'author', token: 'fixture-0000-demo-token', expiresAt: '2027-12-24T10:20:00+08:00', reviewReason: 'rss_not_found' },
  ],
  recommendations: [{ id: 41, home: 'https://neighbour-journal.example/', status: 'active', reason: '長期閱讀，文章都是作者自己寫的。', candidateStatus: 'candidate', reviewStatus: 'pending', requestedAt: ago(DAY) }],
  requests: [{ id: 51, home: 'https://neighbour-journal.example/', status: 'pending', requestedAt: ago(DAY) }],
  challenges: [],
};
const CANDIDATES = Array.from({ length: 25 }, (_, i) => ({
  id: 900 + i, name: i % 4 === 2 ? null : `候選部落格 ${i + 1}`, url: `https://candidate-${String(i + 1).padStart(2, '0')}.example/`, sourceType: ['article-link', 'blogroll', 'reader-suggestion', 'blogblog-club', 'indieweb-wiki'][i % 5],
  sourceUrl: `${BLOGS[i].url}links`, status: 'candidate', discoveredAt: ago((i * 9 + 3) * HOUR), robots: BLOGS[i].robots,
  sourceEvidence: { discoveryPathUrls: [BLOGS[i].url, `${BLOGS[i].url}links`, `https://candidate-${String(i + 1).padStart(2, '0')}.example/`], anchorText: `候選部落格 ${i + 1}`, blogrollRelationship: { status: 'observed-link' }, rssDetection: 'pending', observedAt: ago((i * 9 + 3) * HOUR) },
}));
export const adminCandidates = (params) => {
  const status = params.get('status') ?? 'candidate', q = params.get('q') ?? '';
  const rows = CANDIDATES.map((c) => ({ ...c, status })).filter((c) => !q || `${c.name} ${c.url}`.includes(q));
  return { candidates: status === 'candidate' ? rows : rows.slice(0, 8), nextCursor: status === 'candidate' && !q ? 925 : null };
};
export const ADMIN_BLOGS = {
  partial: false,
  blogs: BLOGS.map((b, i) => ({
    id: b.id, slug: b.slug, name: b.name, url: b.url, category: b.category, status: 'verified', statusLabel: b.statusLabel, crawl: i % 12 === 5 ? 'failing' : i % 9 === 4 ? 'quiet' : i % 23 === 11 ? 'never' : 'ok',
    lastCrawlSuccessAt: b.lastCrawlSuccessAt, lastPublishedAt: b.lastPublishedAt, feeds: 1, feedFailures: i % 12 === 5 ? 4 : 0, scraper: i % 10 === 3, posts: b.postCount, posts7d: Math.max(0, 9 - Math.floor(i / 3)),
    genres: genresOf(b).map(({ value, label }, n) => ({ genre: value, label, source: n ? 'community' : 'ai', visible: true })), manualTags: i % 6 === 0 ? ['精選'] : [], robots: b.robots, edits: i % 6 === 0 ? 2 : 0, lastEdit: i % 6 === 0 ? { at: ago((i + 1) * DAY), by: ADMIN.name, action: 'tags.manual' } : null,
  })),
};
export const ADMIN_ACCOUNTS = {
  metrics: [{ key: 'follows', label: '追蹤', group: 'use' }, { key: 'apiKeys', label: 'API 金鑰', group: 'use' }, { key: 'suggestions', label: '推薦網站', group: 'contribute' }, { key: 'tags', label: '標籤修改', group: 'admin' }, { key: 'reviews', label: '候選審核', group: 'admin' }],
  accounts: ['站務示範', '林小美', '示範讀者甲', '示範讀者乙', null, '示範讀者丙'].map((name, i) => ({ id: i + 1, email: `account-${i + 1}@example.com`, name, picture: null, admin: i === 0, createdAt: ago((60 - i * 7) * DAY), lastLoginAt: ago((i * 3 + 0.2) * DAY), lastActiveAt: i === 4 ? null : ago((i * 2 + 0.1) * DAY), counts: { follows: [12, 3, 25, 0, 0, 7][i], apiKeys: [1, 1, 0, 0, 0, 2][i], suggestions: [0, 2, 0, 1, 0, 0][i], tags: i ? 0 : 14, reviews: i ? 0 : 38 } })),
};
export const ADMIN_AUDITS = {
  items: ['candidate.approve', 'tags.manual', 'ai.override', 'candidate.reject', 'blog.rename', 'role.bootstrap', 'candidate.verify', 'tags.manual'].map((action, i) => {
    const blog = BLOGS[i * 3];
    const onBlog = /tags|ai|blog/.test(action);
    return { id: 300 - i, actorUserId: i === 5 ? null : 1, actorName: i === 5 ? null : ADMIN.name, actorEmail: i === 5 ? null : ADMIN.email, action, entityType: onBlog ? 'blog' : action.startsWith('role') ? 'user' : 'candidate', entityId: String(onBlog ? blog.id : 900 + i), entityName: onBlog ? blog.name : null, entitySlug: onBlog ? blog.slug : null, beforeJson: { status: 'candidate' }, afterJson: { status: 'approved' }, note: ['首頁與 RSS 身分一致', '補上作者自述的主題', '修正簡介用詞', '不是部落格首頁', '依站主來信更名', null, '重新檢查 RSS', '移除重複標籤'][i], createdAt: ago((i * 13 + 2) * HOUR) };
  }),
  nextCursor: null,
};
