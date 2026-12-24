'use client';
import { type ReactNode, useState } from 'react';
import PendingRows from '@/components/PendingRows';
import StateNotice, { stateActionClass } from '@/components/StateNotice';
import { safeAdminLink } from '@/lib/admin-client';
export const input =
  'mt-1 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 sm:text-sm disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100';
// The site's own pill buttons (StateNotice.tsx), so the console and the public pages share one set.
const disabled = 'justify-center disabled:cursor-not-allowed disabled:opacity-50';
export const button = `${stateActionClass()} ${disabled}`;
export const primary = `${stateActionClass(true)} ${disabled}`;
export const danger = `${button} text-red-700! hover:border-red-600! dark:text-red-400!`;
/** A table header's sort button, and a row's small text button: 40px tall on phones. */
export const rowButton =
  'inline-flex min-h-10 items-center text-xs text-zinc-700 hover:text-brand-700 hover:underline sm:min-h-8 dark:text-zinc-300 dark:hover:text-brand-400';
/** A checkbox whose whole cell can be tapped. */
export function Tick(props: { label: string; checked: boolean; disabled: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="-m-2 flex size-10 cursor-pointer items-center justify-center">
      <input
        type="checkbox"
        aria-label={props.label}
        className="size-4 accent-brand-700"
        checked={props.checked}
        disabled={props.disabled}
        onChange={(e) => props.onChange(e.target.checked)}
      />
    </label>
  );
}
/** A read in flight: what is loading, then the rows it will fill. */
export function Loading({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-3">
      <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">
        {children}
      </p>
      <PendingRows />
    </div>
  );
}
/** A failed read, with the reason and a retry in place. */
export function LoadFailed({ title, reason, onRetry }: { title: string; reason: string; onRetry: () => void }) {
  return (
    <StateNotice
      tone="error"
      title={title}
      extra={
        <button type="button" className={primary} onClick={onRetry}>
          重新載入
        </button>
      }
    >
      {reason}
    </StateNotice>
  );
}
export type RunAction = (path: string, body: unknown) => Promise<unknown>;
export function External({ url, children }: { url?: string | null; children?: ReactNode }) {
  const safe = safeAdminLink(url);
  return safe ? (
    <a className="break-all text-brand-700 underline dark:text-brand-400" href={safe} target="_blank" rel="noopener noreferrer">
      {children ?? url}
    </a>
  ) : (
    <span className="break-all">{children ?? url ?? '未提供'}</span>
  );
}
export function Evidence({ value, label = '原始證據', open = false }: { value: unknown; label?: string; open?: boolean }) {
  let data = value;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {}
  }
  const text = JSON.stringify(data ?? null, null, 2);
  return (
    <details className="text-xs" open={open}>
      <summary className="min-h-10 cursor-pointer py-3 text-zinc-600 dark:text-zinc-400">{label}</summary>
      <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all rounded bg-zinc-100 p-3 dark:bg-zinc-950">
        {text.slice(0, 30000)}
      </pre>
      {text.length > 30000 ? <p className="mt-2 text-zinc-500">此處節錄前 30,000 字元。</p> : null}
    </details>
  );
}
export function useAdminPaging() {
  const [history, setHistory] = useState<string[]>(['0']);
  return {
    cursor: history.at(-1) ?? '0',
    page: history.length,
    reset: () => setHistory(['0']),
    previous: () => setHistory((h) => (h.length > 1 ? h.slice(0, -1) : h)),
    next: (cursor: string) => setHistory((h) => [...h, cursor]),
  };
}
export function Pager({
  nextCursor,
  paging,
  busy,
}: {
  nextCursor: string | number | null;
  paging: ReturnType<typeof useAdminPaging>;
  busy: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={button} disabled={busy || paging.page < 2} onClick={paging.previous}>
        上一頁
      </button>
      <span className="text-sm">第 {paging.page} 頁</span>
      <button type="button" className={button} disabled={busy || nextCursor === null} onClick={() => paging.next(String(nextCursor))}>
        下一頁
      </button>
    </div>
  );
}
