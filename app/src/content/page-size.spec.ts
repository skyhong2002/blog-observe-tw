import { describe, expect, it } from 'vitest';
import { relationFailureCode } from '../relations/worker.ts';
import type { ContentSql } from './contracts.ts';
import { ARTICLE_PAGE_TOO_LARGE, MAX_ARTICLE_HTML_BYTES, TOO_LARGE } from './page-size.ts';
import { ingestContentEvidence } from './store.ts';

// Any database call fails the test: an oversized page must be refused before the transaction does work.
const untouched = new Proxy({}, { get: () => () => Promise.reject(Error('database touched')) }) as unknown as ContentSql;
const page = (bytes: number) => ({
  postId: 1,
  blogId: 1,
  blogUrl: 'https://writer.example/',
  articleUrl: 'https://writer.example/post',
  sourceUrl: 'https://writer.example/post',
  kind: 'article-html' as const,
  html: `<p>${'字'.repeat(Math.ceil(bytes / 3))}</p>`,
});

describe('article page size cap', () => {
  it('refuses a whole article page over the cap before parsing or querying', async () => {
    await expect(ingestContentEvidence(untouched, page(MAX_ARTICLE_HTML_BYTES + 1))).rejects.toThrow(ARTICLE_PAGE_TOO_LARGE);
  });

  it('lets a page under the cap through to the database', async () => {
    await expect(ingestContentEvidence(untouched, page(MAX_ARTICLE_HTML_BYTES - 1024))).rejects.toThrow('database touched');
  });

  it('records the refusal as page-too-large, which is not retried for a year', () => {
    const reason = relationFailureCode(Error(ARTICLE_PAGE_TOO_LARGE));
    expect(reason).toBe('page-too-large');
    expect(TOO_LARGE.test(reason)).toBe(true);
    expect(TOO_LARGE.test('response-too-large')).toBe(true);
    expect(TOO_LARGE.test('http-404')).toBe(false);
  });
});
