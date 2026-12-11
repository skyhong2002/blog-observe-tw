import type { Pool } from 'mysql2/promise';
import { describe, expect, it, vi } from 'vitest';
import { extractArticleImage, runPostImageBatch, savePostImage } from './post-images.ts';

const page = (head: string) => `<!doctype html><html><head>${head}</head><body><img src="/body.jpg"></body></html>`;

describe('article og:image', () => {
  it('takes og:image first, then twitter:image, then image_src, resolved against the final page URL', () => {
    const url = 'https://blog.example.com/2026/12/post/';
    expect(
      extractArticleImage(
        page('<meta name="twitter:image" content="https://t.example.com/t.jpg"><meta property="og:image" content="/og.jpg">'),
        url,
      ),
    ).toBe('https://blog.example.com/og.jpg');
    expect(extractArticleImage(page('<meta name="twitter:image" content="https://t.example.com/t.jpg">'), url)).toBe(
      'https://t.example.com/t.jpg',
    );
    expect(extractArticleImage(page('<link rel="image_src" href="img/a.png">'), url)).toBe(
      'https://blog.example.com/2026/12/post/img/a.png',
    );
  });
  it('never invents one: no tag, data: URLs, other schemes and private hosts give null; body images are not used', () => {
    const url = 'https://blog.example.com/p';
    for (const head of [
      '',
      '<meta property="og:image" content="">',
      '<meta property="og:image" content="data:image/png;base64,AAAA">',
      '<meta property="og:image" content="javascript:alert(1)">',
      '<meta property="og:image" content="https://127.0.0.1/a.jpg">',
      `<meta property="og:image" content="https://img.example.com/${'a'.repeat(1100)}.jpg">`,
    ])
      expect(extractArticleImage(page(head), url), head).toBeNull();
    // A bad first candidate falls through to the next.
    expect(
      extractArticleImage(
        page('<meta property="og:image" content="data:x"><meta name="twitter:image" content="https://t.example.com/t.jpg">'),
        url,
      ),
    ).toBe('https://t.example.com/t.jpg');
  });
});

describe('post image writes', () => {
  it('fills only a missing image and records the read; a failed read is retried after a week', async () => {
    const execute = vi.fn(async (_sql: string, _params: unknown[]) => [{}]);
    const pool = { execute } as unknown as Pool;
    const now = new Date('2026-12-12T00:00:00Z');
    await savePostImage(pool, 7, 'https://img.example.com/a.jpg', 'found', now);
    expect(execute.mock.calls[0][0]).toMatch(/UPDATE posts SET image_url=\? WHERE id=\? AND \(image_url IS NULL OR image_url=''\)/);
    expect(execute.mock.calls[1][1]).toEqual([7, 'found', now, null]);
    execute.mockClear();
    await savePostImage(pool, 8, null, 'failed', now);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute.mock.calls[0][1]).toEqual([8, 'failed', now, new Date('2026-12-19T00:00:00Z')]);
  });
  it('reads each candidate once within the limit, keeps only same-article pages, and moves the walk cursor', async () => {
    const now = new Date('2026-12-12T00:00:00Z');
    const row = (id: number, url: string) => ({
      id,
      url,
      published_at: new Date(now.getTime() - id * 86_400_000),
      blog_url: 'https://blog.example.com/',
    });
    const writes: unknown[][] = [];
    const query = vi.fn(async (sql: string) => {
      if (sql.includes('INSERT INTO work_budgets') || sql.includes('UPDATE work_budgets')) return [{ affectedRows: 1 }];
      if (sql.includes('p.published_at>=?')) return [[row(1, 'https://blog.example.com/a')]];
      if (sql.includes('c.next_check_at<=?')) return [[row(1, 'https://blog.example.com/a')]];
      return [[row(5, 'https://blog.example.com/b'), row(6, 'https://blog.example.com/c'), row(7, 'https://blog.example.com/d')]];
    });
    const connection = {
      query: vi.fn(async () => [{}]),
      execute: vi.fn(async () => [{ affectedRows: 1 }]),
      beginTransaction: async () => {},
      commit: async () => {},
      rollback: async () => {},
      release: () => {},
    };
    const pool = {
      query,
      execute: vi.fn(async (_sql: string, params: unknown[]) => {
        writes.push(params);
        return [{}];
      }),
      getConnection: async () => connection,
    } as unknown as Pool;
    const pages: Record<string, { url: string; html?: string; status?: number }> = {
      'https://blog.example.com/a': {
        url: 'https://blog.example.com/a',
        html: page('<meta property="og:image" content="https://img.example.com/a.jpg">'),
      },
      'https://blog.example.com/b': {
        url: 'https://blog.example.com/',
        html: page('<meta property="og:image" content="https://img.example.com/home.jpg">'),
      },
      'https://blog.example.com/c': { url: 'https://blog.example.com/c', status: 404 },
    };
    const result = await runPostImageBatch(pool, {
      now: () => now,
      limit: 3,
      cursor: null,
      // Tests never reach the network: politeFetch is driven through the injected fetcher and resolver.
      fetcher: (async (input: unknown) => {
        const url = String((input as { href?: string }).href ?? input);
        if (url.endsWith('/robots.txt')) return new Response('', { status: 404 });
        const hit = pages[url];
        const res = new Response(hit?.html ?? '', { status: hit?.status ?? 200, headers: { 'content-type': 'text/html' } });
        Object.defineProperty(res, 'url', { value: hit?.url ?? url });
        return res;
      }) as never,
      resolveHost: async () => ['93.184.216.34'],
      delayMs: 0,
    });
    // a (fresh, also due: read once), then b and c from the walk; d is past the limit.
    expect(result).toMatchObject({ found: 1, none: 2, failed: 0, truncated: false });
    expect(result.cursor).toEqual({ publishedAt: row(6, '').published_at.toISOString(), id: 6 });
    const checks = writes.filter((p) => p.length === 4);
    expect(checks.map((p) => [p[0], p[1]])).toEqual([
      [1, 'found'],
      [5, 'none'], // redirected to the homepage: its picture is not this article's
      [6, 'none'], // gone
    ]);
    expect(writes.find((p) => p.length === 2)).toEqual(['https://img.example.com/a.jpg', 1]);
    // The backward walk reads posts_published in order instead of sorting every candidate post.
    const walk = query.mock.calls.map(([sql]) => sql).find((sql) => sql.includes('p.published_at<? OR'));
    expect(walk).toMatch(/FROM posts p FORCE INDEX \(posts_published\) STRAIGHT_JOIN blogs b/);
  });
});
