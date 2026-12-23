// Browser-side MovieBox client. Requests go through /api/moviebox so the API key
// remains in Vercel Environment Variables and is never shipped to the browser.
(function () {
  const ROOT = '/api/moviebox';

  async function call(endpoint, params = {}) {
    const url = new URL(ROOT, window.location.origin);
    url.searchParams.set('endpoint', endpoint);
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
    });
    const response = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok === false) {
      throw new Error(data.error || data.message || `MovieBox request failed (${response.status})`);
    }
    return data;
  }

  const moviebox = {
    search: (q) => call('search', { q }),
    home: () => call('home'),
    trending: () => call('trending'),
    cartoons: () => call('cartoons', { action: 'cartoons' }),
    filter: (options = {}) => call('filter', options),
    detail: (subject_id) => call('detail', { subject_id }),
    seasons: (subject_id) => call('seasons', { subject_id }),
    episodes: (subject_id, season = 1) => call('episodes', { subject_id, season }),
    similar: (subject_id) => call('similar', { subject_id }),
    dubs: (subject_id) => call('dubs', { subject_id }),
    subtitles: (subject_id) => call('subtitles', { subject_id }),
    suggest: (q) => call('suggest', { q })
  };

  window.CineMind = window.CineMind || {};
  window.CineMind.moviebox = moviebox;
})();
