// MovieBox API adapter for Vercel.
// Keeps the PakiDev API key on the server; never expose it to browser code.
export const config = { runtime: 'edge' };

const BASE = 'https://api.pakidev.com/v1/moviebox';
const ROUTES = {
  search: '/moviebox',
  cartoons: '/moviebox/cartoons',
  detail: '/moviebox/detail',
  episodes: '/moviebox/episodes',
  filter: '/moviebox/filter',
  home: '/moviebox/home',
  seasons: '/moviebox/seasons',
  similar: '/moviebox/similar',
  dubs: '/moviebox/dubs',
  subtitles: '/moviebox/subtitles',
  suggest: '/moviebox/suggest',
  trending: '/moviebox/trending'
};

const REQUIRED = {
  search: ['q'],
  detail: ['subject_id'],
  episodes: ['subject_id'],
  seasons: ['subject_id'],
  similar: ['subject_id'],
  dubs: ['subject_id'],
  subtitles: ['subject_id'],
  suggest: ['q'],
  filter: ['genre']
};

const ALLOWED_PARAMS = new Set([
  'q', 'subject_id', 'action', 'season', 'episode', 'genre', 'country', 'type',
  'year', 'subjectType', 'sort', 'page', 'perPage', 'language'
]);

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': status === 200 ? 'public, max-age=30, s-maxage=60' : 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

export default async function handler(request) {
  if (request.method !== 'GET') return json({ ok: false, error: 'Method not allowed' }, 405);

  const key = process.env.PAKIDEV_API_KEY;
  if (!key) return json({ ok: false, error: 'MovieBox API is not configured. Add PAKIDEV_API_KEY to Vercel Environment Variables.' }, 503);

  const incoming = new URL(request.url);
  const endpoint = (incoming.searchParams.get('endpoint') || '').toLowerCase();
  const path = ROUTES[endpoint];
  if (!path) return json({ ok: false, error: 'Unsupported MovieBox endpoint.' }, 400);

  const params = new URLSearchParams();
  for (const [name, value] of incoming.searchParams.entries()) {
    if (name !== 'endpoint' && ALLOWED_PARAMS.has(name) && value.trim()) params.set(name, value);
  }
  for (const name of (REQUIRED[endpoint] || [])) {
    if (!params.get(name)) return json({ ok: false, error: `Missing required parameter: ${name}` }, 400);
  }

  // The provider documents these action values for the corresponding routes.
  const actionByEndpoint = {
    detail: 'detail', episodes: 'episodes', seasons: 'seasons',
    similar: 'similar', dubs: 'dubs', subtitles: 'subtitles',
    home: 'home', trending: 'trending', suggest: 'suggest', filter: 'filter'
  };
  if (actionByEndpoint[endpoint] && !params.has('action')) {
    params.set('action', actionByEndpoint[endpoint]);
  }

  try {
    const response = await fetch(`${BASE}${path.replace('/moviebox', '')}?${params.toString()}`, {
      method: 'GET',
      headers: { 'x-api-key': key, 'Accept': 'application/json' },
      signal: AbortSignal.timeout(18000)
    });
    const body = await response.text();
    let data;
    try { data = body ? JSON.parse(body) : {}; }
    catch { return json({ ok: false, error: 'MovieBox returned an invalid response.' }, 502); }
    return json(data, response.status);
  } catch (error) {
    return json({ ok: false, error: error?.name === 'TimeoutError' ? 'MovieBox request timed out.' : 'MovieBox service is temporarily unavailable.' }, 502);
  }
}
