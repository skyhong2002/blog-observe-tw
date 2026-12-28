'use client';

// One view for the prerendered latest-articles list and the browser's ?q=&page=&blog= search; see app/articles/page.tsx.

import { useSearchParams } from 'next/navigation';
import ArticleListItem from '@/components/ArticleListItem';
import BlogSuggestion from '@/components/BlogSuggestion';
import FilterChips from '@/components/FilterChips';
import FooterMethod, { methodHeading } from '@/components/FooterMethod';
import MethodLink from '@/components/MethodLink';
import Link from '@/components/NoPrefetchLink';
import RelativeTime from '@/components/RelativeTime';
import SearchBox from '@/components/SearchBox';
import StateNotice from '@/components/StateNotice';
import type { Post } from '@/lib/api';
import {
  type ArticleFilters,
  articleFiltersHref,
  articleFiltersOf,
  BLOG_CAPS,
  filterLatestPosts,
  NO_ARTICLE_FILTERS,
} from '@/lib/article-filters';
import { blogHref } from '@/lib/page-links';
import {
  bytesText,
  countText,
  HISTORICAL_COVERAGE_TYPE,
  type HistoricalBodyCoverage,
  MISSING,
  normalizeSearch,
  QUERY_MAX,
  type SearchParams,
  type SearchResult,
  searchHref,
  searchParamsOf,
  searchPath,
} from '@/lib/search';
import { type PublicLoad, usePublicJson } from '@/lib/use-public-json';
import { BLOG_GENRES, type BlogGenre } from '../../../../app/src/blog-genre-vocabulary.ts';

function Pager({ asked, result }: { asked: SearchParams; result: SearchResult }) {
  if (result.page <= 1 && !result.hasMore) return null;
  return (
    <nav aria-label="搜尋結果分頁" className="flex items-center justify-between text-sm">
      {result.page > 1 ? (
        <Link className="py-2 text-brand-700 dark:text-brand-400" href={searchHref({ ...asked, page: result.page - 1 })}>
          ← 上一頁
        </Link>
      ) : (
        <span />
      )}
      <span className="py-2 text-zinc-500 dark:text-zinc-400">第 {result.page} 頁</span>
      {result.hasMore ? (
        <Link className="py-2 text-brand-700 dark:text-brand-400" href={searchHref({ ...asked, page: result.page + 1 })}>
          下一頁 →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

const WHOLE_BODY_INDEX = 'nfkc-bigram-whole-body-v1';
const METADATA_FIELD_TEXT: Record<string, string> = {
  title: '標題',
  summary: '摘要',
  'blog-name': '部落格名稱',
  'public-tags': '公開標籤',
};

/** The historical-body part of the scope, in the gateway's own terms; no state is read as "none found" or "everything". */
function historicalBodyText(body: HistoricalBodyCoverage | null, wholeBody: boolean) {
  if (!body) return '歷史正文搜尋：此搜尋服務未提供正文索引的範圍，無法說明是否查過較早文章的正文。';
  switch (body.status) {
    case 'not-enabled':
      return '歷史正文搜尋目前未開啟：較早文章的正文沒有被搜尋。';
    case 'short-query':
      // The older prefix index needed 3 characters; the whole-body bigram index needs 2.
      return wholeBody
        ? '關鍵字少於 2 個字，這次沒有使用正文索引；這不代表文章正文沒有提到它。'
        : '關鍵字少於 3 個字，這次沒有使用歷史正文索引；這不代表較早文章的正文沒有提到它。';
    case 'indexed':
      return `正文：也搜尋已建索引文章（含歷史文章）的整篇已取得正文，每篇上限 ${bytesText(body.rawBodyByteLimit)}${body.candidateTruncated === true ? '；本次候選已達上限，可能還有未列出的文章' : ''}。尚未取得正文或尚未建索引的文章不在範圍內，並非原站全文的完整搜尋。`;
    case 'unavailable':
      return '歷史正文索引這次無法使用；這不代表較早文章的正文沒有提到它。';
    case 'partial':
      return `歷史正文搜尋只比對已建索引文章的正文前 ${countText(body.prefixCodepoints)} 個字（原始正文上限 ${bytesText(body.rawBodyByteLimit)}），最多取 ${countText(body.candidateLimit)} 篇候選${body.candidateTruncated === true ? '，本次候選已達上限，可能還有未列出的文章' : ''}；未建索引的文章與正文後段不在範圍內，並非全站全文搜尋。`;
    default:
      return `歷史正文搜尋：範圍${MISSING}。`;
  }
}

/** Metadata line: the older contract searched the latest N posts; the historical one all indexed public posts. */
function metadataText({ limit, scannedPosts, truncated, metadataScope, metadataFields }: SearchResult['coverage']) {
  if (metadataScope === 'all-indexed-public-posts') {
    const fields = (metadataFields?.length ? metadataFields : ['title', 'summary', 'blog-name'])
      .map((f) => METADATA_FIELD_TEXT[f] ?? f)
      .join('、');
    return `${fields}：搜尋所有已建索引的公開文章（含歷史文章）。${
      truncated === true ? `符合的文章超過 ${limit === null ? MISSING : limit.toLocaleString('zh-TW')} 篇候選上限，只列出其中一部分。` : ''
    }`;
  }
  return `標題、摘要、部落格名稱與公開標籤：${
    limit === null ? `查找範圍${MISSING}` : `只查最近收錄的最多 ${limit.toLocaleString('zh-TW')} 篇`
  }（本次查找 ${countText(scannedPosts)} 篇）${truncated === true ? '，更早收錄的文章不在這部分的範圍內' : ''}。`;
}

function Coverage({ result }: { result: SearchResult }) {
  const { limit, metadataScope, historicalBody: body } = result.coverage;
  const wholeBody =
    body?.status === 'indexed' || body?.indexVersion === WHOLE_BODY_INDEX || result.coverage.type === HISTORICAL_COVERAGE_TYPE;
  return (
    <div className="space-y-2.5" data-search-coverage="">
      <h3 id="search-coverage" tabIndex={-1} className={`${methodHeading} scroll-mt-24`}>
        這次搜尋的範圍
      </h3>
      <p>{metadataText(result.coverage)}</p>
      <p>{historicalBodyText(body, wholeBody)}</p>
      <p>
        結果只顯示短片段，全文請至原站閱讀。
        {result.generatedAt && (
          <>
            {' '}
            <RelativeTime value={result.generatedAt} /> 更新。
          </>
        )}
      </p>
      {body?.status === 'partial' ? (
        <details className="group">
          <summary className="cursor-pointer text-brand-700 hover:underline dark:text-brand-400">正文索引的比對細節</summary>
          <ul className="mt-1 space-y-0.5">
            <li>
              索引版本 {body.indexVersion ?? MISSING} · 正規化 {body.normalization ?? MISSING} · 範圍 {body.scope ?? MISSING}
            </li>
            <li>
              本次候選 {countText(body.candidates)} 篇；過期或不符資格 {countText(body.staleOrIneligible)}、超過大小上限{' '}
              {countText(body.overcap)}、編碼無效 {countText(body.invalidUtf8)}、正文超過索引前段{' '}
              {countText(body.prefixTruncatedCandidates)} 篇。
            </li>
            <li>未建索引的文章數：{body.unindexed === 'unknown' ? '未知' : countText(body.unindexed)}。</li>
          </ul>
        </details>
      ) : null}
      {body?.status === 'indexed' ? (
        <details className="group">
          <summary className="cursor-pointer text-brand-700 hover:underline dark:text-brand-400">搜尋範圍與比對細節</summary>
          <ul className="mt-1 space-y-0.5">
            <li>
              索引版本 {body.indexVersion ?? MISSING} · 正規化 {body.normalization ?? MISSING} · 範圍 {body.scope ?? MISSING}
            </li>
            <li>
              比對每篇已取得的整篇正文（不只前段），原始正文上限 {bytesText(body.rawBodyByteLimit)}；超過上限 {countText(body.overcap)}{' '}
              篇、編碼無效 {countText(body.invalidUtf8)} 篇、過期或不符資格 {countText(body.staleOrIneligible)} 篇不列入。
            </li>
            <li>
              正文候選上限 {countText(body.candidateLimit)} 篇，本次候選 {countText(body.candidates)} 篇
              {body.candidateTruncated === true ? '（已達上限）' : ''}
              {metadataScope === 'all-indexed-public-posts' ? `；結果候選上限 ${countText(limit)} 篇` : ''}。
            </li>
            <li>
              正文索引可能仍在分批建立；未建索引的文章數：{body.unindexed === 'unknown' ? '未知' : countText(body.unindexed)}
              。本站只比對已取得的正文，不保證已取得原站全文。
            </li>
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function SearchResults({ asked, search }: { asked: SearchParams; search: PublicLoad<SearchResult> }) {
  if (search.status === 'pending')
    return (
      <p role="status" aria-busy="true" className="py-8 text-sm text-zinc-500 dark:text-zinc-400">
        正在搜尋「{asked.q}」…
      </p>
    );
  if (search.status !== 'ready')
    return (
      <StateNotice
        tone="error"
        role="status"
        title="搜尋暫時無法使用"
        actions={[
          { href: searchHref(asked), label: '重新搜尋', primary: true, external: true },
          { href: '/articles/', label: '看最新文章' },
        ]}
      >
        這次搜尋沒有完成，通常是伺服器忙碌。稍等一下再試一次。
      </StateNotice>
    );
  const result = search.data;
  return (
    <>
      {result.items.length ? (
        <>
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800" aria-label={`「${asked.q}」的搜尋結果`}>
            {result.items.map((item) => (
              <ArticleListItem
                key={item.articleId ?? item.id ?? item.url ?? item.title}
                post={item}
                snippet={item.snippet}
                matchSource={item.matchSource}
                evidence={item}
              />
            ))}
          </ul>
          <Pager asked={asked} result={result} />
        </>
      ) : (
        <StateNotice
          role="status"
          title={result.page > 1 ? `「${asked.q}」沒有更多結果了` : `找不到「${asked.q}」`}
          actions={
            result.page > 1
              ? [{ href: searchHref({ ...asked, page: 1 }), label: '← 回到第 1 頁', primary: true }]
              : [
                  { href: '/articles/', label: '看最新文章', primary: true },
                  { href: '/tags/', label: '依標籤瀏覽' },
                ]
          }
          extra={result.page === 1 ? <BlogSuggestion query={asked.q} /> : undefined}
        >
          {result.page > 1 ? '前面幾頁已經是全部結果。' : '試試較短或不同的關鍵字；搜尋涵蓋文章標題、摘要與已收錄的正文。'}
        </StateNotice>
      )}
    </>
  );
}

function LatestFilters({ filters, genresReady }: { filters: ArticleFilters; genresReady: boolean }) {
  const toggle = (genre: BlogGenre) =>
    articleFiltersHref({
      ...filters,
      exclude: filters.exclude.includes(genre) ? filters.exclude.filter((g) => g !== genre) : [...filters.exclude, genre],
    });
  return (
    <section className="space-y-2" aria-label="最新文章篩選">
      <FilterChips
        label="每站最多"
        showLabel
        scroll
        items={BLOG_CAPS.map((cap) => ({
          href: articleFiltersHref({ ...filters, maxPerBlog: cap }),
          label: cap ? `${cap} 篇` : '不限',
          current: filters.maxPerBlog === cap,
        }))}
      />
      {genresReady && (
        <FilterChips
          label="隱藏標籤"
          showLabel
          scroll
          items={[
            { href: articleFiltersHref({ ...filters, exclude: [] }), label: '不隱藏', current: !filters.exclude.length },
            ...Object.entries(BLOG_GENRES).map(([genre, label]) => {
              const hidden = filters.exclude.includes(genre as BlogGenre);
              return {
                href: toggle(genre as BlogGenre),
                label: hidden ? `✕ ${label}` : label,
                current: hidden,
                title: hidden ? `再按一次顯示「${label}」` : `隱藏有「${label}」標籤的部落格的文章`,
              };
            }),
          ]}
        />
      )}
    </section>
  );
}

/** `search` is null when the URL has no query: the latest posts are listed instead. */
export default function ArticlesView({
  asked,
  latest,
  search,
  filters = NO_ARTICLE_FILTERS,
  genreStatus,
}: {
  filters?: ArticleFilters;
  genreStatus?: 'ready' | 'unavailable';
  asked: SearchParams;
  latest: Post[];
  search: PublicLoad<SearchResult> | null;
}) {
  const searching = search !== null;
  const genresReady = genreStatus === 'ready';
  const effective = genresReady ? filters : { ...filters, exclude: [] };
  const filtered = filterLatestPosts(latest, effective);
  return (
    <div className="space-y-5 pb-8">
      <header className={searching ? 'flex flex-wrap items-baseline gap-x-3 [overflow-wrap:anywhere]' : undefined}>
        <h1 className="text-2xl font-semibold tracking-tight">{searching ? `搜尋「${asked.q}」` : '最新文章'}</h1>
        {searching ? (
          <span className="text-sm text-zinc-600 dark:text-zinc-400">
            {search.status === 'ready' ? <MethodLink targetId="search-coverage" label="搜尋範圍" /> : <MethodLink label="資料來源" />}
          </span>
        ) : (
          <p className="mt-1 text-[0.9375rem] leading-7 text-zinc-700 dark:text-zinc-300">
            各部落格剛發表的文章，點標題回到作者的網站閱讀。 <MethodLink />
          </p>
        )}
      </header>
      <SearchBox
        action="/articles/"
        id="article-query"
        label="搜尋文章"
        placeholder="搜尋文章標題、摘要與內文"
        defaultValue={asked.q}
        maxLength={QUERY_MAX}
      >
        {asked.blog && <input type="hidden" name="blog" value={asked.blog} />}
      </SearchBox>
      {asked.blog && (
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          只搜尋{' '}
          <Link href={blogHref(asked.blog)} className="text-brand-700 hover:underline dark:text-brand-400">
            這個部落格
          </Link>{' '}
          的文章 ·{' '}
          <Link href={searchHref({ ...asked, blog: null, page: 1 })} className="text-brand-700 hover:underline dark:text-brand-400">
            改搜全部部落格
          </Link>
        </p>
      )}
      {search ? (
        <SearchResults asked={asked} search={search} />
      ) : (
        <>
          <LatestFilters filters={filters} genresReady={genresReady} />
          {!genresReady && (
            <p role="status" className="text-sm">
              標籤篩選暫時無法使用，本次未套用。
            </p>
          )}
          <p role="status" className="text-xs leading-5 text-zinc-500 dark:text-zinc-400">
            最近收錄 {latest.length} 篇，顯示 {filtered.items.length} 篇
            {filtered.hiddenGenre + filtered.hiddenCap > 0 && `（標籤隱藏 ${filtered.hiddenGenre}、每站上限隱藏 ${filtered.hiddenCap}）`}
            {filters.maxPerBlog || effective.exclude.length ? (
              <>
                {' · '}
                <Link href="/articles/" scroll={false} className="text-brand-700 hover:underline dark:text-brand-400">
                  清除篩選
                </Link>
              </>
            ) : null}
          </p>
          {filtered.items.length ? (
            <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {filtered.items.map((post) => (
                <ArticleListItem key={post.id ?? post.url} post={post} />
              ))}
            </ul>
          ) : latest.length ? (
            <StateNotice title="這批文章都被篩選隱藏了" actions={[{ href: '/articles/', label: '清除篩選', primary: true }]}>
              放寬「每站最多」或少隱藏幾個標籤，就能看到更多文章。
            </StateNotice>
          ) : (
            <StateNotice tone="notice" title="還沒有收錄文章" actions={[{ href: '/blogs/', label: '看部落格目錄', primary: true }]}>
              部落格發表新文章後會出現在這裡，通常每幾小時更新一次。
            </StateNotice>
          )}
        </>
      )}
      <FooterMethod
        page
        notes={
          <>
            <h3 className={methodHeading}>最新文章</h3>
            <p>從各站公開訂閱來源收錄，按發文時間排列，只顯示標題、摘要與短片段；完整文章請至作者原站閱讀。</p>
            <p>
              「每站最多」與「隱藏標籤」只篩選{searching ? '最新文章' : `最近收錄的 ${latest.length} 篇`}
              ，不會補入更早的文章；搜尋結果不套用這兩項篩選。
            </p>
            <p>
              這裡的標籤是部落格的標籤（與網站雷達（site.observe.tw）共用），依編輯清單、AI
              初判、讀者投票與管理員覆核整理，可能有誤。一個部落格可以有多個標籤，只要符合任一隱藏標籤，整站文章就會隱藏；這不是單篇文章作者寫的標籤。目前沒有顯示標籤的部落格一律保留
              {genresReady ? `（這批中有 ${filtered.unclassified} 篇）` : ''}。
            </p>
            {search?.status === 'ready' && <Coverage result={search.data} />}
            {search && <p>搜尋只查上述範圍，找不到不代表其他文章沒有提到它；可以換個關鍵字，或到部落格頁面瀏覽。</p>}
            {search && <p>搜尋結果下方的片段經 NFKC 與小寫正規化，大小寫可能與原文不同。</p>}
          </>
        }
      />
    </div>
  );
}

const askedOf = (params: { get(key: string): string | null }) =>
  searchParamsOf({ q: params.get('q') ?? undefined, page: params.get('page') ?? undefined, blog: params.get('blog') ?? undefined });

/** Stable parser: the page and query it normalises against come from the path it answers. */
const parseSearch = (raw: unknown, path: string) => normalizeSearch(raw, askedOf(new URL(path, 'http://local').searchParams));

/** Reads ?q=&page=&blog= (inside the page's Suspense boundary) and searches through /api/search. */
export function ArticlesFromUrl({ latest, genreStatus }: { latest: Post[]; genreStatus?: 'ready' | 'unavailable' }) {
  const params = useSearchParams();
  const asked = askedOf(params);
  const filters = articleFiltersOf(params);
  const search = usePublicJson(asked.q ? searchPath(asked) : null, parseSearch);
  return <ArticlesView asked={asked} latest={latest} search={search} filters={filters} genreStatus={genreStatus} />;
}
