import { PUBLIC_SEARCH_SQL } from '../search-bounds.ts';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import { publicPost, publicSummary } from '../public-post.ts';
import { type IconManifest, iconManifest } from '../v1/favicon-routes.ts';
import { iconUrl } from '../v1/icons.ts';
import { type articleQuery, type blogsQuery, escapeLike } from './query.ts';
export const iso = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
};
const blogFields =
  'b.id,b.slug,b.name,b.url,b.category,b.description,b.discovered_at,b.last_crawl_success_at,b.last_published_at,b.expected_interval_hours';
export function blogDto(row: RowDataPacket, icons: IconManifest) {
  return {
    id: Number(row.id),
    slug: row.slug,
    name: row.name,
    url: row.url ?? null,
    category: row.category,
    description: publicSummary(row.description),
    iconUrl: iconUrl(row.slug, icons),
    discoveredAt: iso(row.discovered_at),
    lastCrawlSuccessAt: iso(row.last_crawl_success_at),
    lastPublishedAt: iso(row.last_published_at),
    expectedIntervalHours: Number(row.expected_interval_hours),
  };
}
export async function findPublicBlog(pool: Pool, slug: string) {
  const [[row]] = await pool.query<RowDataPacket[]>(`SELECT ${blogFields} FROM blogs b WHERE b.slug=? AND b.status='verified'`, [slug]);
  return row ? blogDto(row, await iconManifest()) : null;
}
export async function listBlogs(pool: Pool, query: ReturnType<typeof blogsQuery>) {
  const args: unknown[] = [query.after];
  let search = '';
  if (query.q) {
    search = "AND (b.name LIKE ? ESCAPE '!' OR b.url LIKE ? ESCAPE '!')";
    const term = `%${escapeLike(query.q)}%`;
    args.push(term, term);
  }
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT ${blogFields} FROM blogs b WHERE b.status='verified' AND b.id>? ${search} ORDER BY b.id ASC LIMIT ${query.limit + 1}`,
    args,
  );
  const selected = rows.slice(0, query.limit);
  const icons = await iconManifest();
  return {
    items: selected.map((row) => blogDto(row, icons)),
    nextCursor: rows.length > query.limit ? query.next(Number(selected.at(-1)!.id)) : null,
  };
}
export async function listArticles(pool: Pool, query: ReturnType<typeof articleQuery>) {
  const limit = query.limit + 1;
  const range = (column: 'published_at' | 'created_at') => {
    const date = `p.${column}`;
    const args: unknown[] = [new Date(query.since), new Date(query.until)];
    const where = [`${date}>=?`, `${date}<=?`];
    if (column === 'created_at') where.push('p.published_at IS NULL');
    if (query.blog) {
      where.push('b.slug=?');
      args.push(query.blog);
    }
    if (query.q) {
      where.push("p.title LIKE ? ESCAPE '!'");
      args.push(`%${escapeLike(query.q)}%`);
    }
    if (query.after) {
      where.push(`(${date}<? OR (${date}=? AND p.id<?))`);
      args.push(new Date(query.after.at), new Date(query.after.at), query.after.id);
    }
    return {
      args,
      sql: `SELECT p.id,${date} sortAt FROM posts p JOIN blogs b ON b.id=p.blog_id
        WHERE ${PUBLIC_SEARCH_SQL} AND ${where.join(' AND ')}
        ORDER BY ${date} DESC,p.id DESC LIMIT ${limit}`,
    };
  };
  const published = range('published_at');
  const observed = range('created_at');
  // Merge the bounded keys before fetching article text. The known-date branch
  // can seek on published_at without COALESCE hiding the index from MariaDB.
  const [rows] = await pool.query<RowDataPacket[]>(
    `WITH picked AS (
      (${published.sql}) UNION ALL (${observed.sql})
      ORDER BY sortAt DESC,id DESC LIMIT ${limit}
    )
    SELECT p.id,p.title,p.url,p.summary,p.author,p.published_at publishedAt,p.updated_at updatedAt,p.created_at observedAt,
      p.image_url imageUrl,b.slug blogSlug,b.name blogName,k.sortAt
    FROM picked k STRAIGHT_JOIN posts p ON p.id=k.id STRAIGHT_JOIN blogs b ON b.id=p.blog_id
    ORDER BY k.sortAt DESC,k.id DESC`,
    [...published.args, ...observed.args],
  );
  const selected = rows.slice(0, query.limit),
    last = selected.at(-1);
  const icons = await iconManifest();
  return {
    items: selected.map((row) => ({
      ...publicPost({ ...row, publishedAt: iso(row.publishedAt), updatedAt: iso(row.updatedAt) }),
      observedAt: iso(row.observedAt),
      iconUrl: iconUrl(row.blogSlug, icons),
    })),
    nextCursor: rows.length > query.limit && last ? query.next(new Date(last.sortAt).getTime(), Number(last.id)) : null,
    window: { since: new Date(query.since).toISOString(), until: new Date(query.until).toISOString() },
  };
}
