// Server-side adapter for PakiDev's MovieBox catalogue API.
// The API key comes from the PAKIDEV_API_KEY environment variable and never reaches the browser.
export const config = { runtime: 'edge' };

const BASE = 'https://api.pakidev.com/v1/moviebox';

// Catalogue endpoints only.
// path: appended to BASE. action: set here, never taken from the visitor.
// params: the only query values passed on. ttl: seconds Vercel may reuse a response,
// which matters because one key is limited to 100 requests a minute for all visitors.
const ENDPOINTS = {
  search:   { path: '',          params: ['q', 'page', 'perPage', 'subjectType', 'type'], required: ['q'], ttl: 300 },
  suggest:  { path: '/suggest',  action: 'suggest',  params: ['q'], required: ['q'], ttl: 300 },
  home:     { path: '/home',     action: 'home',     params: [], ttl: 600 },
  trending: { path: '/trending', action: 'trending', params: ['page', 'perPage'], ttl: 600 },
  filter:   { path: '/filter',   action: 'filter',   params: ['genre', 'country', 'year', 'subjectType', 'sort', 'page', 'perPage'], required: ['genre'], ttl: 600 },
  cartoons: { path: '/cartoons', action: 'cartoons', params: ['page', 'perPage'], ttl: 600 },
  detail:   { path: '/detail',   action: 'detail',   params: ['subject_id'], required: ['subject_id'], ttl: 3600 },
  seasons:  { path: '/seasons',  action: 'seasons',  params: ['subject_id'], required: ['subject_id'], ttl: 3600 },
  episodes: { path: '/episodes', action: 'episodes', params: ['subject_id', 'season'], required: ['subject_id'], ttl: 3600 },
  similar:   { path: '/similar',   action: 'similar',   params: ['subject_id'], required: ['subject_id'], ttl: 3600 },
  stream:    { path: '/stream',    action: 'stream',    params: ['subject_id', 'season', 'episode', 'language'], required: ['subject_id'], ttl: 90 },
  download:  { path: '/download',  action: 'download',  params: ['subject_id', 'season', 'episode', 'language', 'resolution'], required: ['subject_id'], ttl: 300 },
  dubs:      { path: '/dubs',      action: 'dubs',      params: ['subject_id'], required: ['subject_id'], ttl: 3600 },
  subtitles: { path: '/subtitles', action: 'subtitles', params: ['subject_id'], required: ['subject_id'], ttl: 3600 }
};

function json(data, status = 200, ttl = 0) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': ttl ? `public, max-age=60, s-maxage=${ttl}, stale-while-revalidate=${ttl}` : 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

const fail = (error, status) => json({ ok: false, error }, status);

// Drop stream sources above the provider's playConfig.maxResolution.
function applyPlaybackLimit(data) {
  let d = data;
  let max = 0;
  for (let i = 0; i < 4 && d && typeof d === 'object'; i++) {
    max = Number(d.playConfig?.maxResolution || d.stream?.playConfig?.maxResolution || max);
    if (max && Array.isArray(d.streams)) {
      const allowed = d.streams.filter(s => {
        const found = String(s?.resolution || s?.resolutions || s?.quality || '').match(/\d+/);
        return !found || Number(found[0]) <= max;
      });
      if (allowed.length) d.streams = allowed;
      return;
    }
    d = d.data;
  }
}

export default async function handler(request) {
  if (request.method !== 'GET') return fail('Method not allowed.', 405);

  const incoming = new URL(request.url).searchParams;
  const name = incoming.get('endpoint') || '';
  if (!Object.hasOwn(ENDPOINTS, name)) return fail('Unsupported endpoint.', 400);
  const endpoint = ENDPOINTS[name];

  const params = new URLSearchParams();
  for (const param of endpoint.params) {
    const value = (incoming.get(param) || '').trim();
    if (value) params.set(param, value.slice(0, 200));
  }
  for (const param of endpoint.required || []) {
    if (!params.has(param)) return fail(`Missing required parameter: ${param}`, 400);
  }
  if (endpoint.action) params.set('action', endpoint.action);
  if (name === 'episodes' && !params.has('season')) params.set('season', '1');

  const key = process.env.PAKIDEV_API_KEY;
  if (!key) return fail('The movie service is not configured. Set PAKIDEV_API_KEY.', 503);

  const query = params.toString();
  try {
    const response = await fetch(`${BASE}${endpoint.path}${query ? `?${query}` : ''}`, {
      headers: { 'x-api-key': key, Accept: 'application/json', ...(name === 'stream' ? { 'x-vip-restrict': '0' } : {}) },
      signal: AbortSignal.timeout(14000) // the browser gives up at 15 seconds
    });
    if (response.status === 429) return fail('The movie service is busy. Please try again in a minute.', 429);
    if (response.status === 401) return fail('The movie service rejected the API key.', 502);
    if (!response.ok) return fail('The movie service returned an error.', 502);

    const data = await response.json().catch(() => null);
    if (!data || data.ok === false) return fail('The movie service returned an invalid response.', 502);
    if (name === 'stream') applyPlaybackLimit(data);
    return json(data, 200, endpoint.ttl);
  } catch (error) {
    if (error?.name === 'TimeoutError') return fail('The movie service timed out.', 504);
    return fail('The movie service is temporarily unavailable.', 502);
  }
}
