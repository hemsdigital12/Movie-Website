var cfg = window.CineMind && window.CineMind.config;

var cache = new Map();
var inflight = new Map();
var CACHE_TTL = 10 * 60 * 1000;        // fresh: use without asking the server
var MAX_STALE = 24 * 60 * 60 * 1000;   // stale: show at once, refresh in the background
var STORE_PREFIX = 'hemora_api_';

function buildUrl(endpoint, params) {
  const url = new URL('/api/catalog', window.location.origin);
  url.searchParams.set('endpoint', String(endpoint || '').split('/').filter(Boolean).join(''));
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }
  return url.toString();
}

function getEntry(url) {
  const memoryEntry = cache.get(url);
  if (memoryEntry) return memoryEntry;
  try {
    const stored = JSON.parse(localStorage.getItem(STORE_PREFIX + url) || 'null');
    if (stored && stored.data) { cache.set(url, stored); return stored; }
  } catch {}
  return null;
}

function evictOldest() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(STORE_PREFIX)) {
        let savedAt = 0;
        try { savedAt = JSON.parse(localStorage.getItem(key)).savedAt || 0; } catch {}
        keys.push([key, savedAt]);
      }
    }
    keys.sort((a, b) => a[1] - b[1]).slice(0, Math.max(5, Math.ceil(keys.length / 3))).forEach(([key]) => localStorage.removeItem(key));
  } catch {}
}

function setCache(url, data) {
  const entry = { data, expiry: Date.now() + CACHE_TTL, savedAt: Date.now() };
  cache.set(url, entry);
  const key = STORE_PREFIX + url;
  try { localStorage.setItem(key, JSON.stringify(entry)); }
  catch { evictOldest(); try { localStorage.setItem(key, JSON.stringify(entry)); } catch {} }
}

async function fetchJson(url, signal) {
  const response = await fetch(url, { method: 'GET', headers: { 'Accept': 'application/json' }, signal });
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : { status: true, data: {} };
  } catch {
    throw new Error('We could not reach the movie service. Please try again in a moment.');
  }
  if (!response.ok || data?.status === false) {
    const message = data?.message || data?.error || response.statusText || 'Request failed';
    if (response.status === 429) throw new Error('Hemora is very busy right now. Please try again in a little while.');
    if (response.status >= 500) throw new Error('The movie service is having a problem. Please try again shortly.');
    throw new Error(`HTTP ${response.status}: ${message}`);
  }
  return data;
}

// One network call per URL at a time; a prefetch and the page share the same call.
function load(url, cacheResult) {
  if (inflight.has(url)) return inflight.get(url);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  const promise = fetchJson(url, controller.signal)
    .then(data => { if (cacheResult) setCache(url, data); return data; })
    .finally(() => { clearTimeout(timeout); inflight.delete(url); });
  inflight.set(url, promise);
  return promise;
}

async function request(endpoint, params, options) {
  let url = buildUrl(endpoint, params);
  const fresh = options && options.fresh === true;
  if (fresh) {
    url += `&_hemora_ts=${Date.now()}`;
    try { return await load(url, false); }
    catch (err) {
      if (err.name === 'AbortError') throw new Error('Request timed out. Please try again.');
      throw err;
    }
  }

  const entry = getEntry(url);
  const age = entry ? Date.now() - entry.savedAt : Infinity;
  if (entry && Date.now() <= entry.expiry) return entry.data;
  if (entry && age < MAX_STALE) {
    load(url, true).catch(() => {});   // refresh quietly for next time
    return entry.data;
  }
  try {
    return await load(url, true);
  } catch (err) {
    if (entry) return entry.data;       // offline or server down: old data beats an error
    if (err.name === 'AbortError') throw new Error('Request timed out. Please try again.');
    throw err;
  }
}

// Warm the cache before the person taps (used on hover/touch).
var warmed = new Set();
function prefetchTitle(subjectId) {
  if (!subjectId || warmed.has(subjectId) || navigator.onLine === false) return;
  const conn = navigator.connection;
  if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''))) return;
  warmed.add(subjectId);
  request('item-details', { subjectId }).catch(() => warmed.delete(subjectId));
  const cfgRec = cfg && cfg.get('api.recommendations') || {};
  request('recommendations', { subjectId, page: cfgRec.page || 1, perPage: cfgRec.perPage || 24 }).catch(() => {});
}

function mbData(raw) { return window.CineMind.moviebox.unwrap(raw) || {}; }
function mbItems(raw) { return window.CineMind.moviebox.itemsFrom(raw); }
function getHomepage() {
  return Promise.all([window.CineMind.moviebox.home(),window.CineMind.moviebox.trending(1,24).catch(()=>null)]).then(([raw,trendingRaw])=>{
    const d=mbData(raw),homeItems=mbItems(raw),trendingItems=trendingRaw?mbItems(trendingRaw):[];
    const items=homeItems.length?homeItems:trendingItems;
    const banners=Array.isArray(d.banners)?d.banners:(Array.isArray(d.banner)?d.banner:(Array.isArray(d.banner?.items)?d.banner.items:[]));
    const sections=Array.isArray(d.sections)?d.sections:(Array.isArray(d.categories)?d.categories:(Array.isArray(d.items)?d.items:[]));
    const movie=items.filter(x=>Number(x.subjectType)===1),series=items.filter(x=>Number(x.subjectType)===2);
    return {status:true,data:{...d,banner:{items:banners.map(x=>window.CineMind.moviebox.normalizeItem(x))},hotMoviesSeries:{movie:movie,series:series},trending:{subjectList:trendingItems.length?trendingItems:items},homeList:sections.map(s=>({...s,subjects:mbItems(s)}))}};
  });
}
function searchMovies(query,page,perPage,subjectType) {
  return window.CineMind.moviebox.search(query||'',page||1,perPage||24,subjectType||'ALL').then(raw=>{
    const d=mbData(raw),items=mbItems(raw),total=Number(d.total??d.total_count??d.totalResults??d.count??items.length);
    return {status:true,data:{...d,items:items,subjectList:items,pager:{...(d.pager||{}),totalCount:total,totalPages:Number(d.totalPages||Math.ceil(total/(perPage||24)))}}};
  });
}
function getCartoons() { return window.CineMind.moviebox.cartoons().then(raw=>({status:true,data:{items:mbItems(raw),subjectList:mbItems(raw)}})); }
function filterMovies(options={}) { return window.CineMind.moviebox.filter(options).then(raw=>{const d=mbData(raw),items=mbItems(raw),total=Number(d.total??d.total_count??d.count??items.length);return {status:true,data:{...d,items:items,pager:{...(d.pager||{}),totalCount:total}}};}); }
function getSearchSuggestions(query,perPage) { return window.CineMind.moviebox.suggest(query||'').then(raw=>({status:true,data:{suggestions:mbItems(raw)}})); }
function getPopularSearches() { return Promise.resolve({status:true,data:{everyoneSearch:[]}}); }
function getHotMoviesSeries() { return getHomepage().then(r=>({status:true,data:r.data.hotMoviesSeries})); }
function getTrending(page,perPage) { return window.CineMind.moviebox.trending((page||0)+1,perPage||24).then(raw=>({status:true,data:{...mbData(raw),subjectList:mbItems(raw)}})); }
function getDetails(subjectId) {
  if (!subjectId) return Promise.reject(new Error('subjectId is required'));

  // Keep the details page on PakiDev, consistently with the rest of the
  // MovieBox catalogue. Fetch the title and season index together so neither
  // request waits for the other.
  return Promise.all([
    window.CineMind.moviebox.detail(subjectId),
    window.CineMind.moviebox.seasons(subjectId).catch(() => null)
  ]).then(async ([raw, seasonsRaw]) => {
    const d = mbData(raw);
    const rawSubject = d.subject || d.item || d.movie || d.series || d;
    const subject = window.CineMind.moviebox.normalizeItem(rawSubject);
    const seasonData = seasonsRaw ? mbData(seasonsRaw) : d;
    let seasons = Array.isArray(seasonData.seasons)
      ? seasonData.seasons
      : (Array.isArray(seasonData.items) ? seasonData.items
        : (Array.isArray(seasonData.list) ? seasonData.list : []));

    // Load episode lists concurrently, and preserve season data if one
    // particular episode request is unavailable.
    if (seasons.length) {
      seasons = await Promise.all(seasons.map(async (season, index) => {
        const number = Number(
          season.season_number ?? season.season ?? season.number ??
          season.se ?? (index + 1)
        );
        const embedded = Array.isArray(season.episodes) ||
          Array.isArray(season.episodeList) || Array.isArray(season.items);
        if (embedded) return season;
        try {
          const episodeRaw = await window.CineMind.moviebox.episodes(subjectId, number);
          const episodeData = mbData(episodeRaw);
          const episodes = mbItems(episodeRaw);
          return {
            ...season,
            season: number,
            episodes: episodes.length ? episodes
              : (Array.isArray(episodeData.episodes) ? episodeData.episodes : [])
          };
        } catch (_) {
          return { ...season, season: number };
        }
      }));
    }

    return { status: true, data: { ...d, subject, seasons } };
  });
}
function getDetailsFresh(subjectId) { return getDetails(subjectId); }
function getRecommendations(subjectId,page,perPage) { return window.CineMind.moviebox.similar(subjectId).then(raw=>({status:true,data:{...mbData(raw),items:mbItems(raw)}})); }

function buildMediaUrl(subjectId, detailPath, season, episode) {
  return buildUrl('media', {
    subjectId,
    detailPath,
    ...(season !== undefined && season !== null && season !== '' ? { season } : {}),
    ...(episode !== undefined && episode !== null && episode !== '' ? { episode } : {})
  });
}

function getMedia(subjectId, detailPath, season = 0, episode = 0) {
  if (!subjectId) return Promise.reject(new Error('subjectId is required'));
  // Playback is served by the documented ShowBox H5 media routes exposed
  // through /api/catalog?endpoint=media. Do not use the separate PakiDev
  // catalogue API for streams; request fresh URLs for every playback attempt.
  return request('media', {
    subjectId: String(subjectId),
    detailPath: detailPath || '',
    season: season ?? 0,
    episode: episode ?? 0
  }, { fresh: true });
}

function clearCache() { cache.clear(); }

window.CineMind = window.CineMind || {};
window.CineMind.api = {
  apiBase: function () { return '/api/catalog'; },
  apiKey: function () { return ''; },
  buildUrl,
  request,
  getHomepage,
  searchMovies,
  getSearchSuggestions,
  getCartoons,
  filterMovies,
  getPopularSearches,
  getHotMoviesSeries,
  getTrending,
  getDetails,
  getDetailsFresh,
  getRecommendations,
  getMedia,
  buildMediaUrl,
  prefetchTitle,
  clearCache
};
