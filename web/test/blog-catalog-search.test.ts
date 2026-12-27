import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { catalogFiltersOf, catalogLinkQuery, catalogOpmlPath } from '../src/lib/public-query.ts';

const catalog = readFileSync(new URL('../src/components/public/BlogCatalog.tsx', import.meta.url), 'utf8');

test('/blogs/ search filters as you type without reloading the page (tag.observe.tw /media/traffic/)', () => {
  // No submit round trip: 250 ms after the last keystroke, or at once on Enter, ?q= follows via replaceState.
  assert.match(catalog, /setTimeout\(\(\) => go\(value\), 250\)/);
  assert.match(catalog, /event\.preventDefault\(\);\s*go\(text\);/);
  assert.match(catalog, /window\.history\.replaceState\(null, '', /);
  assert.doesNotMatch(catalog, /type="submit"/);
  // The box is never remounted per query (it would drop the caret mid-word).
  assert.doesNotMatch(catalog, /key=\{q\}/);
  // Only a column the reader clicked survives a new search; the default order would hide best-match ranking.
  assert.match(catalog, /new URLSearchParams\(window\.location\.search\)/);
  assert.match(catalog, /const query = catalogLinkQuery\(filters\)/);
});

test('/blogs/ search shows what matched and keeps the previous rows while loading', () => {
  assert.match(catalog, /<Highlight text=\{blog\.name\} words=\{words\} \/>/);
  assert.match(catalog, /normalize\('NFKC'\)/);
  assert.match(catalog, /符合「\$\{q\}」的部落格 \$\{total\} 個/);
  assert.match(catalog, /沒有符合「\$\{q\}」的部落格`/);
  assert.match(catalog, /status="ready" busy \/>/);
  // Phones: 16px text so iOS does not zoom into the box.
  assert.match(catalog, /text-base sm:text-sm/);
});

test('paging, filter links and the OPML export keep the category distinct from the tag', () => {
  const filters = catalogFiltersOf({ category: '科技 & 生活', genre: 'tech', status: 'indieping', kind: 'personal', limit: '5', page: '2' });
  const query = catalogLinkQuery(filters);
  assert.equal(query.page, undefined);
  assert.deepEqual(catalogFiltersOf({ ...query, page: '3' }), { ...filters, page: 3 });
  assert.deepEqual(catalogFiltersOf({ ...query, genre: 'design' }), { ...filters, genre: 'design', page: 1 });
  const exportUrl = new URL(catalogOpmlPath(query), 'https://weblog.tw');
  assert.deepEqual(Object.fromEntries(exportUrl.searchParams), {
    category: '科技 & 生活',
    genre: 'tech',
    status: 'indieping',
    kind: 'personal',
  });
});

test('explicit latest first survives a search page turn, while both default orders stay implicit', () => {
  const filters = catalogFiltersOf({ q: 'blog', sort: 'latest', dir: 'desc' });
  assert.deepEqual(catalogFiltersOf({ ...catalogLinkQuery(filters), page: '2' }), { ...filters, page: 2 });
  for (const q of ['', 'blog']) {
    const query = catalogLinkQuery(catalogFiltersOf({ q }));
    assert.equal(query.sort, undefined);
    assert.equal(query.dir, undefined);
    assert.equal(query.limit, undefined);
    assert.equal(catalogFiltersOf(query).sort, q ? 'relevance' : 'latest');
  }
});
