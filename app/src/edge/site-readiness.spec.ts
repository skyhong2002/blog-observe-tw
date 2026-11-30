import { describe, expect, it } from 'vitest';
import { requirePublicApi, requirePublicSite } from './site-readiness.ts';

const html = (body: string) => new Response(`<!doctype html><main>${body}</main>`);

describe('public site readiness', () => {
  it('rejects a streamed 200 that renders the global error state', async () => {
    await expect(requirePublicSite(async (path) => html(path === '/topics/' ? '這一頁暫時無法載入' : 'ok'))).rejects.toThrow(
      'slot_probe_failed:/topics/',
    );
  });

  it('checks technology data and the rendered page when enabled', async () => {
    await expect(
      requirePublicSite(async (path) =>
        path === '/api/tech'
          ? Response.json({ coverage: { scannedBlogs: 3 }, items: [] })
          : html(path === '/tech/' ? 'id="tech-blogs"' : 'ok'),
      ),
    ).resolves.toBeUndefined();
    await expect(
      requirePublicSite(async (path) => (path === '/api/tech' ? new Response(null, { status: 503 }) : html('ok'))),
    ).rejects.toThrow('slot_tech_api_unavailable');
  });

  it('allows the feature to be disabled in both processes', async () => {
    await expect(
      requirePublicSite(async (path) => (path.includes('tech') ? new Response(null, { status: 404 }) : html('ok'))),
    ).resolves.toBeUndefined();
  });
});

describe('public API readiness', () => {
  const probe = async (path: string) => {
    const headers = { 'cache-control': 'private, no-store', 'access-control-allow-origin': '*' };
    if (path.endsWith('/api/status')) return Response.json({ status: 'ok', endpoints: [] }, { headers });
    if (path.startsWith('/api/v1/topics/rss%3A1')) return Response.json({ topic: { id: 'rss:1' }, articles: [] }, { headers });
    return Response.json({ items: [{ id: 'rss:1' }], blog: {}, edges: [], paths: {} }, { headers });
  };
  it('checks all advertised routes, including detail drawn from a real topic ID', async () => {
    const calls: string[] = [];
    await requirePublicApi(async (path) => {
      calls.push(path);
      return probe(path);
    });
    expect(calls).toHaveLength(10);
    expect(calls).toContain('/api/v1/topics/rss%3A1?hours=720');
  });
  it('rejects valid-looking data with the wrong HTTP cache contract', async () => {
    await expect(
      requirePublicApi(async (path) => {
        const response = await probe(path);
        if (path.startsWith('/api/v1/articles')) response.headers.set('cache-control', 'public, max-age=600');
        return response;
      }),
    ).rejects.toThrow('slot_api_response_failed:/api/v1/articles');
  });
});
