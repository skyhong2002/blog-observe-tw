import { describe, expect, it } from 'vitest';
import { requirePublicSite } from './site-readiness.ts';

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
