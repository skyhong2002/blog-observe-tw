'use client';
import { Fragment, useEffect, useState } from 'react';
import BlogIcon from '@/components/BlogIcon';
import { filterChipClass } from '@/components/FilterChips';
import RelativeTime from '@/components/RelativeTime';
import StateNotice from '@/components/StateNotice';
import TableScroller from '@/components/TableScroller';
import { adminGet, safeAdminLink } from '@/lib/admin-client';
import { taipei } from '@/lib/api';
import { type RobotsStatus, robotsLabel, robotsTone } from '@/lib/robots';
import { table } from '@/lib/table-styles';
import {
  button,
  danger,
  Evidence,
  input,
  LoadFailed,
  Loading,
  Pager,
  primary,
  type RunAction,
  rowButton,
  Tick,
  useAdminPaging,
} from './shared';

type Candidate = {
  id: number;
  name: string | null;
  url: string;
  sourceType: string;
  sourceUrl: string | null;
  sourceEvidence: unknown;
  status: string;
  discoveredAt: string;
  robots?: RobotsStatus | null;
};
type Payload = { candidates: Candidate[]; nextCursor: number | null };

const STATUSES = [
  ['candidate', '待判定'],
  ['approved', '已核准'],
  ['rejected', '已拒絕'],
] as const;
/** Where discovery found the URL (discovery_candidates.source_type). */
const SOURCES: Record<string, string> = {
  'blogblog-club': 'BlogBlog.Club 名單',
  'indieweb-wiki': 'IndieWeb 名單',
  indieping: 'IndiePing 名單',
  'article-link': '文章裡的連結',
  blogroll: '部落格友站連結',
  'seed-url-resolution': '種子名單',
  'owner-exclusion': '站主要求排除',
  'reader-suggestion': '讀者新增',
  'opml-import': '讀者匯入 OPML',
};
const host = (url: string | null) => {
  try {
    return url ? new URL(url).host.replace(/^www\./, '') : '';
  } catch {
    return url ?? '';
  }
};
const record = (x: unknown): Record<string, unknown> =>
  x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
const text = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim() : null);
const BLOGROLL_STATUS: Record<string, string> = {
  'observed-link': '對方頁面有這條連結',
  'pending-human-confirmation': '待人工確認',
};
const RSS_STATUS: Record<string, string> = { pending: '尚未偵測' };

/**
 * The parts of a candidate's evidence a reviewer reads first, in words: how the crawler got here (page by page),
 * the link's own text, which listing names it, the blogroll link and the RSS check. Fields an evidence kind does not
 * have are left out; the raw JSON stays below, closed.
 */
function EvidenceSummary({ value }: { value: unknown }) {
  let data = value;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {}
  }
  const e = record(data);
  const seen = record(e.crawlerObservation);
  const pick = (key: string) => e[key] ?? seen[key];
  const path = (Array.isArray(pick('discoveryPathUrls')) ? (pick('discoveryPathUrls') as unknown[]) : [])
    .map(text)
    .filter(Boolean) as string[];
  const relation = record(pick('blogrollRelationship'));
  const listing = text(record(e.directoryListing).page) ?? text(record(e.indiewebListing).page) ?? text(record(e.indiepingListing).page);
  const rows: Array<[string, React.ReactNode]> = [];
  if (path.length)
    rows.push([
      '發現路徑',
      <ol key="path" className="flex flex-wrap items-center gap-1">
        {path.map((url, i) => {
          const href = safeAdminLink(url);
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: a path may pass the same page twice; its position is its identity.
            <li key={`${i}:${url}`} className="flex items-center gap-1">
              {i > 0 ? (
                <span aria-hidden="true" className="text-zinc-400">
                  →
                </span>
              ) : null}
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand-700 hover:underline dark:text-brand-400"
                  title={url}
                >
                  {url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                </a>
              ) : (
                <span>{url}</span>
              )}
            </li>
          );
        })}
      </ol>,
    ]);
  const anchor = text(pick('anchorText'));
  if (anchor) rows.push(['連結文字', `「${anchor}」`]);
  if (listing) rows.push(['名單頁面', listing]);
  const status = text(relation.status);
  if (status) rows.push(['友站連結', BLOGROLL_STATUS[status] ?? status]);
  const rss = text(pick('rssDetection'));
  if (rss) rows.push(['RSS', RSS_STATUS[rss] ?? rss]);
  const at = text(pick('observedAt'));
  if (at) rows.push(['觀測時間', taipei(at)]);
  if (!rows.length) return null;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 py-2 text-xs">
      {rows.map(([label, content]) => (
        <Fragment key={label}>
          <dt className="text-zinc-500 dark:text-zinc-400">{label}</dt>
          <dd className="min-w-0 break-words text-zinc-800 dark:text-zinc-200">{content}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

export default function Candidates({ run, busy }: { run: RunAction; busy: boolean }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState({ q: '', status: 'candidate' });
  const paging = useAdminPaging();
  const cursor = paging.cursor;
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [result, setResult] = useState<unknown>(null);
  const reload = () => {
    setLoading(true);
    setFilter((current) => ({ ...current }));
  };
  useEffect(() => {
    // Only the current filter and page can replace the rows or unlock batch actions.
    let current = true;
    setLoading(true);
    setError('');
    async function load() {
      try {
        const result = await adminGet<Payload>(`/api/admin/discovery?${new URLSearchParams({ ...filter, cursor, limit: '25' })}`);
        if (current) setData(result);
      } catch (e) {
        if (!current) return;
        setData(null);
        setError(e instanceof Error ? e.message : '候選載入失敗。');
      } finally {
        if (current) {
          setSelected([]);
          setLoading(false);
        }
      }
    }
    void load();
    return () => {
      current = false;
    };
  }, [filter, cursor]);
  const act = async (action: string) => {
    try {
      const out = await run('/api/admin/discovery/review', { ids: selected, action, note: note.trim() });
      setResult(out);
      reload();
    } catch {
      /* shared action message */
    }
  };
  const rows = data?.candidates ?? [];
  const pending = filter.status === 'candidate';
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <fieldset className="flex flex-wrap gap-1.5 text-sm">
          <legend className="sr-only">狀態</legend>
          {STATUSES.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter.status === value}
              className={filterChipClass(filter.status === value)}
              onClick={() => {
                paging.reset();
                setFilter((f) => ({ ...f, status: value }));
              }}
            >
              {label}
            </button>
          ))}
        </fieldset>
        <form
          className="flex w-full max-w-sm gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            paging.reset();
            setFilter((f) => ({ ...f, q: query.trim() }));
          }}
        >
          <label className="min-w-0 flex-1 text-sm">
            <span className="sr-only">名稱或網址</span>
            <input
              className={`${input} !mt-0`}
              type="search"
              placeholder="搜尋名稱或網址"
              maxLength={150}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <button type="submit" className={button} disabled={loading}>
            搜尋
          </button>
        </form>
      </div>
      {pending ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          勾選候選後會出現處理列，寫下原因再處理，每批最多 25 筆。「驗證」重新抓首頁與 RSS 更新證據；「核准」仍要通過來源身分、RSS
          與爬取安全檢查；「拒絕」不會移除已收錄的部落格。
        </p>
      ) : null}
      {error ? (
        <LoadFailed title="候選清單暫時無法載入" reason={error} onRetry={reload} />
      ) : loading && !data ? (
        <Loading>載入候選中…</Loading>
      ) : !rows.length ? (
        <StateNotice
          title={filter.q ? `沒有符合「${filter.q}」的候選` : pending ? '沒有待判定的候選' : '這裡還沒有候選'}
          extra={
            filter.q ? (
              <button
                type="button"
                className={primary}
                onClick={() => {
                  setQuery('');
                  paging.reset();
                  setFilter((f) => ({ ...f, q: '' }));
                }}
              >
                清除搜尋
              </button>
            ) : undefined
          }
        >
          {filter.q ? '換個名稱或網址的一部分試試。' : pending ? '新發現的部落格會自動排進來。' : '處理過的候選會列在這裡。'}
        </StateNotice>
      ) : (
        <TableScroller card label="候選來源表格，可左右捲動">
          <table aria-busy={loading} className={`w-full whitespace-nowrap sm:min-w-[56rem] text-sm ${loading ? 'opacity-60' : ''}`}>
            <thead className="bg-(--table-head-bg) text-left text-xs text-zinc-600 dark:text-zinc-400">
              <tr>
                {pending ? (
                  <th scope="col" className={`${table.cell} w-10`}>
                    <Tick
                      label="選取本頁"
                      checked={selected.length === rows.length}
                      disabled={busy || loading}
                      onChange={(on) => setSelected(on ? rows.map((c) => c.id) : [])}
                    />
                  </th>
                ) : null}
                <th scope="col" className={table.cell}>
                  候選
                </th>
                <th scope="col" className={`${table.cell} max-sm:hidden`}>
                  發現來源
                </th>
                <th scope="col" className={`${table.cell} max-sm:hidden`}>
                  robots.txt
                </th>
                <th scope="col" className={`${table.cell} max-sm:hidden`}>
                  發現時間
                </th>
                <th scope="col" className={`${table.cell} text-right`}>
                  證據
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {rows.map((c) => {
                const robots = robotsLabel(c.robots);
                const link = safeAdminLink(c.url);
                const from = safeAdminLink(c.sourceUrl);
                const checked = selected.includes(c.id);
                return (
                  <Fragment key={c.id}>
                    <tr className={`${table.row} ${checked ? 'bg-brand-50/60 dark:bg-brand-950/40' : ''}`}>
                      {pending ? (
                        <td className={table.cell}>
                          <Tick
                            label={`選取 ${c.name || c.url}`}
                            checked={checked}
                            disabled={busy || loading}
                            onChange={(on) => setSelected((ids) => (on ? [...ids, c.id] : ids.filter((id) => id !== c.id)))}
                          />
                        </td>
                      ) : null}
                      <td className={table.cell}>
                        <div className="flex items-center gap-2">
                          <BlogIcon media={`candidate-${c.id}`} title={c.name || host(c.url)} size={20} />
                          <div className="min-w-0">
                            <div className="max-w-[11.5rem] truncate sm:max-w-72 font-medium" title={`#${c.id}`}>
                              {c.name || host(c.url)}
                            </div>
                            {link ? (
                              <a
                                href={link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block max-w-[11.5rem] truncate sm:max-w-72 text-xs text-brand-700 hover:underline dark:text-brand-400"
                                title={c.url}
                              >
                                {c.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                              </a>
                            ) : (
                              <span className="block max-w-[11.5rem] truncate sm:max-w-72 text-xs text-zinc-500">{c.url}</span>
                            )}
                            {/* Phones: the hidden columns' facts, so nothing needs a sideways scroll. */}
                            <p className="whitespace-normal text-xs leading-5 text-zinc-600 sm:hidden dark:text-zinc-400">
                              {SOURCES[c.sourceType] ?? c.sourceType} · <RelativeTime value={c.discoveredAt} />
                              {from ? (
                                <a href={from} target="_blank" rel="noopener noreferrer" className="block break-all underline">
                                  {c.sourceUrl?.replace(/^https?:\/\/(www\.)?/, '')}
                                </a>
                              ) : null}
                              <span className={`block ${robotsTone[robots.tone]}`}>robots.txt {robots.label}</span>
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className={`${table.cell} text-xs max-sm:hidden`}>
                        <div>{SOURCES[c.sourceType] ?? c.sourceType}</div>
                        {from ? (
                          <a
                            href={from}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block max-w-56 truncate text-zinc-500 hover:underline"
                            title={c.sourceUrl ?? undefined}
                          >
                            {c.sourceUrl?.replace(/^https?:\/\/(www\.)?/, '')}
                          </a>
                        ) : null}
                      </td>
                      <td className={`${table.cell} text-xs max-sm:hidden ${robotsTone[robots.tone]}`}>
                        <span className="block max-w-32 truncate" title={robots.title}>
                          {robots.label}
                        </span>
                      </td>
                      <td className={`${table.cell} text-xs tabular-nums text-zinc-500 max-sm:hidden`}>{taipei(c.discoveredAt)}</td>
                      <td className={`${table.cell} text-right`}>
                        <button
                          type="button"
                          aria-expanded={open === c.id}
                          className={rowButton}
                          onClick={() => setOpen(open === c.id ? null : c.id)}
                        >
                          {open === c.id ? '收起' : '查看'}
                        </button>
                      </td>
                    </tr>
                    {open === c.id ? (
                      <tr>
                        <td colSpan={pending ? 6 : 5} className="whitespace-normal px-3 pb-3">
                          <EvidenceSummary value={c.sourceEvidence} />
                          <Evidence value={c.sourceEvidence} label="原始資料（JSON）" />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </TableScroller>
      )}
      {pending && data && selected.length ? (
        // Appears with the first tick and stays in view while more rows are ticked; before that it only covered the list.
        <section
          aria-label="處理勾選的候選"
          className="sticky bottom-3 z-20 space-y-3 rounded-2xl border border-zinc-300 bg-white p-4 shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
        >
          <div className="flex items-center justify-between gap-3 text-sm">
            <p role="status" className="font-semibold">
              已勾選 {selected.length} 筆
            </p>
            <button type="button" className={rowButton} disabled={busy} onClick={() => setSelected([])}>
              清除勾選
            </button>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="min-w-0 flex-1 text-sm">
              處理原因（必填，會留在稽核紀錄）
              <input className={input} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
            </label>
            <div className="grid grid-cols-3 gap-2 sm:flex">
              {(
                [
                  ['verify', '驗證', button],
                  ['approve', '核准', primary],
                  ['reject', '拒絕', danger],
                ] as const
              ).map(([action, label, look]) => (
                <button
                  type="button"
                  key={action}
                  className={look}
                  disabled={busy || loading || !note.trim()}
                  onClick={() => void act(action)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </section>
      ) : null}
      {data ? <Pager key={`${filter.status}:${filter.q}`} nextCursor={data.nextCursor} paging={paging} busy={busy || loading} /> : null}
      {result ? <Evidence value={result} label="本批處理結果（含未通過或延後原因）" /> : null}
    </section>
  );
}
