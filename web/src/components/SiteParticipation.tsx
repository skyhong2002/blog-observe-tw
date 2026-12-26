'use client';

import { Fragment, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { taipei } from '@/lib/api';
import { candidateReasonText } from '@/lib/candidate-reasons';
import { blogHref } from '@/lib/page-links';
import { loginHref, useSession } from '@/lib/session';
import Link from './NoPrefetchLink';
import PendingRows from './PendingRows';
import RelativeTime from './RelativeTime';
import StateNotice, { stateActionClass } from './StateNotice';

type Challenge = { id: number; home: string; method: string; token: string; marker: string; fileUrl: string | null; expiresAt: string };
const button = `${stateActionClass()} disabled:cursor-not-allowed disabled:opacity-50`;
const primary = `${stateActionClass(true)} disabled:cursor-not-allowed disabled:opacity-50`;
/** A choice that opens a form below it: pressed reads as chosen, not only as a border. */
const choice = (pressed: boolean) =>
  `${button} ${pressed ? 'border-brand-700! bg-brand-50! text-brand-800! dark:border-brand-400! dark:bg-brand-950! dark:text-brand-300!' : ''}`;
// text-base on phones: iOS zooms the page into any smaller field.
const field =
  'min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base sm:text-sm dark:border-zinc-700 dark:bg-zinc-950';
const failureBox =
  'rounded-lg border border-red-300 bg-red-50 px-3 py-2 leading-6 text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200';
const textLink = 'text-brand-700 hover:underline dark:text-brand-400';
const errors: Record<string, string> = {
  same_origin_required: '請從本站頁面操作。',
  login_required: '請重新登入。',
  decision_preserved: '這個網站已有人工處理紀錄，請聯絡本站補充資料。',
  owner_excluded: '這個網站已要求排除，請聯絡本站處理。',
  claim_daily_limit: '今天建立的驗證申請已達上限，請明天再試。',
  recommendation_daily_limit: '今天具名推薦的網站已達五個，請明天再試。',
  review_daily_limit: '今天要求重新檢查的次數已達上限，請明天再試。',
  review_cooldown: '這個網站一小時內已要求檢查，請稍後再試。',
  verification_daily_limit: '今天檢查驗證碼的次數已達上限，請明天再試。',
  verification_cooldown: '請至少等一分鐘再檢查驗證碼。',
  verification_fetch_failed: '目前無法讀取網站，請確認已公開發布後再試。',
  verification_marker_not_found: '還沒找到驗證碼。請確認已發布到正式網站；介紹頁請放在開頭的第一個獨立段落。',
  claim_expired: '這次驗證申請已過期或撤回，請重新建立。',
  already_verified: '你已完成這個網站的驗證，可以在「我的網站」查看。',
  site_already_claimed: '這個網站已有驗證管理者，請聯絡本站處理共同管理或移交。',
  platform_verification_unsupported: '這個平台還需要專用驗證方式。你仍可具名推薦收錄；認領請聯絡本站。',
  invalid_home: '請輸入有效的部落格網址。',
};
async function send<T extends object = { review?: { status: string }; error?: string }>(path: string, body: object = {}): Promise<T> {
  let response: Response;
  let data: T & { error?: string };
  try {
    response = await fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    data = await response.json();
  } catch {
    throw new Error('連線失敗或回應無法讀取，請稍後再試。');
  }
  if (!response.ok) {
    if (response.status === 401) window.location.href = loginHref(location.pathname + location.search);
    throw new Error(errors[data.error || ''] || '操作沒有完成，請稍後再試。');
  }
  return data;
}
function reviewMessage(review?: { status: string }) {
  // A claim that was already verified elsewhere comes back without a new check.
  if (!review) return '';
  if (review.status === 'listed') return '網站已收錄。';
  if (review.status === 'cooldown') return '已保存資料；近期已有檢查紀錄，可於一小時後重新要求檢查。';
  if (review.status === 'daily_limit') return '已保存資料；今天的即時檢查申請已達上限，仍會由例行排程檢查。';
  return '已排入優先檢查，結果可在「我的網站」或待查清單查看。排程每五分鐘執行，仍可能受抓取額度與連線狀況影響。';
}
export function ClaimInstructions({
  challenge,
  busy,
  onVerify,
  failure,
}: {
  challenge: Challenge;
  busy: boolean;
  onVerify: () => void;
  /** Why the last check of this site's code failed; shown right under the button that was pressed. */
  failure?: string;
}) {
  const [copy, setCopy] = useState<'copied' | 'failed' | null>(null);
  const code = useRef<HTMLPreElement>(null);
  const reason = useRef<HTMLParagraphElement>(null);
  const failureId = `verify-failure-${challenge.id}`;
  useEffect(() => {
    // The button may sit at the bottom edge of a phone: move only as far as the reason needs to be read.
    if (failure) reason.current?.scrollIntoView({ block: 'nearest' });
  }, [failure]);
  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(challenge.marker);
      setCopy('copied');
    } catch {
      // Refused, or no clipboard here (an http page, some in-app browsers): leave the code selected to copy by hand.
      if (code.current) window.getSelection()?.selectAllChildren(code.current);
      setCopy('failed');
    }
  };
  return (
    <div className="space-y-3 rounded-xl border border-brand-300 bg-brand-50 p-4 dark:border-brand-800 dark:bg-brand-950/40">
      <p className="leading-7">
        {challenge.method === 'meta'
          ? '將以下標籤加入網站首頁的 HTML head，發布後按下驗證。'
          : challenge.method === 'file'
            ? '建立純文字檔案，內容如下，並發布到指定網址。'
            : '將以下驗證碼放在「關於我」頁開頭的第一個獨立段落。首頁必須連到這個介紹頁；請勿放在留言區。'}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <pre
          ref={code}
          className="min-w-0 flex-1 whitespace-pre-wrap break-all rounded-lg border border-zinc-300 bg-white p-3 text-[13px] leading-relaxed dark:border-zinc-700 dark:bg-zinc-950"
        >
          {challenge.marker}
        </pre>
        <button type="button" className={`${button} shrink-0 justify-center`} onClick={() => void copyCode()}>
          {copy === 'copied' ? '已複製' : '複製驗證碼'}
        </button>
      </div>
      {copy === 'failed' ? (
        <p role="alert" className={failureBox}>
          無法自動複製。已選取上面的驗證碼，請用鍵盤或長按選單複製。
        </p>
      ) : (
        <p role="status" className="sr-only">
          {copy === 'copied' ? '已複製驗證碼' : ''}
        </p>
      )}
      {challenge.fileUrl && <p className="break-all text-[13px]">檔案網址：{challenge.fileUrl}</p>}
      <button type="button" className={primary} disabled={busy} onClick={onVerify} aria-describedby={failure ? failureId : undefined}>
        {busy ? '處理中…' : '我已發布，驗證網站'}
      </button>
      {failure && (
        <p ref={reason} id={failureId} role="alert" className={`${failureBox} scroll-my-24`}>
          {/* Several sites can be open at once: a screen reader hears which one this is about. */}
          <span className="sr-only">{challenge.home.replace(/^https?:\/\//, '').replace(/\/$/, '')}：</span>
          {failure}
        </p>
      )}
      <p className="text-[13px] leading-6 text-zinc-600 dark:text-zinc-400">
        申請有效至 {taipei(challenge.expiresAt)}（台北時間）。驗證碼可公開放在網站，不包含帳號或 Email。
      </p>
    </div>
  );
}
type Mode = 'claim' | 'recommend';
/**
 * Same controls under address search, the queue and the private website manager. `offer` leaves out what a record on
 * /my/sites/ already is (a verified claim is not claimed again); `embedded` drops the link back to that page.
 */
export function SiteParticipation({
  home,
  onChange,
  initialChallenge,
  offer = ['claim', 'recommend'],
  embedded = false,
  recommended,
  listedClaims,
  onExpired,
  children,
}: {
  home: string;
  onChange?: () => Promise<void>;
  initialChallenge?: Challenge;
  offer?: readonly Mode[];
  embedded?: boolean;
  /** The reason of a recommendation already on record: the form edits it instead of recommending again. */
  recommended?: string;
  /** Claims with a card of their own: a claim started here hands its steps over once it is listed. */
  listedClaims?: { ids: readonly number[]; refreshing: boolean };
  /** The claim turned out expired or withdrawn; the record may drop these controls, so its card keeps the reason. */
  onExpired?: (reason: string) => void;
  /** More buttons at the end of the row (the record's own 撤回). */
  children?: ReactNode;
}) {
  const session = useSession();
  const [mode, setMode] = useState<Mode | null>(initialChallenge ? 'claim' : null);
  const [method, setMethod] = useState('about');
  const [relationship, setRelationship] = useState('both');
  const [reason, setReason] = useState(recommended ?? '');
  const [confirmed, setConfirmed] = useState(false);
  const [challenge, setChallenge] = useState<Challenge | null>(initialChallenge || null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; failed: boolean; verifying?: boolean } | null>(null);
  // A refreshed record closes steps that no longer apply: verified on another card, expired or withdrawn.
  const token = initialChallenge?.token;
  const known = useRef(token);
  useEffect(() => {
    if (known.current && !token) {
      setChallenge(null);
      setMode(null);
    }
    known.current = token;
  }, [token]);
  const handedOver = Boolean(challenge && !token && listedClaims?.ids.includes(challenge.id));
  useEffect(() => {
    if (!handedOver) return;
    setChallenge(null);
    setMode(null);
    setMessage({ text: '驗證申請已建立，請到「我認領的網站」完成驗證步驟。', failed: false });
  }, [handedOver]);
  const editing = recommended !== undefined;
  async function act(action: () => Promise<string>, verifying = false) {
    setBusy(true);
    setMessage(null);
    try {
      setMessage({ text: await action(), failed: false });
      // Do not start a check on the temporary card while its steps move to the claim list.
      await onChange?.();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : '連線失敗，請稍後再試。', failed: true, verifying });
    } finally {
      setBusy(false);
    }
  }
  if (!session?.enabled) return null;
  if (!session.user)
    return (
      <p className="mt-2 text-sm">
        <a className={`${textLink} underline`} href={loginHref(`/queue/?q=${encodeURIComponent(home)}`)}>
          登入後驗證自己的網站、具名推薦或要求重新檢查
        </a>
      </p>
    );
  const choose = (next: Mode) => {
    setMode(next);
    setConfirmed(false);
    setMessage(null);
  };
  const steps = challenge && mode !== 'recommend' ? challenge : null;
  // A failed check belongs to the steps; once they are gone (an expired claim) it falls back below the buttons.
  const stepFailure = steps && message?.failed && message.verifying ? message.text : undefined;
  return (
    <div className="mt-3 space-y-3 text-sm">
      {/* An open claim's steps come first: they are what the record is waiting for. */}
      {steps && (
        <ClaimInstructions
          key={steps.token}
          challenge={steps}
          busy={busy || (!token && Boolean(listedClaims?.refreshing))}
          failure={stepFailure}
          onVerify={() =>
            act(async () => {
              const result = await send(`/api/me/sites/claims/${steps.id}/verify`).catch((error: unknown) => {
                if (error instanceof Error && error.message === errors.claim_expired) {
                  setChallenge(null);
                  setMode(null);
                  onExpired?.(error.message);
                  onChange?.();
                }
                throw error;
              });
              setChallenge(null);
              setMode(null);
              return `網站控制權已驗證。${reviewMessage(result.review)}`;
            }, true)
          }
        />
      )}
      <div className="flex flex-wrap gap-2">
        {offer.includes('claim') && (
          <button
            className={choice(mode === 'claim')}
            type="button"
            aria-pressed={mode === 'claim'}
            disabled={busy}
            onClick={() => choose('claim')}
          >
            這是我撰寫或管理的網站
          </button>
        )}
        {offer.includes('recommend') && (
          <button
            className={choice(mode === 'recommend')}
            type="button"
            aria-pressed={mode === 'recommend'}
            disabled={busy}
            onClick={() => choose('recommend')}
          >
            {editing ? '修改推薦理由' : '我想具名推薦這個網站'}
          </button>
        )}
        <button
          className={button}
          type="button"
          disabled={busy}
          onClick={() => act(async () => reviewMessage((await send('/api/me/sites/recheck', { url: home })).review))}
        >
          要求重新檢查
        </button>
        {children}
      </div>
      {/* Recommending while a claim is open swaps the steps for the form; finishing or cancelling brings them back. */}
      {(mode === 'recommend' || (mode === 'claim' && !challenge)) && (
        <form
          className="max-w-2xl space-y-4 rounded-xl border border-zinc-300 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-950"
          onSubmit={(event) => {
            event.preventDefault();
            act(async () => {
              if (mode === 'recommend') {
                const result = await send('/api/me/sites/recommend', { url: home, confirm: confirmed, reason });
                setMode(null);
                return editing ? '推薦理由已更新。' : reviewMessage(result.review);
              }
              const result = await send<Challenge>('/api/me/sites/claims', { url: home, method, relationship, confirm: confirmed });
              setChallenge(result);
              return '驗證申請已建立，請依照上方步驟完成。';
            });
          }}
        >
          {mode === 'claim' ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="font-medium">我與網站的關係</span>
                <select className={field} value={relationship} onChange={(e) => setRelationship(e.target.value)}>
                  <option value="both">作者與管理者</option>
                  <option value="author">作者</option>
                  <option value="manager">管理者</option>
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="font-medium">選擇一種驗證方式</span>
                <select className={field} value={method} onChange={(e) => setMethod(e.target.value)}>
                  <option value="about">在關於頁放入驗證碼</option>
                  <option value="meta">在首頁加入 HTML 標籤</option>
                  <option value="file">上傳純文字驗證檔案</option>
                </select>
              </label>
            </div>
          ) : (
            <label className="block space-y-1.5">
              <span className="font-medium">推薦理由（{editing ? '' : '選填，'}最多 500 字）</span>
              <textarea
                className={field}
                rows={3}
                value={reason}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
                placeholder="例如：長期閱讀、認識作者、社群成員"
              />
            </label>
          )}
          <label className="flex items-start gap-3 leading-6">
            <input
              className="mt-0.5 size-5 shrink-0 accent-brand-700"
              type="checkbox"
              required
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            <span>
              {mode === 'claim'
                ? '我確認能管理這個網站，且這是符合本站收錄範圍的個人、作者共筆或社群部落格。驗證成功僅代表網站控制權。'
                : '我確認這是實際經營、符合收錄範圍的部落格，願意以此登入帳號留下推薦紀錄。推薦不會取得網站管理權。'}
            </span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy || !confirmed || (mode === 'recommend' && editing && !reason.trim())} className={primary}>
              {busy ? '處理中…' : mode === 'claim' ? '建立驗證申請' : editing ? '更新推薦理由' : '確認推薦並排入檢查'}
            </button>
            <button type="button" className={button} disabled={busy} onClick={() => setMode(null)}>
              取消
            </button>
          </div>
        </form>
      )}
      {message && !stepFailure && (
        <p
          role={message.failed ? 'alert' : 'status'}
          className={`leading-relaxed ${message.failed ? 'text-red-700 dark:text-red-400' : 'text-zinc-700 dark:text-zinc-300'}`}
        >
          {message.text}
        </p>
      )}
      {!embedded && (
        <Link className={`inline-block ${textLink}`} href="/my/sites/">
          我的網站與推薦紀錄 →
        </Link>
      )}
    </div>
  );
}

export type SiteRow = {
  id: number;
  home: string;
  status: string;
  method?: string;
  relationship?: string;
  token?: string;
  expiresAt?: string;
  verifiedAt?: string;
  candidateStatus?: string;
  reason?: string;
  reviewReason?: string;
  reviewStatus?: string;
  requestedAt?: string;
  processedAt?: string;
  slug?: string;
  lastCrawlSuccessAt?: string;
};
type SiteKind = 'claims' | 'recommendations' | 'requests';
type Tone = 'good' | 'wait' | 'off';
const badge: Record<Tone, string> = {
  good: 'bg-brand-100 text-brand-800 dark:bg-brand-900/60 dark:text-brand-200',
  wait: 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200',
  off: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
};
const SECTIONS: Array<{ kind: SiteKind; title: string; empty: string }> = [
  { kind: 'claims', title: '我認領的網站', empty: '還沒有認領網站。認領後可以證明網站由你管理，並追蹤收錄進度。' },
  { kind: 'recommendations', title: '我的具名推薦', empty: '還沒有具名推薦。推薦常讀的部落格，會排入優先檢查。' },
  { kind: 'requests', title: '我要求的檢查', empty: '還沒有要求檢查的網站。' },
];
const RELATIONSHIPS: Record<string, string> = { both: '作者與管理者', author: '作者', manager: '管理者' };

/** A pending claim whose code is still valid; its steps stay open on the card. */
export function challengeOf(row: SiteRow, now: number): Challenge | undefined {
  if (row.status !== 'pending' || !row.token || !row.expiresAt || !row.method || !(Date.parse(row.expiresAt) > now)) return undefined;
  return {
    id: row.id,
    home: row.home,
    method: row.method,
    token: row.token,
    expiresAt: row.expiresAt,
    marker: row.method === 'meta' ? `<meta name="weblog-verification" content="${row.token}">` : `weblog-verification: ${row.token}`,
    fileUrl: row.method === 'file' ? `${row.home.replace(/\/$/, '')}/weblog-verification-${row.token}.txt` : null,
  };
}
/** What the record is, in one badge. */
export function siteState(kind: SiteKind, row: SiteRow, pending: boolean): { label: string; tone: Tone } {
  if (kind === 'requests') return row.status === 'pending' ? { label: '等待優先檢查', tone: 'wait' } : { label: '檢查已處理', tone: 'off' };
  if (row.status === 'verified') return { label: '網站控制權已驗證', tone: 'good' };
  if (row.status === 'active') return { label: '已具名推薦', tone: 'good' };
  if (row.status === 'revoked') return { label: '已撤回', tone: 'off' };
  return pending ? { label: '待完成控制權驗證', tone: 'wait' } : { label: '驗證申請已過期', tone: 'off' };
}
/** The controls a record still has a use for: never claiming a verified or pending claim. */
export function offersOf(kind: SiteKind, row: SiteRow, pending: boolean): Mode[] {
  const modes: Mode[] = [];
  if (kind !== 'claims' || (row.status !== 'verified' && !pending)) modes.push('claim');
  // On an active recommendation this edits its reason.
  modes.push('recommend');
  return modes;
}

function SiteCard({
  kind,
  row,
  listedClaims,
  onChange,
}: {
  kind: SiteKind;
  row: SiteRow;
  listedClaims: { ids: readonly number[]; refreshing: boolean };
  onChange: () => Promise<void>;
}) {
  const [expired, setExpired] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  // Withdrawing swaps its button for a question: focus follows, and returns on cancel.
  const withdraw = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const asked = useRef(false);
  useEffect(() => {
    if (confirming) confirm.current?.focus();
    else if (asked.current) withdraw.current?.focus();
    asked.current = confirming;
  }, [confirming]);
  const challenge = challengeOf(row, Date.now());
  const state = siteState(kind, row, Boolean(challenge));
  const noun = kind === 'claims' ? '認領' : '推薦';
  const progress =
    row.candidateStatus === 'approved'
      ? '網站已收錄，文章依抓取排程建立索引。'
      : row.reviewStatus === 'pending'
        ? '已排入優先檢查'
        : candidateReasonText(row.reviewReason || (kind === 'claims' ? row.reason : null) || null);
  const facts: Array<[string, ReactNode]> = [];
  // The badge already says a request is waiting.
  if (progress && !(kind === 'requests' && row.status === 'pending')) facts.push(['收錄進度', progress]);
  if (row.relationship) facts.push(['聲明的關係', `${RELATIONSHIPS[row.relationship] ?? row.relationship}。控制權驗證不會改寫文章署名。`]);
  if (kind === 'recommendations' && row.reason) facts.push(['推薦理由', row.reason]);
  if (row.requestedAt)
    facts.push([
      '申請檢查',
      <>
        {taipei(row.requestedAt)}
        {row.processedAt && ` · 已處理 ${taipei(row.processedAt)}`}
      </>,
    ]);
  if (row.lastCrawlSuccessAt) facts.push(['上次成功抓取', <RelativeTime key="crawl" value={row.lastCrawlSuccessAt} />]);
  const revoke = async () => {
    setBusy(true);
    setFailure('');
    try {
      await send(`/api/me/sites/${kind}/${row.id}/revoke`);
      await onChange();
      setConfirming(false);
    } catch (e) {
      setFailure(e instanceof Error ? e.message : '撤回失敗。');
    } finally {
      setBusy(false);
    }
  };
  return (
    <article className="rounded-2xl border border-zinc-300 bg-white p-4 text-sm sm:p-5 dark:border-zinc-800 dark:bg-zinc-900">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="min-w-0 break-all text-base font-semibold">{row.home.replace(/^https?:\/\//, '').replace(/\/$/, '')}</h3>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${badge[state.tone]}`}>{state.label}</span>
        {row.slug ? (
          <Link href={blogHref(row.slug)} className={`${textLink} sm:ml-auto`}>
            查看已收錄的網站 →
          </Link>
        ) : null}
      </header>
      {facts.length > 0 && (
        <dl className="mt-3 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 leading-6">
          {facts.map(([term, value]) => (
            <Fragment key={term}>
              <dt className="text-[13px] text-zinc-600 dark:text-zinc-400">{term}</dt>
              <dd className="min-w-0 break-words">{value}</dd>
            </Fragment>
          ))}
        </dl>
      )}
      {row.status === 'revoked' && expired && (
        <p role="alert" className={`mt-3 ${failureBox}`}>
          {expired}
        </p>
      )}
      {row.status !== 'revoked' && (
        <SiteParticipation
          home={row.home}
          onChange={onChange}
          initialChallenge={challenge}
          offer={offersOf(kind, row, Boolean(challenge))}
          embedded
          listedClaims={listedClaims}
          onExpired={setExpired}
          recommended={kind === 'recommendations' && row.status === 'active' ? (row.reason ?? '') : undefined}
        >
          {kind !== 'requests' && !confirming && (
            <button ref={withdraw} type="button" className={button} disabled={busy} onClick={() => setConfirming(true)}>
              撤回{noun}
            </button>
          )}
        </SiteParticipation>
      )}
      {confirming && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-red-300 bg-red-50 p-3 dark:border-red-900/70 dark:bg-red-950/40">
          <p id={`withdraw-${kind}-${row.id}`} className="min-w-0 flex-1 basis-60 leading-6">
            確定撤回這筆{noun}？網站不會因此撤下。
          </p>
          <button
            ref={confirm}
            type="button"
            aria-describedby={`withdraw-${kind}-${row.id}`}
            className="inline-flex min-h-10 items-center rounded-full bg-red-700 px-4 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
            disabled={busy}
            onClick={revoke}
          >
            {busy ? '撤回中…' : `確認撤回${noun}`}
          </button>
          <button type="button" className={button} disabled={busy} onClick={() => setConfirming(false)}>
            取消
          </button>
          {failure && (
            <p role="alert" className="basis-full text-red-700 dark:text-red-300">
              {failure}
            </p>
          )}
        </div>
      )}
    </article>
  );
}

export function MySites() {
  const session = useSession();
  const [data, setData] = useState<Record<SiteKind, SiteRow[]> | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(0);
  const load = useCallback(async () => {
    // A manual refresh can still be in flight when a newly created claim refreshes the list.
    const request = ++latest.current;
    setRefreshing(true);
    try {
      const response = await fetch('/api/me/sites', { cache: 'no-store', credentials: 'same-origin' });
      if (!response.ok) throw Error();
      const sites = await response.json();
      if (request !== latest.current) return;
      setData(sites);
      setFailed(false);
    } catch {
      if (request === latest.current) setFailed(true);
    } finally {
      if (request === latest.current) setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    if (session?.user) load();
  }, [session, load]);
  const loading = (text: string) => (
    <div className="space-y-3">
      <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">
        {text}
      </p>
      <PendingRows rows={4} />
    </div>
  );
  if (!session) return loading('正在確認登入狀態…');
  if (!session.user)
    return (
      <section className="rounded-xl border border-zinc-300 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-lg font-semibold">登入後管理我的網站</h2>
        <p className="my-3 text-sm leading-7 text-zinc-600 dark:text-zinc-400">
          認領自己的部落格、具名推薦別人的，或要求重新檢查，進度都會留在這裡。
        </p>
        <a href={loginHref('/my/sites/')} className={stateActionClass(true)}>
          使用 Google 登入
        </a>
      </section>
    );
  const retry = (
    <button type="button" className={primary} disabled={refreshing} onClick={load}>
      {refreshing ? '載入中…' : '重新載入'}
    </button>
  );
  const add = (
    <Link className={stateActionClass(true)} href="/queue/#add">
      新增或認領網站
    </Link>
  );
  if (!data)
    return failed ? (
      <StateNotice tone="error" title="暫時無法載入我的網站" extra={retry}>
        你的紀錄沒有遺失，只是這次沒讀到。重新載入通常就能解決。
      </StateNotice>
    ) : (
      loading('正在載入網站資料…')
    );
  const refresh = (
    <button className={button} type="button" disabled={refreshing} onClick={load}>
      {refreshing ? '更新中…' : '重新整理進度'}
    </button>
  );
  const now = Date.now();
  const listedClaims = { ids: data.claims.filter((claim) => challengeOf(claim, now)).map((claim) => claim.id), refreshing };
  if (SECTIONS.every(({ kind }) => !data[kind].length))
    return (
      <StateNotice
        title="還沒有網站紀錄"
        extra={
          <div className="flex flex-wrap gap-2 pt-1">
            {add}
            {refresh}
          </div>
        }
      >
        輸入部落格網址，就能認領自己的網站、具名推薦，或要求重新檢查。
        {failed && (
          <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">
            這次沒有更新成功，請稍後再試。
          </p>
        )}
      </StateNotice>
    );
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-2">
        {add}
        {refresh}
      </div>
      {failed && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          這次沒有更新成功，下面是上次載入的紀錄。請稍後再試。
        </p>
      )}
      {SECTIONS.map(({ kind, title, empty }) => (
        <section className="space-y-3" key={kind}>
          <h2 className="text-lg font-semibold">
            {title}
            {data[kind].length > 0 && (
              <span className="ml-2 text-sm font-normal tabular-nums text-zinc-600 dark:text-zinc-400">{data[kind].length} 筆</span>
            )}
          </h2>
          {data[kind].length ? (
            data[kind].map((row) => <SiteCard key={row.id} kind={kind} row={row} listedClaims={listedClaims} onChange={load} />)
          ) : (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{empty}</p>
          )}
        </section>
      ))}
    </div>
  );
}
