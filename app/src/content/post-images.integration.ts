import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { savePostImage, selectImageCandidates } from './post-images.ts';

/** The three candidate reads run on MariaDB as written: fresh, due retries and the backward walk; a read is not repeated. */
export async function runPostImagesIntegration(pool: Pool) {
  assert.equal((pool as unknown as { pool: { config: { connectionConfig: { port: number } } } }).pool.config.connectionConfig.port, 18169);
  const run = randomUUID(),
    now = new Date(),
    day = (n: number) => new Date(now.getTime() - n * 86_400_000);
  now.setMilliseconds(0);
  const blogs: number[] = [],
    posts: Record<string, number> = {};
  try {
    for (const status of ['verified', 'seed']) {
      const [b] = await pool.execute<ResultSetHeader>('INSERT INTO blogs(slug,name,url,status,discovered_at) VALUES(?,?,?,?,?)', [
        `images-${status}-${run}`,
        run,
        `https://images-${status}.example/`,
        status,
        now,
      ]);
      blogs.push(b.insertId);
    }
    const post = async (key: string, blog: number, published: Date, image: string | null) => {
      const [p] = await pool.execute<ResultSetHeader>(
        'INSERT INTO posts(blog_id,guid,url,title,published_at,image_url,created_at) VALUES(?,?,?,?,?,?,?)',
        [blog, `${run}-${key}`, `https://images.example/${run}/${key}`, key, published, image, now],
      );
      posts[key] = p.insertId;
    };
    await post('fresh', blogs[0], day(1), null);
    await post('fresh-with-image', blogs[0], day(1), 'https://img.example.com/a.jpg');
    await post('fresh-empty-image', blogs[0], day(1), '');
    await post('future', blogs[0], day(-2), null);
    await post('seed-blog', blogs[1], day(1), null);
    await post('old-1', blogs[0], day(30), null);
    await post('old-2', blogs[0], day(60), null);
    await post('failed', blogs[0], day(90), null);
    await savePostImage(pool, posts.failed, null, 'failed', day(8));
    const ids = (rows: RowDataPacket[]) => rows.map((r) => Number(r.id)).filter((id) => Object.values(posts).includes(id));
    const first = await selectImageCandidates(pool, null, now, 50);
    assert.deepEqual(
      ids(first.recent).sort(),
      [posts.fresh, posts['fresh-empty-image']].sort(),
      'fresh: missing images of verified, published posts',
    );
    assert.deepEqual(ids(first.due), [posts.failed], 'a failed read is due after a week');
    assert.deepEqual(ids(first.older), [posts['old-1'], posts['old-2']], 'walk: newest first, read posts skipped');
    // The walk continues after the cursor; found and none are never read again.
    const walk = await selectImageCandidates(pool, { publishedAt: day(30).toISOString(), id: posts['old-1'] }, now, 50);
    assert.deepEqual(ids(walk.older), [posts['old-2']]);
    await savePostImage(pool, posts.fresh, 'https://img.example.com/og.jpg', 'found', now);
    await savePostImage(pool, posts['fresh-empty-image'], null, 'none', now);
    await savePostImage(pool, posts.failed, 'https://img.example.com/late.jpg', 'found', now);
    const after = await selectImageCandidates(pool, null, now, 50);
    assert.deepEqual([ids(after.recent), ids(after.due)], [[], []]);
    const [rows] = await pool.query<RowDataPacket[]>('SELECT id,image_url FROM posts WHERE id IN (?) ORDER BY id', [
      [posts.fresh, posts['fresh-with-image']],
    ]);
    assert.deepEqual(
      rows.map((r) => r.image_url),
      ['https://img.example.com/og.jpg', 'https://img.example.com/a.jpg'],
    );
    // A feed image is never replaced by a page read.
    await savePostImage(pool, posts['fresh-with-image'], 'https://img.example.com/other.jpg', 'found', now);
    const [[kept]] = await pool.query<RowDataPacket[]>('SELECT image_url FROM posts WHERE id=?', [posts['fresh-with-image']]);
    assert.equal(kept.image_url, 'https://img.example.com/a.jpg');
    return { freshDueWalk: true, readOnce: true, feedImageKept: true };
  } finally {
    const all = Object.values(posts);
    if (all.length) {
      await pool.query('DELETE FROM post_image_checks WHERE post_id IN (?)', [all]);
      await pool.query('DELETE FROM posts WHERE id IN (?)', [all]);
    }
    if (blogs.length) await pool.query('DELETE FROM blogs WHERE id IN (?)', [blogs]);
  }
}
