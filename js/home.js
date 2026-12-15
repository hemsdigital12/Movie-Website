var api = window.CineMind && window.CineMind.api;
var utils = window.CineMind && window.CineMind.utils;
var components = window.CineMind && window.CineMind.components;
var cfg = window.CineMind && window.CineMind.config;

var heroTimer = null;

function hasHomeContent(data) {
  if (!data) return false;
  const hot = data.hotMoviesSeries || {};
  return !!((hot.movie && hot.movie.length) || (hot.series && hot.series.length) ||
    (data.trending && data.trending.subjectList && data.trending.subjectList.length) ||
    (data.homeList && data.homeList.length) || (data.topPickList && data.topPickList.length) ||
    (data.operatingList && data.operatingList.length));
}

async function initHome() {
  const heroContainer = document.getElementById('hero-container');
  const sectionsContainer = document.getElementById('sections-container');
  if (!heroContainer || !sectionsContainer) return;

  // The settings file loads alongside; drawing the page never waits for it.
  const configReady = Promise.resolve(cfg.loadConfig()).catch(() => {});

  // The page already ships with placeholder rows. Only draw them again after an error/retry.
  if (!sectionsContainer.querySelector('.cs-skeleton')) {
    heroContainer.innerHTML = components.skeletonHero();
    sectionsContainer.innerHTML = components.skeletonRows();
  }

  let rendered = false;
  try {
    // Cached movies come back at once (and refresh quietly in the background).
    const homepageResponse = await api.getHomepage();
    const homepageData = homepageResponse?.data || {};

    // Draw what we have right away; fill in any missing rows afterwards.
    if (hasHomeContent(homepageData)) {
      renderHomepage(homepageData);
      rendered = true;
    }

    const needsHot = !homepageData.hotMoviesSeries?.movie?.length || !homepageData.hotMoviesSeries?.series?.length;
    const needsTrending = !homepageData.trending?.subjectList?.length;

    if (needsHot || needsTrending) {
      await configReady;
      const [hotResult, trendingResult] = await Promise.all([
        needsHot ? api.getHotMoviesSeries().catch(() => ({ data: {} })) : Promise.resolve({ data: {} }),
        needsTrending ? api.getTrending(0, 18).catch(() => ({ data: {} })) : Promise.resolve({ data: {} })
      ]);

      const hotData = hotResult?.data || {};
      const trendingData = trendingResult?.data || {};
      const mergedData = {
        ...homepageData,
        hotMoviesSeries: {
          movie: homepageData.hotMoviesSeries?.movie?.length ? homepageData.hotMoviesSeries.movie : (hotData.movie || []),
          series: homepageData.hotMoviesSeries?.series?.length ? homepageData.hotMoviesSeries.series : (hotData.tv || hotData.series || [])
        },
        trending: {
          subjectList: homepageData.trending?.subjectList?.length ? homepageData.trending.subjectList : (trendingData.subjectList || [])
        }
      };

      const gotMore = mergedData.hotMoviesSeries.movie.length !== (homepageData.hotMoviesSeries?.movie?.length || 0) ||
        mergedData.hotMoviesSeries.series.length !== (homepageData.hotMoviesSeries?.series?.length || 0) ||
        mergedData.trending.subjectList.length !== (homepageData.trending?.subjectList?.length || 0);
      if (hasHomeContent(mergedData) && (!rendered || gotMore)) {
        renderHomepage(mergedData);
        rendered = true;
      }
    }

    if (!rendered) {
      throw new Error('No movie data is available right now. Please try again later.');
    }
  } catch (err) {
    console.error('Homepage error:', err);
    if (!rendered) {
      heroContainer.innerHTML = components.errorState(err.message, initHome);
      sectionsContainer.innerHTML = '';
    }
  }
}

function renderHomepage(data) {
  const heroContainer = document.getElementById('hero-container');
  const sectionsContainer = document.getElementById('sections-container');
  if (!heroContainer || !sectionsContainer) return;

  clearInterval(heroTimer);
  heroContainer.innerHTML = '';
  sectionsContainer.innerHTML = '';

  const banner = data.banner;
  const operatingList = data.operatingList || [];
  const hotMoviesSeries = data.hotMoviesSeries;
  const trending = data.trending;
  const topPickList = data.topPickList || [];
  const homeList = data.homeList || [];

  const bannerItems = (banner && banner.items && banner.items.length > 0)
    ? banner.items
    : (operatingList.length > 0 && operatingList[0].banner && operatingList[0].banner.items
      ? operatingList[0].banner.items
      : []);

  if (bannerItems.length > 0) {
    // Start fetching the first big picture before the page is even built.
    const firstBackdrop = utils.getBackdrop(bannerItems[0]) || utils.getPoster(bannerItems[0]);
    if (firstBackdrop) { const img = new Image(); img.decoding = 'async'; img.src = utils.imageUrl(firstBackdrop, ''); }
    heroContainer.innerHTML = components.heroCarousel(bannerItems);
    initHeroCarousel();
  }

  // Rows near the top load their posters straight away; the rest load as you scroll.
  let rowIndex = 0;
  const seen = new Set();
  const addRow = (title, items, id) => {
    if (!items || items.length === 0 || seen.has(title)) return;
    seen.add(title);
    sectionsContainer.insertAdjacentHTML('beforeend', components.carouselSection(title, items, {
      id,
      eagerCount: rowIndex < 4 ? 7 : 0,
      priority: rowIndex === 0
    }));
    rowIndex++;
  };
  const slug = title => `section-${String(title).replace(/\s+/g, '-').toLowerCase()}`;

  if (hotMoviesSeries && hotMoviesSeries.movie) addRow('Hot Movies', hotMoviesSeries.movie, 'hot-movies');
  if (hotMoviesSeries && hotMoviesSeries.series) addRow('Hot Series', hotMoviesSeries.series, 'hot-series');
  if (trending && trending.subjectList) addRow('Trending Now', trending.subjectList, 'trending');

  operatingList.forEach((section, index) => {
    if (index === 0 && section.type === 'BANNER') return;
    const items = section.banner && section.banner.items && section.banner.items.length > 0
      ? section.banner.items
      : (section.subjects || []);
    const title = section.title || section.name || 'Featured';
    addRow(title, items, slug(title));
  });

  homeList.forEach(section => {
    const items = section.subjects || section.items || section.data || [];
    const title = section.title || section.name || 'Featured';
    addRow(title, items, slug(title));
  });

  topPickList.forEach(section => {
    const items = section.subjects || section.items || section.data || [];
    const title = section.title || section.name || 'Top Picks';
    addRow(title, items, slug(title));
  });

  initCarousels();
}

function hydrateHeroSlide(slide) {
  if (!slide) return;
  const backdrop = slide.querySelector('.cs-hero-backdrop[data-bg]');
  if (!backdrop) return;
  backdrop.style.backgroundImage = 'url(' + JSON.stringify(backdrop.getAttribute('data-bg')) + ')';
  backdrop.removeAttribute('data-bg');
}

function initHeroCarousel() {
  const slides = document.querySelectorAll('.cs-hero-slide');
  const dotsContainer = document.getElementById('hero-dots');
  if (slides.length === 0) return;

  let current = 0;

  function showSlide(index) {
    slides.forEach(s => s.classList.remove('active'));
    const dots = document.querySelectorAll('.cs-hero-dot');
    if (dotsContainer) {
      dots.forEach(d => d.classList.remove('active'));
      if (dots[index]) dots[index].classList.add('active');
    }
    // Later slides only download their picture when they are about to be shown.
    hydrateHeroSlide(slides[index]);
    hydrateHeroSlide(slides[(index + 1) % slides.length]);
    if (slides[index]) slides[index].classList.add('active');
    current = index;
  }

  if (dotsContainer) {
    dotsContainer.innerHTML = '';
    slides.forEach((_, i) => {
      const dot = document.createElement('button');
      dot.className = `cs-hero-dot ${i === 0 ? 'active' : ''}`;
      dot.setAttribute('aria-label', `Slide ${i + 1}`);
      dot.addEventListener('click', () => {
        showSlide(i);
        resetAutoPlay();
      });
      dotsContainer.appendChild(dot);
    });
  }

  function nextSlide() {
    showSlide((current + 1) % slides.length);
  }

  function autoPlay() {
    clearInterval(heroTimer);
    heroTimer = setInterval(nextSlide, 5000);
  }

  function resetAutoPlay() {
    autoPlay();
  }

  // Get the second picture ready once the first rows have had their turn.
  setTimeout(() => hydrateHeroSlide(slides[1]), 1500);
  autoPlay();
}

function initCarousels() {
  document.querySelectorAll('.cs-carousel').forEach(carousel => {
    const track = carousel.querySelector('.cs-carousel-track');
    if (!track) return;
    const prevBtn = carousel.parentElement.querySelector('.cs-carousel-prev');
    const nextBtn = carousel.parentElement.querySelector('.cs-carousel-next');

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        track.scrollBy({ left: -track.clientWidth * 0.7, behavior: 'smooth' });
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        track.scrollBy({ left: track.clientWidth * 0.7, behavior: 'smooth' });
      });
    }

    track.addEventListener('scroll', () => {
      if (prevBtn) prevBtn.style.opacity = track.scrollLeft <= 10 ? '0.5' : '1';
      if (nextBtn) nextBtn.style.opacity = track.scrollLeft + track.clientWidth >= track.scrollWidth - 10 ? '0.5' : '1';
    });

    if (prevBtn) prevBtn.style.opacity = '0.5';
    if (nextBtn) nextBtn.style.opacity = track.scrollLeft + track.clientWidth >= track.scrollWidth - 10 ? '0.5' : '1';
  });
}

document.addEventListener('DOMContentLoaded', initHome);
