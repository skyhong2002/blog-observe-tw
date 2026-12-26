'use client';

// Tiles, filter chips and tables follow BlogCatalog (tag.observe.tw /media/ at afe0a65). One view for
// both the server-rendered first page (no query) and the browser's own query; see app/tech/page.tsx.
// How the numbers are made sits in this page's 資料來源與計算方式 (TechMethodNotes), closed until
// asked for, like the topic pages; the layout's footer leaves its copy out on /tech/ (FooterMethod).

import { useSearchParams } from 'next/navigation';
import { Fragment } from 'react';
import BlogIcon from '@/components/BlogIcon';
import FilterChips from '@/components/FilterChips';
import FooterMethod from '@/components/FooterMethod';
import MethodLink from '@/components/MethodLink';
import Link from '@/components/NoPrefetchLink';
import ReloadButton from '@/components/public/ReloadButton';
import SearchBox from '@/components/SearchBox';
import StateNotice from '@/components/StateNotice';
import TableScroller from '@/components/TableScroller';
import { taipei } from '@/lib/api';
import { blogLink } from '@/lib/page-links';
import { table } from '@/lib/table-styles';
import {
  canonicalBlogPath,
  categoryText,
  chipCount,
  errorLabel,
  explicitVersions,
  hostOf,
  isHistorical,
  isInfra,
  isTechBaseline,
  isTechStatus,
  LOW_DATA_BLOGS,
  observedBlogs,
  STATUS_CHIPS,
  share,
  shownVersion,
  sourceTypeText,
  statusText,
  statusTone,
  type TechBlog,
  type TechDetection,
  type TechStats,
  type TechTechnology,
  techApiPath,
  techHref,
  techQueryOf,
} from '@/lib/tech';
import { asIs, usePublicJson } from '@/lib/use-public-json';

type Status = 'ready' | 'pending' | 'error';
type Filters = { q: string; technology: string; status: string; cursor?: string };

const card = 'rounded-xl border border-zinc-300 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900';
const muted = 'text-zinc-600 dark:text-zinc-400';
const link = 'text-brand-700 hover:underline dark:text-brand-400';
// SiteFooter's methodHeading; not imported, since that module reads the catalog on the server.
const methodHeading = 'font-medium text-zinc-900 dark:text-zinc-100';
const n = (value: number) => value.toLocaleString('zh-TW');
const VERSIONS_SHOWN = 3;

/** Every recognised technology in one table, like /ranking/: site software first, then low-confidence hosting / CDN. */
function RankTable({ technologies, scanned, filters }: { technologies: TechTechnology[]; scanned: number; filters: Filters }) {
  const order = (list: TechTechnology[]) => [...list].sort((a, b) => b.blogs - a.blogs || a.name.localeCompare(b.name));
  const rows = [...order(technologies.filter((t) => !isInfra(t.category))), ...order(technologies.filter((t) => isInfra(t.category)))];
  return (
    <TableScroller card label="技術排行表格，可左右捲動">
      <table className="w-full whitespace-nowrap text-sm">
        <thead className="bg-zinc-50 text-left text-xs text-zinc-600 dark:bg-zinc-950 dark:text-zinc-400">
          <tr>
            <th scope="col" className={table.leadHead}>
              技術
            </th>
            <th scope="col" className={table.cell}>
              類別
            </th>
            <th scope="col" className={table.num}>
              部落格
            </th>
            <th scope="col" className={table.num} title={`佔本次讀取的 ${n(scanned)} 個部落格`}>
              佔比
            </th>
            <th scope="col" className={table.cell}>
              明確版本
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {rows.map((tech, i) => {
            const current = tech.id === filters.technology;
            const infra = isInfra(tech.category);
            // Low-confidence hosting / CDN rows follow the site software under their own heading row, so a large
            // count there (Cloudflare) does not read as out of order.
            const firstInfra = infra && (i === 0 || !isInfra(rows[i - 1].category));
            // Most-used versions first, so the three shown are the ones that matter; the title keeps the gateway's order.
            const all = explicitVersions(tech).map((v) => `${v.version}（${v.blogs}）`);
            const byUse = [...explicitVersions(tech)].sort((a, b) => b.blogs - a.blogs).map((v) => `${v.version}（${v.blogs}）`);
            const versions = all.join('、');
            const shown = all.length > VERSIONS_SHOWN ? `${byUse.slice(0, VERSIONS_SHOWN).join('、')} 等 ${all.length} 個版本` : versions;
            return (
              <Fragment key={tech.id}>
                {firstInfra ? (
                  <tr>
                    <th
                      scope="rowgroup"
                      colSpan={5}
                      className="bg-zinc-50 px-2 py-1.5 text-left text-xs font-medium text-zinc-600 sm:px-3 dark:bg-zinc-950 dark:text-zinc-400"
                    >
                      主機與 CDN（低信心）
                    </th>
                  </tr>
                ) : null}
                <tr className={table.row}>
                  <td className={table.lead}>
                    <div className={table.leadBox}>
                      <Link
                        href={techHref({ q: filters.q, status: filters.status, technology: current ? undefined : tech.id })}
                        scroll={false}
                        aria-current={current ? 'true' : undefined}
                        title={current ? `取消篩選 ${tech.name}` : `看保留證據中有 ${tech.name} 的部落格`}
                        className={`${table.leadText} sm:max-w-60 ${current ? 'font-semibold text-brand-800 dark:text-brand-300' : infra ? 'text-zinc-600 hover:underline dark:text-zinc-400' : link}`}
                      >
                        {tech.name}
                      </Link>
                    </div>
                  </td>
                  <td className={`${table.cell} text-xs ${muted}`}>
                    {categoryText[tech.category]}
                    {infra ? '（低信心）' : ''}
                  </td>
                  <td className={table.num}>{n(tech.blogs)}</td>
                  <td className={`${table.num} ${muted}`}>{share(tech.blogs, scanned)}</td>
                  <td className={`${table.cell} text-xs tabular-nums ${muted}`}>
                    <span className="block max-w-80 truncate" title={versions || undefined}>
                      {shown || '—'}
                    </span>
                  </td>
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </TableScroller>
  );
}

const detectionText = (d: TechDetection) => {
  const version = shownVersion(d);
  return `${d.name}${version ? ` ${version}` : ''}${isInfra(d.category) ? '（低信心）' : ''}`;
};

/** One line: site software, then low-confidence hosting / CDN; the full list is the title. */
function TechNames({ blog, filters }: { blog: TechBlog; filters: Filters }) {
  if (!blog.detections.length) return <span className={muted}>—</span>;
  const software = blog.detections.filter((d) => !isInfra(d.category));
  const infra = blog.detections.filter((d) => isInfra(d.category));
  const historical = isHistorical(blog);
  const title = `${historical ? '上次成功：' : ''}${[...software, ...infra].map(detectionText).join('、')}`;
  const names = (list: TechDetection[], className: string) =>
    list.map((d, position) => {
      const version = shownVersion(d);
      return (
        <span key={d.id}>
          {position > 0 && '、'}
          <Link href={techHref({ q: filters.q, technology: d.id })} scroll={false} className={className}>
            {d.name}
          </Link>
          {version && <span className={`ml-0.5 text-xs tabular-nums ${muted}`}>{version}</span>}
        </span>
      );
    });
  return (
    <span className="block max-w-80 truncate" title={title}>
      {historical && <span className="mr-1 text-[11px] text-amber-700 dark:text-amber-400">上次成功：</span>}
      {names(software, link)}
      {infra.length > 0 && (
        <>
          {software.length > 0 && <span className={`mx-1 ${muted}`}>·</span>}
          <span className={`mr-1 text-[11px] ${muted}`}>主機／CDN（低信心）</span>
          {names(infra, 'text-zinc-600 hover:underline dark:text-zinc-400')}
        </>
      )}
    </span>
  );
}

/** This page's notes inside 本頁的資料來源與計算方式: the method and this read's own counts. */
export function TechMethodNotes({ data }: { data: TechStats }) {
  const { coverage, method } = data;
  return (
    <>
      <h3 className={methodHeading}>技術觀測方式</h3>
      <p>
        由{' '}
        <a href="https://site.observe.tw/tech/" className="underline">
          網站雷達（site.observe.tw）
        </a>{' '}
        每月抓取一次首頁，以 Wappalyzer 規則比對。依據只提供固定的規則類別說明。
      </p>
      <p>技術觀測是部分證據：只能說「看到某個線索」。沒看到不代表沒有使用，列出的也不是完整的技術清單。</p>
      <p>版本只取自明確的版本宣告（例如 generator 標記）且附有證據；沒有證據時顯示「未知」，不從檔名、網址參數或標頭推測。</p>
      <p>主機與 CDN 只來自回應標頭等基礎設施線索，信心低，只代表網站可能經由哪裡提供，不會當成 CMS 或框架。</p>
      <p>
        「未辨識」是沒有看到任何已知線索，包含兩種情況：已觀測但回應裡沒有已知線索，以及還沒有可供辨識的公開回應（尚未有觀測紀錄）；各部落格的狀態說明會寫是哪一種。「觀測失敗」「來源阻擋」是最近一次沒能觀測，不算未辨識。失敗或被阻擋時保留的結果是上次成功的歷史觀測，不代表目前仍確認。
      </p>
      <p>
        技術排行與技術篩選都依各部落格目前保留的觀測證據計算，包含最近一次觀測失敗或被阻擋、但仍保留的上次成功結果；這些部落格的「狀態」顯示最近一次嘗試的結果，所以排行的站數不一定等於「有辨識」的數量。
      </p>
      <p>「成功觀測」是最後一次取得可用回應的時間；「最後嘗試」是最近一次嘗試的時間，可能失敗。只檢查首頁，不代表已掃描全站。</p>
      <p>技術排行依保留觀測證據中辨識到的部落格數排序，點選可列出這些部落格；列出不代表目前仍確認使用。</p>
      <h3 className={methodHeading}>本次統計範圍</h3>
      <p>
        公開部落格共 {n(coverage.totalBlogs)} 個；本次讀取 {n(coverage.scannedBlogs)} 個
        {coverage.truncated
          ? `（一次最多讀取的上限，其餘 ${n(coverage.totalBlogs - coverage.scannedBlogs)} 個不計入任何狀態、排行或篩選）`
          : '（已全部讀取）'}
        。各狀態的數量與所有百分比的分母都是本次讀取的 {n(coverage.scannedBlogs)} 個；統計於 {taipei(data.generatedAt)}。
      </p>
      {coverage.totalBlogs === 0 ? (
        <p>目前沒有可統計的公開部落格。</p>
      ) : observedBlogs(coverage) < LOW_DATA_BLOGS ? (
        <p>目前只有 {n(observedBlogs(coverage))} 個部落格有觀測紀錄，排行與百分比的代表性有限。</p>
      ) : null}
      {method.description && <p>{method.description}</p>}
    </>
  );
}

/**
 * `data` supplies the rows when `status` is ready. Otherwise only its
 * filter-independent parts (coverage, ranking, time) from this request's own
 * first page are shown beside the asked `filters`; no other query's rows.
 */
export default function TechStatsView({
  data,
  filters,
  status,
  ignored = false,
}: {
  data: TechStats;
  filters: Filters;
  status: Status;
  ignored?: boolean;
}) {
  const { coverage, technologies } = data;
  const ready = status === 'ready';
  const scanned = coverage.scannedBlogs;
  const activeTech = technologies.find((t) => t.id === filters.technology);
  const activeStatus = isTechStatus(filters.status) ? filters.status : null;
  // An old ?status=not-observed link lights the 未辨識 chip it now belongs to.
  const activeChip = activeStatus === 'not-observed' ? 'unknown' : activeStatus;
  const chip = 'inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-full bg-brand-700 px-3 text-white hover:bg-brand-800';
  return (
    <div className="space-y-5 pb-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">部落格使用的技術</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          統計於 {taipei(data.generatedAt)} · <MethodLink />
        </p>
      </header>

      <div className="grid max-w-md grid-cols-2 gap-3">
        <div className={card}>
          <div className="text-xs text-zinc-600 dark:text-zinc-400">公開部落格</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{n(coverage.totalBlogs)}</div>
          <div className={`text-[11px] ${muted}`}>收錄總數</div>
        </div>
        <div className={card}>
          <div className="text-xs text-zinc-600 dark:text-zinc-400">本次讀取</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{n(scanned)}</div>
          <div className={`text-[11px] ${coverage.truncated ? 'text-amber-700 dark:text-amber-400' : muted}`}>
            {coverage.truncated ? '部分截斷' : '已全部讀取'}
          </div>
        </div>
      </div>
      <FilterChips
        label="辨識狀態"
        items={[
          { href: techHref({ q: filters.q, technology: filters.technology }), label: '全部狀態', current: !activeStatus },
          ...STATUS_CHIPS.map((state) => {
            const value = chipCount(coverage, state);
            return {
              href: techHref({ q: filters.q, technology: filters.technology, status: activeChip === state ? undefined : state }),
              label: `${statusText[state]} ${n(value)}（${share(value, scanned)}）`,
              current: activeChip === state,
              title: `佔已讀取 ${share(value, scanned)}`,
            };
          }),
        ]}
      />
      {technologies.length > 0 && (
        <section aria-labelledby="tech-ranking" className="space-y-3">
          <h2 id="tech-ranking" className="text-sm font-semibold">
            技術排行
          </h2>
          <RankTable technologies={technologies} scanned={scanned} filters={filters} />
        </section>
      )}

      <section aria-labelledby="tech-blogs" className="space-y-3">
        <h2 id="tech-blogs" className="text-sm font-semibold">
          {filters.technology ? `保留證據中有「${activeTech?.name ?? filters.technology}」的部落格` : '部落格清單'}
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <SearchBox
              action="/tech/"
              id="tech-query"
              label="搜尋部落格名稱或網址"
              placeholder="搜尋部落格名稱或網址"
              defaultValue={filters.q}
              maxLength={100}
              className="w-64"
            >
              {filters.technology && <input type="hidden" name="technology" value={filters.technology} />}
              {activeStatus && <input type="hidden" name="status" value={activeStatus} />}
            </SearchBox>
            {filters.technology && (
              <Link href={techHref({ q: filters.q, status: activeStatus ?? undefined })} scroll={false} className={`${chip} text-xs`}>
                技術：{activeTech?.name ?? filters.technology}
                <span aria-hidden="true">✕</span>
                <span className="sr-only">（取消技術篩選）</span>
              </Link>
            )}
            {activeStatus && (
              <Link href={techHref({ q: filters.q, technology: filters.technology })} scroll={false} className={`${chip} text-xs`}>
                狀態：{statusText[activeStatus]}
                <span aria-hidden="true">✕</span>
                <span className="sr-only">（取消狀態篩選）</span>
              </Link>
            )}
          </div>
          <span role="status" className={`text-xs ${muted}`}>
            {ready
              ? `共 ${n(data.pagination.total)} 個部落格符合`
              : status === 'pending'
                ? '正在載入符合條件的部落格…'
                : '技術統計暫時無法載入'}
          </span>
        </div>
        {ignored && <p className={`text-xs ${muted}`}>網址中有無法辨識的篩選條件，已略過。</p>}

        {ready && !data.items.length ? (
          scanned === 0 ? (
            <StateNotice tone="notice" title="還沒有技術觀測資料">
              讀取部落格首頁後，辨識到的技術會列在這裡。
            </StateNotice>
          ) : (
            <StateNotice
              title={filters.cursor ? '這一頁沒有部落格了' : '沒有符合條件的部落格'}
              actions={[
                ...(filters.cursor
                  ? [
                      {
                        href: techHref({ q: filters.q, technology: filters.technology, status: activeStatus ?? undefined }),
                        label: '回到第一頁',
                        primary: true,
                      },
                    ]
                  : []),
                { href: '/tech/', label: '清除搜尋與篩選', primary: !filters.cursor },
              ]}
            >
              {filters.cursor ? '清單可能已經變短，從第一頁重新看就行。' : '試試較短的名稱或網址，或移除技術與狀態篩選。'}
            </StateNotice>
          )
        ) : ready ? (
          <>
            <TableScroller card label="部落格技術觀測表格，可左右捲動">
              <table className="w-full min-w-[48rem] whitespace-nowrap text-sm">
                <thead className="bg-zinc-50 text-left text-xs text-zinc-600 dark:bg-zinc-950 dark:text-zinc-400">
                  <tr>
                    <th scope="col" className={table.leadHead}>
                      部落格
                    </th>
                    <th scope="col" className={table.cell}>
                      狀態
                    </th>
                    <th scope="col" className={`${table.cell} text-right`}>
                      技術數
                    </th>
                    <th scope="col" className={table.cell}>
                      辨識到的技術
                    </th>
                    <th scope="col" className={table.cell}>
                      觀測範圍
                    </th>
                    <th scope="col" className={table.cell}>
                      成功觀測
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {data.items.map((blog) => {
                    const page = canonicalBlogPath(blog.url);
                    const failed = blog.status === 'failed' || blog.status === 'blocked';
                    const state = failed ? `${statusText[blog.status]} · ${errorLabel(blog.errorCode)}` : statusText[blog.status];
                    const scope = blog.coverage
                      ? `${sourceTypeText[blog.coverage.sourceType]}${blog.coverage.sourceType === 'body-fragment' ? '（部分）' : ''}${blog.coverage.htmlTruncated ? '（只看前段）' : ''}`
                      : '—';
                    const name = (
                      <>
                        <BlogIcon media={blog.slug} iconUrl={blog.iconUrl} title={blog.name} />
                        <span className={`${table.leadText} sm:max-w-60`} title={blog.name}>
                          {blog.name}
                        </span>
                      </>
                    );
                    return (
                      <tr key={blog.id} className={table.row}>
                        <td className={table.lead}>
                          {/* One line per row: name keeps its width, the URL takes what is left and is the first to truncate. */}
                          <div className={`${table.leadBox} flex items-baseline gap-2`}>
                            {page ? (
                              <Link
                                {...blogLink(blog.slug, page)}
                                className="flex min-w-0 items-center gap-1.5 self-center font-medium text-brand-700 hover:underline dark:text-brand-400"
                              >
                                {name}
                              </Link>
                            ) : (
                              <span className="flex min-w-0 items-center gap-1.5 self-center font-medium">{name}</span>
                            )}
                            {blog.sourceUrl && (
                              <span
                                className={`${table.leadExtra} ${table.leadText} shrink-[999] text-xs text-zinc-600 sm:max-w-40 dark:text-zinc-400`}
                                title={blog.sourceUrl}
                              >
                                {hostOf(blog.sourceUrl)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className={`${table.cell} text-xs`}>
                          <span className={`block max-w-48 truncate ${statusTone[blog.status]}`} title={state}>
                            {state}
                          </span>
                        </td>
                        <td className={table.num}>{blog.detections.length ? blog.detections.length : <span className={muted}>—</span>}</td>
                        <td className={table.cell}>
                          <TechNames blog={blog} filters={filters} />
                        </td>
                        <td className={`${table.cell} text-xs ${muted}`}>
                          <span className="block max-w-40 truncate" title={scope}>
                            {scope}
                          </span>
                        </td>
                        {/* The last attempt is the title; a failed one also shows under the success it did not replace. */}
                        <td
                          className={`${table.cell} text-xs tabular-nums ${muted}`}
                          title={blog.lastAttemptAt ? `最後嘗試：${taipei(blog.lastAttemptAt)}` : '尚未嘗試'}
                        >
                          {blog.observedAt ? taipei(blog.observedAt) : '尚無成功觀測'}
                          {failed && blog.lastAttemptAt ? (
                            <span className="block text-amber-700 dark:text-amber-400">嘗試 {taipei(blog.lastAttemptAt)}</span>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableScroller>

            <nav aria-label="部落格分頁" className="flex justify-between gap-2 text-sm">
              {filters.cursor ? (
                <Link
                  className="py-2 text-brand-700 dark:text-brand-400"
                  href={techHref({ q: filters.q, technology: filters.technology, status: activeStatus ?? undefined })}
                >
                  ← 回到第一頁
                </Link>
              ) : (
                <span />
              )}
              <span className={`py-2 tabular-nums ${muted}`}>
                本頁 {data.items.length} 筆 · 共 {n(data.pagination.total)} 筆
              </span>
              {data.pagination.nextCursor ? (
                <Link
                  className="py-2 text-brand-700 dark:text-brand-400"
                  href={techHref({
                    q: filters.q,
                    technology: filters.technology,
                    status: activeStatus ?? undefined,
                    cursor: data.pagination.nextCursor,
                  })}
                >
                  下一頁 →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          </>
        ) : status === 'pending' ? (
          <p
            aria-busy="true"
            className="rounded-xl border border-zinc-300 p-6 text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400"
          >
            正在載入符合條件的部落格…
          </p>
        ) : (
          <StateNotice tone="error" title="技術統計暫時無法載入" extra={<ReloadButton />}>
            伺服器這次沒有回應。重新載入通常就能解決；若持續發生，請稍後再試。
          </StateNotice>
        )}
      </section>
      <FooterMethod page notes={<TechMethodNotes data={data} />} />
    </div>
  );
}

/**
 * The site has /tech/ on but the gateway answered 404 for /api/tech (its own
 * switch is off): said plainly, with no counts, no table and no guess.
 */
export function TechUnavailable({ temporary = false }: { temporary?: boolean }) {
  return (
    <div className="space-y-5 pb-8">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">部落格使用的技術</h1>
      {temporary ? (
        <StateNotice tone="error" title="技術觀測資料暫時無法載入" extra={<ReloadButton />}>
          伺服器這次沒有回應，請稍後再試。
        </StateNotice>
      ) : (
        <StateNotice
          role="alert"
          title="技術觀測資料目前沒有開放讀取"
          actions={[{ href: '/blogs/', label: '逛部落格目錄', primary: true }]}
        />
      )}
      <FooterMethod page />
    </div>
  );
}

// public-contracts.ts has checked the coverage, ranking, rows, pagination and filters the view reads.
const parseTech = asIs<TechStats>;

/** Reads the URL's query (inside the page's Suspense boundary) and answers it from /api/tech. */
export function TechStatsFromUrl({ baseline }: { baseline: TechStats }) {
  const { query, ignored } = techQueryOf(useSearchParams());
  const load = usePublicJson(isTechBaseline(query) ? null : techApiPath(query), parseTech);
  if (!load) return <TechStatsView data={baseline} filters={baseline.filters} status="ready" ignored={ignored} />;
  if (load.status === 'ready')
    return <TechStatsView data={load.data} filters={{ ...load.data.filters, cursor: query.cursor }} status="ready" ignored={ignored} />;
  const asked = { q: query.q ?? '', technology: query.technology ?? '', status: query.status ?? '', cursor: query.cursor };
  return <TechStatsView data={baseline} filters={asked} status={load.status === 'pending' ? 'pending' : 'error'} ignored={ignored} />;
}
