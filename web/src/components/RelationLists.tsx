import RelativeTime from '@/components/RelativeTime';
import { taipei } from '@/lib/api';
import { blogLink } from '@/lib/page-links';
import { type RelationEdge, type RelationNode, shareExplanation, shareLabel, sharePercent } from '@/lib/relations';
import BlogIcon from './BlogIcon';
import Link from './NoPrefetchLink';

/** Rows shown before 顯示其餘: a much-cited blog's list must not push its articles off the first screens. */
const SHOWN = 5;

export default function RelationLists({
  title,
  edges,
  nodes,
  incoming = false,
}: {
  title: string;
  edges: RelationEdge[];
  nodes: RelationNode[];
  incoming?: boolean;
}) {
  // Nothing in this direction: the list is left out, not explained (the footer's 引用與交流 says how it is read).
  if (!edges.length) return null;
  const index = new Map(nodes.map((n) => [n.id, n]));
  const row = (e: RelationEdge) => {
    const n = index.get(incoming ? e.sourceBlogId : e.targetBlogId);
    const path = n?.canonicalPath ?? (incoming ? e.sourceBlogCanonicalPath : e.targetBlogCanonicalPath);
    return (
      // Two lines a row: the blog and its article count, then how it was counted, so a long list stays short.
      <li key={`${e.sourceBlogId}:${e.targetBlogId}`} className="py-2.5 text-sm">
        <div className="flex items-center justify-between gap-3">
          <Link
            className="flex min-h-7 min-w-0 items-center gap-2 text-brand-700 hover:underline dark:text-brand-400"
            {...blogLink(n?.slug ?? '', path)}
            title={n?.name ?? '部落格'}
          >
            <BlogIcon media={n?.slug ?? ''} iconUrl={n?.iconUrl} title={n?.name ?? '部落格'} size={18} />
            <span className="min-w-0 truncate">{n?.name ?? '部落格'}</span>
          </Link>
          <span className="shrink-0 whitespace-nowrap font-medium tabular-nums">{e.count} 篇</span>
        </div>
        <p
          className="flex flex-wrap gap-x-2.5 pl-[26px] text-xs tabular-nums leading-5 text-zinc-600 dark:text-zinc-400"
          title={`首次：${taipei(e.firstMentionAt)}；最近：${taipei(e.lastMentionAt)}。${shareExplanation}`}
        >
          <span className="whitespace-nowrap">
            {shareLabel} {sharePercent(e.share)}
          </span>
          {e.lastMentionAt ? (
            <span className="whitespace-nowrap">
              最近 <RelativeTime value={e.lastMentionAt} />
            </span>
          ) : null}
          {/* Each direction keeps its own article dates; years apart is still "both ways", never a same-time exchange. */}
          {e.mutual ? <span title="兩個方向各有提及的文章，日期各自不同，不代表同時期互相回應。">對方也曾提及</span> : null}
        </p>
      </li>
    );
  };
  return (
    <section className="min-w-0 rounded-xl border border-zinc-300 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <h4 className="font-semibold">{title}</h4>
      <ul className="mt-2 divide-y divide-zinc-200 dark:divide-zinc-800">{edges.slice(0, SHOWN).map(row)}</ul>
      {edges.length > SHOWN && (
        <details className="group border-t border-zinc-200 dark:border-zinc-800">
          <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1 text-sm text-brand-700 hover:underline dark:text-brand-400 [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">顯示其餘 {edges.length - SHOWN} 個部落格</span>
            <span className="hidden group-open:inline">收起</span>
          </summary>
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">{edges.slice(SHOWN).map(row)}</ul>
        </details>
      )}
    </section>
  );
}
