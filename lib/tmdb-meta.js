// Fichas de filmes e séries (IDs IMDb "tt…") a partir do TMDB, na língua escolhida: título, resumo,
// géneros, elenco, realização, trailer, imagens e, nas séries, temporadas e episódios. Os episódios usam
// o formato normal "tt…:temporada:episódio", por isso os addons de streams funcionam como sempre.
const API = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p';
const TIMEOUT = 8000;
const TTL = 6 * 3600 * 1000;
const CACHE = new Map();
const releaseDates = require('./release-dates');

async function tmdbGet(path, params, key) {
  const auth = key.length > 40 ? { Authorization: `Bearer ${key}` } : null;
  const query = new URLSearchParams({ ...params, ...(auth ? {} : { api_key: key }) });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const res = await fetch(`${API}${path}?${query}`, { headers: { Accept: 'application/json', ...(auth || {}) }, signal: controller.signal });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const year = (date) => (date ? String(date).slice(0, 4) : undefined);
const iso = (date) => (date ? new Date(`${date}T00:00:00Z`).toISOString() : undefined);

// A melhor imagem de uma lista do TMDB (a mais votada), por ordem de preferência de língua
// (`null` = imagem sem texto).
function best(list, langs) {
  for (const lang of langs) {
    const found = (list || []).filter((i) => (i.iso_639_1 || null) === lang).sort((a, b) => b.vote_average - a.vote_average || b.vote_count - a.vote_count);
    if (found.length) return found[0].file_path;
  }
  return null;
}

// Imagens ao estilo das plataformas de streaming: o logótipo do título (na língua escolhida, senão em
// inglês), o poster na língua escolhida e a imagem de fundo sem texto em resolução original.
function images(d, language) {
  const lang = language.slice(0, 2);
  const img = d.images || {};
  const logo = best(img.logos, [lang, 'en', null]);
  const poster = best(img.posters, [lang]) || d.poster_path;
  const background = best(img.backdrops, [null]) || d.backdrop_path;
  return {
    logo: logo ? `${IMG}/w500${logo.replace(/\.svg$/, '.png')}` : undefined,
    poster: poster ? `${IMG}/w780${poster}` : undefined,
    background: background ? `${IMG}/original${background}` : undefined,
  };
}

// Parâmetros comuns dos pedidos das fichas: créditos, vídeos e imagens nas línguas que interessam.
const detailParams = (language) => {
  const lang = language.slice(0, 2);
  return { language, append_to_response: 'credits,videos,images', include_video_language: `${lang},en`, include_image_language: `${lang},en,null` };
};

function common(d, imdb, type, language) {
  const crew = (d.credits && d.credits.crew) || [];
  const trailer = ((d.videos && d.videos.results) || []).find((v) => v.site === 'YouTube' && v.type === 'Trailer');
  return {
    id: imdb,
    type,
    name: d.title || d.name,
    ...images(d, language),
    posterShape: 'poster',
    description: d.overview || undefined,
    genres: (d.genres || []).map((g) => g.name),
    imdbRating: d.vote_average ? d.vote_average.toFixed(1) : undefined,
    cast: ((d.credits && d.credits.cast) || []).slice(0, 8).map((c) => c.name),
    director: crew.filter((c) => c.job === 'Director').map((c) => c.name).slice(0, 3),
    writer: crew.filter((c) => c.department === 'Writing').map((c) => c.name).slice(0, 3),
    country: (d.production_countries || []).map((c) => c.name).join(', ') || undefined,
    trailers: trailer ? [{ source: trailer.key, type: 'Trailer' }] : [],
    trailerStreams: trailer ? [{ ytId: trailer.key, title: trailer.name }] : [],
    links: [],
  };
}

async function movieMeta(tmdbId, imdb, language, key, region) {
  const params = detailParams(language);
  const d = await tmdbGet(`/movie/${tmdbId}`, { ...params, append_to_response: `${params.append_to_response},release_dates` }, key);
  if (!d) return null;
  return {
    ...common(d, imdb, 'movie', language),
    releaseInfo: year(d.release_date),
    released: iso(d.release_date),
    runtime: d.runtime ? `${d.runtime} min` : undefined,
    behaviorHints: { defaultVideoId: imdb, hasScheduledVideos: false },
    // As primeiras datas de cada tipo, seja em que país for (como nos catálogos).
    _dates: releaseDates.earliest(d.release_dates),
  };
}

// Datas de lançamento no início da descrição, só nos filmes que estreiam ou estrearam há menos de um ano
// (num filme antigo não interessam).
function addReleaseDates(result, language) {
  const dates = result._dates;
  delete result._dates;
  if (!dates) return;
  const recent = Date.now() - 365 * 86400000;
  if (![dates.cinema, dates.digital, dates.physical].some((d) => d && Date.parse(d) > recent)) return;
  const info = releaseDates.lines(dates, language);
  if (info.length) result.description = [info.join('\n'), result.description].filter(Boolean).join('\n\n');
  // A data também na linha da data (por baixo do título), como no cartão do catálogo. Com o
  // "enriquecimento TMDB" do Nuvio ligado, a descrição é trocada pela do TMDB e as datas de cima
  // perdiam-se; esta linha fica.
  const shortDate = releaseDates.short(dates, language);
  if (shortDate) result.releaseInfo = shortDate;
}

// Séries que ainda não estrearam: a data de estreia por baixo do título e no início da descrição, como no
// catálogo Brevemente (antes só aparecia o ano).
const upcoming = (date) => Boolean(date) && Date.parse(date) > Date.now();
function addPremiere(result, language) {
  if (!upcoming(result.released)) return;
  const date = result.released.slice(0, 10);
  result.releaseInfo = releaseDates.shortDay(date, language);
  result.description = [releaseDates.premiere(date, language), result.description].filter(Boolean).join('\n\n');
}

// Temporadas pedidas em grupos de 20 (o máximo do append_to_response), sem a temporada 0 (especiais).
async function seriesMeta(tmdbId, imdb, language, key) {
  const d = await tmdbGet(`/tv/${tmdbId}`, detailParams(language), key);
  if (!d) return null;
  const numbers = (d.seasons || []).map((s) => s.season_number).filter((n) => n > 0);
  const groups = [];
  for (let i = 0; i < numbers.length; i += 20) groups.push(numbers.slice(i, i + 20));
  const parts = await Promise.all(groups.map((g) => tmdbGet(`/tv/${tmdbId}`, { language, append_to_response: g.map((n) => `season/${n}`).join(',') }, key)));
  const videos = [];
  for (const part of parts) {
    for (const [k, season] of Object.entries(part || {})) {
      if (!k.startsWith('season/') || !season) continue;
      for (const ep of season.episodes || []) {
        videos.push({
          id: `${imdb}:${ep.season_number}:${ep.episode_number}`,
          title: ep.name || `Episódio ${ep.episode_number}`,
          season: ep.season_number,
          episode: ep.episode_number,
          // Sem data: nas séries por estrear fica sem data (com 1970, o episódio parecia já ter saído).
          released: iso(ep.air_date) || (upcoming(d.first_air_date) ? undefined : new Date(0).toISOString()),
          overview: ep.overview || undefined,
          thumbnail: ep.still_path ? `${IMG}/w300${ep.still_path}` : undefined,
        });
      }
    }
  }
  videos.sort((a, b) => a.season - b.season || a.episode - b.episode);
  const now = Date.now();
  return {
    ...common(d, imdb, 'series', language),
    releaseInfo: d.first_air_date ? `${year(d.first_air_date)}–${d.in_production ? '' : year(d.last_air_date) || ''}` : undefined,
    released: iso(d.first_air_date),
    runtime: d.episode_run_time && d.episode_run_time[0] ? `${d.episode_run_time[0]} min` : undefined,
    videos,
    behaviorHints: { defaultVideoId: null, hasScheduledVideos: videos.some((v) => Date.parse(v.released) > now) },
  };
}

// Ficha de um ID IMDb ("tt…"). `type` é o que a app pede (movie/series). Devolve null se o TMDB não o tiver.
async function meta(type, imdb, language, key, region) {
  if (!/^tt\d+$/.test(imdb) || !key || (type !== 'movie' && type !== 'series')) return null;
  const cacheKey = `${type}|${imdb}|${language}|${region || ''}`;
  const hit = CACHE.get(cacheKey);
  if (hit && Date.now() - hit.t < TTL) return hit.meta;
  const found = await tmdbGet(`/find/${imdb}`, { external_source: 'imdb_id', language }, key);
  if (!found) return null;
  const movie = (found.movie_results || [])[0];
  const tv = (found.tv_results || [])[0];
  let result = null;
  if (type === 'series' && tv) result = await seriesMeta(tv.id, imdb, language, key);
  else if (type === 'movie' && movie) result = await movieMeta(movie.id, imdb, language, key, region);
  else if (tv) result = await seriesMeta(tv.id, imdb, language, key);
  else if (movie) result = await movieMeta(movie.id, imdb, language, key, region);
  // Sem resumo na língua escolhida, ou com o nome noutra escrita (tâmil, chinês…): usa o inglês.
  const noLatin = (text) => Boolean(text) && !/[A-Za-zÀ-ɏ]/.test(text);
  if (result && (!result.description || noLatin(result.name)) && !language.startsWith('en')) {
    const isTv = result.type === 'series' && tv;
    const en = await tmdbGet(`/${isTv ? 'tv' : 'movie'}/${isTv ? tv.id : (movie || tv).id}`, { language: 'en-US' }, key);
    if (en && en.overview && !result.description) result.description = en.overview;
    const enName = en && (en.title || en.name);
    if (noLatin(result.name) && enName && !noLatin(enName)) result.name = enName;
  }
  if (result && result.type === 'movie') addReleaseDates(result, language);
  if (result && result.type === 'series') addPremiere(result, language);
  if (result) {
    if (CACHE.size > 3000) CACHE.clear();
    CACHE.set(cacheKey, { t: Date.now(), meta: result });
  }
  return result;
}

module.exports = { meta };
