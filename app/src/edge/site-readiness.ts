import { ReadinessFailure } from './deployment.ts';

type Probe = (path: string, accept: string) => Promise<Response>;

/** Read the rendered body: a streamed page can report 200 before its data fails. */
async function expectPage(probe: Probe, path: string, marker?: string) {
  const response = await probe(path, 'text/html');
  const html = await response.text();
  if (
    response.status !== 200 ||
    !/<main\b/i.test(html) ||
    html.includes('這一頁暫時無法載入') ||
    /data-dgst="\d+"/.test(html) ||
    (marker && !html.includes(marker))
  ) {
    throw new ReadinessFailure(`slot_probe_failed:${path}`, response.ok || response.status >= 500);
  }
}

export async function requirePublicSite(probe: Probe) {
  for (const path of [
    '/',
    '/articles/',
    '/blogs/',
    '/tags/',
    '/ranking/',
    '/mentions/',
    '/relations/',
    '/topics/',
    '/topics/trending/',
    '/traffic/',
    '/my/',
    '/api/',
    '/api/status/',
  ]) {
    await expectPage(probe, path);
  }
  const technology = await probe('/api/tech', 'application/json');
  if (technology.status === 404) {
    await technology.body?.cancel();
    const page = await probe('/tech/', 'text/html');
    await page.body?.cancel();
    if (page.status !== 404) throw new ReadinessFailure('slot_tech_feature_mismatch');
  } else {
    if (!technology.ok) {
      await technology.body?.cancel();
      throw new ReadinessFailure('slot_tech_api_unavailable', technology.status >= 500);
    }
    const data = (await technology.json()) as { coverage?: { scannedBlogs?: number }; items?: unknown } | null;
    if (!data?.coverage || typeof data.coverage.scannedBlogs !== 'number' || !Array.isArray(data.items))
      throw new ReadinessFailure('slot_tech_payload_failed');
    await expectPage(probe, '/tech/', 'id="tech-blogs"');
  }
}
