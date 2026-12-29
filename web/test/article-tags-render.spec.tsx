/**
 * ArticleListItem (the /articles/, blog profile and tag explorer rows) rendered with react-dom/server: the author's
 * hashtags sit on the line right under the title, at most five, with +N from the gateway's full count. Synthetic posts.
 */
import { load } from 'cheerio';
import { renderToString } from 'react-dom/server';
import { describe, expect, test, vi } from 'vitest';
import ArticleListItem from '@/components/ArticleListItem';
import type { Post } from '@/lib/api';

vi.mock('next/link', async () => {
  const { createElement } = await import('react');
  return {
    default: ({ prefetch, scroll: _scroll, ...props }: Record<string, unknown>) =>
      createElement('a', { ...props, 'data-prefetch': String(prefetch) }),
    useLinkStatus: () => ({ pending: false }),
  };
});
vi.mock('next/image', async () => {
  const { createElement } = await import('react');
  return { default: ({ unoptimized: _unoptimized, ...props }: Record<string, unknown>) => createElement('img', props) };
});
vi.mock('@/components/BlogIcon', () => ({ default: () => null }));

const post = (patch: Partial<Post> = {}): Post => ({
  id: 1,
  title: '一篇文章',
  url: 'https://a.example/p/1',
  publishedAt: '2026-10-13T00:00:00.000Z',
  blogSlug: 'a',
  blogName: '甲',
  ...patch,
});
const render = (p: Post) => load(renderToString(<ArticleListItem post={p} />));

describe('article rows: author hashtags', () => {
  test('five tags right under the title and +N for the rest of the full count', () => {
    const tags = ['a', 'b', 'c', 'd', 'e', 'f'].map((slug) => ({ slug, label: slug.toUpperCase() }));
    const $ = render(post({ tags, tagCount: 9 }));
    const line = $('h3').next();
    expect(line.attr('aria-label')).toBe('作者標籤');
    expect(
      line
        .find('a')
        .map((_, a) => $(a).text())
        .get(),
    ).toEqual(['#A', '#B', '#C', '#D', '#E']);
    expect(line.children('li').last().text()).toBe('+4');
    expect($('ul[aria-label="作者標籤"]').length).toBe(1);
  });

  test('phone rows with a thumbnail let all five tag links and +N wrap instead of clipping the last links', () => {
    const tags = ['週末隨筆集', '日常生活誌', '城市散步記', '閱讀與筆記', '設計與開發'].map((slug) => ({ slug, label: slug }));
    const $ = render(post({ imageUrl: 'https://a.example/thumb.jpg', tags, tagCount: 7 }));
    expect($('[data-vital-region="article-thumbnail"]').length).toBe(1);
    const line = $('h3').next('ul[aria-label="作者標籤"]');
    expect(line.hasClass('flex-wrap')).toBe(true);
    expect(line.hasClass('max-sm:leading-5')).toBe(true);
    expect(line.hasClass('max-sm:flex-nowrap')).toBe(false);
    expect(line.hasClass('max-sm:overflow-hidden')).toBe(false);
    expect(
      line
        .find('a[href]:not([tabindex="-1"])')
        .map((_, a) => $(a).attr('href'))
        .get(),
    ).toEqual(tags.map(({ slug }) => `/tags/?tag=${encodeURIComponent(slug)}`));
    expect(line.children('li').last().text()).toBe('+2');
  });

  test('a search hit with a thumbnail can shrink the tag list around a long single label on phones', () => {
    const tag = { slug: 'long-label', label: 'X'.repeat(120) };
    const hit = post({ imageUrl: 'https://a.example/thumb.jpg', tags: [tag] });
    const evidence = { articleId: 1, matchVersion: null, contextSource: null, snippetNormalization: null };
    const $ = load(renderToString(<ArticleListItem post={hit} evidence={evidence} />));
    expect($('[data-vital-region="article-thumbnail"]').length).toBe(1);
    const line = $('h3').next('ul[aria-label="作者標籤"]');
    expect(line.parent().hasClass('flex')).toBe(true);
    expect(line.hasClass('min-w-0')).toBe(true);
    expect(line.find('a[href="/tags/?tag=long-label"]').text()).toBe('#' + tag.label);
  });

  test('without tagCount the shown tags are the whole list; no tags means no line', () => {
    const $ = render(post({ tags: [{ slug: 'ai', label: 'ai' }] }));
    expect($('ul[aria-label="作者標籤"]').text()).toBe('#ai');
    expect(render(post()).html()).not.toContain('作者標籤');
  });
});
