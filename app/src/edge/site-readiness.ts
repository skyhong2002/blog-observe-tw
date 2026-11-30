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

async function apiPayload(probe: Probe, path: string, expected = 200) {
  const response = await probe(path, 'application/json');
  const type = response.headers.get('content-type') ?? '';
  if (
    response.status !== expected ||
    !type.includes('application/json') ||
    !response.headers.get('cache-control')?.includes('no-store') ||
    (path.startsWith('/api/v1/') && response.headers.get('access-control-allow-origin') !== '*')
  ) {
    await response.body?.cancel();
    throw new ReadinessFailure(`slot_api_response_failed:${path.split('?')[0]}`, response.status >= 500 || response.status === 429);
  }
  const data: unknown = await response.json();
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new ReadinessFailure('slot_api_payload_failed');
  return data as Record<string, unknown>;
}

/** Exercise all advertised v1 reads with representative payloads. */
export async function requirePublicApi(probe: Probe) {
  for (const [path, field] of [
    ['/api/v1/articles?limit=1', 'items'],
    ['/api/v1/blogs?limit=1', 'items'],
    ['/api/v1/blogs/kocpc', 'blog'],
    ['/api/v1/blogs/kocpc/articles?limit=1', 'items'],
    ['/api/v1/relations?hours=168', 'edges'],
    ['/api/v1/blogs/kocpc/relations?hours=168', 'edges'],
    ['/api/v1/openapi.json', 'paths'],
  ] as const) {
    const data = await apiPayload(probe, path);
    const fieldValue = data[field];
    if (field === 'items' || field === 'edges' ? !Array.isArray(fieldValue) : !fieldValue || typeof fieldValue !== 'object')
      throw new ReadinessFailure(`slot_api_payload_failed:${path.split('?')[0]}`);
  }
  const topics = await apiPayload(probe, '/api/v1/topics?hours=720&limit=1');
  if (!Array.isArray(topics.items)) throw new ReadinessFailure('slot_api_topics_payload_failed');
  if (topics.items.length === 0) {
    const missing = await apiPayload(probe, '/api/v1/topics/tag%3A' + '0'.repeat(64), 404);
    if (missing.error !== 'not_found') throw new ReadinessFailure('slot_api_topic_error_payload_failed');
  } else {
    const id: unknown = topics.items[0]?.id;
    if (typeof id !== 'string' || !/^(rss:[1-9]\d{0,9}|tag:[0-9a-f]{64})$/.test(id)) throw new ReadinessFailure('slot_api_topic_id_failed');
    const topic = await apiPayload(probe, `/api/v1/topics/${encodeURIComponent(id)}?hours=720`);
    if (!topic.topic || !Array.isArray(topic.articles)) throw new ReadinessFailure('slot_api_topic_payload_failed');
  }
  const status = await apiPayload(probe, '/api/status');
  if (status.status !== 'ok' || !Array.isArray(status.endpoints)) throw new ReadinessFailure('slot_api_status_degraded', true);
}
