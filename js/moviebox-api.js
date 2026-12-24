// Browser client for the PakiDev MovieBox API. The API key stays in Vercel.
(function () {
  const ROOT = '/api/moviebox';
  const unwrap = function(v) { let x=v; for(let i=0;i<3;i++){if(x&&typeof x==='object'&&!Array.isArray(x)&&x.data!==undefined)x=x.data;else break;} return x; };
  const firstArray = function(obj,keys){for(const k of keys)if(Array.isArray(obj&&obj[k]))return obj[k];return [];};
  const normalizeItem = function(item) {
    if(!item||typeof item!=='object')return item;
    const id=item.subject_id??item.subjectId??item.subjectID??item.id??item.movie_id??item.content_id;
    const poster=item.poster??item.poster_url??item.posterUrl??item.cover??item.cover_url??item.image??item.thumbnail;
    const backdrop=item.backdrop??item.backdrop_url??item.backdropUrl??item.banner??item.background??poster;
    const type=item.subjectType??item.subject_type??item.type??item.content_type;
    return {...item,...(id!=null?{id:String(id),subjectId:String(id),subject_id:String(id)}:{}),
      ...(poster?{poster:poster,cover:poster}:{}),...(backdrop?{backdrop:backdrop,image:backdrop}:{}),
      ...(type!=null?{subjectType:typeof type==='string'?(/series|tv|show/i.test(type)?2:(/movie|film/i.test(type)?1:(type==='2'?2:(type==='1'?1:type)))):type}:{}),
      title:item.title??item.name??item.original_title??item.originalTitle??'Untitled'};
  };
  const itemsFrom = function(raw) {
    const d=unwrap(raw);
    if(Array.isArray(d))return d.map(normalizeItem);
    return firstArray(d,['items','results','list','subjects','subjectList','movies','series','contents','records','episodes','suggestions','suggest','similar','everyoneSearch','movie','tv']).map(normalizeItem).filter(x=>![4,5,6,9].includes(Number(x&&x.subjectType))); // no music, education, sports or unlabelled clips
  };
  async function call(endpoint,params={}) {
    const url=new URL(ROOT,window.location.origin);url.searchParams.set('endpoint',endpoint);
    Object.entries(params).forEach(([k,v])=>{if(v!==undefined&&v!==null&&v!=='')url.searchParams.set(k,String(v));});
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response=await fetch(url.toString(),{headers:{Accept:'application/json'},signal:controller.signal});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||data.ok===false||data.status===false)throw new Error(data.error||data.message||('MovieBox request failed ('+response.status+')'));
      return data;
    } catch (error) {
      if (error && error.name === 'AbortError') throw new Error('Movie details request timed out. Please try again.');
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
  const moviebox={
    call:call,unwrap:unwrap,itemsFrom:itemsFrom,normalizeItem:normalizeItem,
    search:(q,page=1,perPage=24,subjectType='ALL')=>call('search',{q,page,perPage,subjectType,type:subjectType==='MOVIE'?1:(subjectType==='SERIES'?2:0)}),
    home:()=>call('home'),trending:(page=1,perPage=24)=>call('trending',{page,perPage}),
    cartoons:()=>call('cartoons'),filter:(options={})=>call('filter',options),
    detail:(subject_id)=>call('detail',{subject_id}),seasons:(subject_id)=>call('seasons',{subject_id}),
    episodes:(subject_id,season=1)=>call('episodes',{subject_id,season}),
    similar:(subject_id)=>call('similar',{subject_id}),suggest:(q)=>call('suggest',{q}),
    stream:(subject_id,season,episode,language)=>call('stream',{subject_id,season,episode,language}),
    download:(subject_id,season,episode,language,resolution)=>call('download',{subject_id,season,episode,language,resolution}),
    dubs:(subject_id)=>call('dubs',{subject_id}),
    subtitles:(subject_id)=>call('subtitles',{subject_id})
  };
  window.CineMind=window.CineMind||{};window.CineMind.moviebox=moviebox;
})();
