// What the pages use to read the catalogue. Requests go through js/moviebox-api.js.

// Pages still call this on hover. It does nothing, to save the API's 100 requests a minute.
function prefetchTitle() {}

function mbData(raw) { return window.CineMind.moviebox.unwrap(raw) || {}; }
function mbItems(raw) { return window.CineMind.moviebox.itemsFrom(raw); }
function getHomepage() {
  return Promise.all([window.CineMind.moviebox.home(),window.CineMind.moviebox.trending(1,24).catch(()=>null)]).then(([raw,trendingRaw])=>{
    const d=mbData(raw),homeItems=mbItems(raw),trendingItems=trendingRaw?mbItems(trendingRaw):[];
    const items=homeItems.length?homeItems:trendingItems;
    const banners=Array.isArray(d.banners)?d.banners:(Array.isArray(d.banner)?d.banner:(Array.isArray(d.banner?.items)?d.banner.items:[]));
    const sections=Array.isArray(d.sections)?d.sections:(Array.isArray(d.categories)?d.categories:(Array.isArray(d.items)?d.items:[]));
    // The API's banner section arrives empty, so feature five popular movies instead.
    if(!banners.length){const popular=sections.find(s=>s.title==='Popular Movie');if(popular)banners.push(...mbItems(popular).filter(x=>x.cover).slice(0,5));}
    const movie=items.filter(x=>Number(x.subjectType)===1),series=items.filter(x=>Number(x.subjectType)===2);
    return {status:true,data:{...d,banner:{items:banners.map(x=>window.CineMind.moviebox.normalizeItem(x))},hotMoviesSeries:{movie:movie,series:series},trending:{subjectList:trendingItems.length?trendingItems:items},homeList:sections.map(s=>({...s,subjects:mbItems(s)}))}};
  });
}
function searchMovies(query,page,perPage,subjectType) {
  return window.CineMind.moviebox.search(query||'',page||1,perPage||24,subjectType||'ALL').then(raw=>{
    const d=mbData(raw),items=mbItems(raw),total=Number(d.total??d.total_count??d.totalResults??d.count??items.length);
    return {status:true,data:{...d,items:items,subjectList:items,pager:{...(d.pager||{}),totalCount:total,totalPages:Number(d.totalPages||Math.ceil(total/(d.perPage||perPage||24)))}}};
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

  // Fetch the primary title record first. Do not block the visible details
  // page on separate season/episode endpoints: those requests can be slow
  // and are not needed to render a movie's title, artwork or description.
  return window.CineMind.moviebox.detail(subjectId).then(raw => {
    const d = mbData(raw);
    const rawSubject =
      d.subject || d.item || d.movie || d.series ||
      d.subjectInfo || d.subject_info || d.movieInfo ||
      d.movie_info || d.detail || d;
    const subject = window.CineMind.moviebox.normalizeItem(rawSubject);

    // Use season data only when it is already embedded in the detail response.
    const resource = d.resource && typeof d.resource === 'object' ? d.resource : {};
    const seasons = Array.isArray(d.seasons) ? d.seasons
      : (Array.isArray(resource.seasons) ? resource.seasons
        : (Array.isArray(subject.seasons) ? subject.seasons : []));

    // The page groups credits by number: 1 cast, 2 director, 3 writer.
    if (Array.isArray(subject.stars)) subject.stars = subject.stars.map(s => ({ ...s, staffType: s.role === 'Director' ? 2 : s.role === 'Writer' ? 3 : 1 }));

    return { status: true, data: { ...d, subject, seasons, stars: subject.stars || d.stars } };
  });
}
function getDetailsFresh(subjectId) { return getDetails(subjectId); }
function getRecommendations(subjectId,page,perPage) { return window.CineMind.moviebox.similar(subjectId).then(raw=>({status:true,data:{...mbData(raw),items:mbItems(raw)}})); }

async function getMedia(subjectId, detailPath, season, episode, language) {
  if (!subjectId) throw new Error('A MovieBox subject ID is required for playback.');
  const mb = window.CineMind.moviebox;
  const requests = await Promise.allSettled([
    mb.stream(subjectId, season, episode, language),
    mb.download(subjectId, season, episode, language),
    mb.subtitles(subjectId)
  ]);
  const value = (index) => requests[index].status === 'fulfilled' ? mb.unwrap(requests[index].value) : null;
  const stream = value(0);
  const downloads = value(1);
  const subtitles = value(2);
  if (!stream) {
    const reason = requests[0].status === 'rejected' ? requests[0].reason : null;
    throw new Error(reason?.message || 'MovieBox did not return a playable stream for this title or episode.');
  }
  return {
    stream: stream,
    streams: stream?.streams || stream?.stream || stream?.urls || stream?.data?.streams || stream?.data?.stream || [],
    downloads: downloads?.downloads || downloads?.download || downloads?.urls || downloads?.data?.downloads || downloads?.data?.download || downloads || [],
    subtitles: (() => {
      const raw = subtitles?.subtitles || subtitles?.subtitleList || subtitles?.tracks || subtitles?.captions || subtitles?.data?.subtitles || subtitles?.data?.tracks || subtitles || [];
      const list = Array.isArray(raw) ? raw : (raw ? [raw] : []);
      return list.map((track, index) => typeof track === 'string'
        ? { url: track, language: 'und', label: 'Subtitle ' + (index + 1) }
        : track);
    })()
  };
}

window.CineMind = window.CineMind || {};
window.CineMind.api = {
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
  prefetchTitle
};
