// Addon "Especial da Época" para Stremio e Nuvio. Sem dependências: server.js (Node), api/index.js
// (Vercel) e worker.mjs (Cloudflare Workers) usam o requestHandler daqui.
const engine = require('./lib/engine');
const { GENRES, LANGS, strings, resolveLang } = require('./lib/i18n');
const { secondsToMidnight } = require('./lib/dates');
const { rotate } = require('./lib/rotation');
const { renderConfigurePage, renderCalendarPage, LOGO_SVG } = require('./lib/pages');

const VERSION = '1.1.0';
const PAGE_SIZE = 100;
const CURRENT_ID = 'especial-epoca';
const ALL_ID = 'epocas';
const POSTER_URL = 'https://images.metahub.space/poster/medium/{id}/img';
const ORDERS = ['rec', 'popular', 'rating', 'recent', 'classic'];

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Private-Network': 'true',
};

function safeDecode(raw) {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

// Configuração no caminho: /pais=pt|lingua=pt|familia=1|ordem=rec|sem=namorados,sexta-13/manifest.json
//   pais    mundo (defeito) | pt | br | es | fr | it | de | gb | us | mx
//   lingua  auto (defeito: a da app, senão a do país) | pt | en | es | fr | it | de
//   idade   idade máxima: 6 | 12 | 16 (sem nada: sem restrição). "familia=1" ainda vale como idade=12.
//   ordem   rec (defeito) | popular | rating | recent | classic
//   sem     épocas desligadas
function parseConfig(raw) {
  const config = { country: 'mundo', lang: 'auto', age: 0, order: 'rec', off: [] };
  if (!raw) return config;
  for (const pair of safeDecode(raw).split('|')) {
    const [key, ...rest] = pair.split('=');
    const val = rest.join('=').trim().toLowerCase();
    if (key === 'pais' && engine.COUNTRIES[val]) config.country = val;
    else if (key === 'lingua' && (val === 'auto' || LANGS.includes(val))) config.lang = val;
    else if (key === 'idade' && ['6', '12', '16'].includes(val)) config.age = Number(val);
    else if (key === 'familia' && val === '1' && !config.age) config.age = 12;
    else if (key === 'ordem' && ORDERS.includes(val)) config.order = val;
    else if (key === 'sem') config.off = val.split(',').map((s) => s.trim()).filter((s) => engine.SEASON_BY_ID.has(s));
  }
  return config;
}

const genreLabel = (genre, lang) => genre.names[lang] || genre.names.en;
const seasonLabel = (id, config, lang) => `${engine.SEASON_BY_ID.get(id).emoji} ${engine.seasonName(id, config.country, lang)}`;

// O filtro chega com o nome na língua do manifest; aceita-se o de qualquer língua.
function genreFromLabel(type, label) {
  if (!label) return null;
  return GENRES[type].find((g) => Object.values(g.names).includes(label)) || null;
}

function seasonFromLabel(config, label) {
  if (!label) return null;
  return engine.countrySeasons(config).find((id) => LANGS.some((lang) => seasonLabel(id, config, lang) === label || engine.seasonName(id, config.country, lang) === label)) || null;
}

function getManifest(config, lang, origin) {
  const text = strings(lang);
  const catalogs = [];
  for (const type of ['movie', 'series']) {
    const genres = GENRES[type].map((g) => genreLabel(g, lang));
    catalogs.push({
      type,
      id: CURRENT_ID,
      name: text.current,
      genres,
      extra: [
        { name: 'genre', options: genres, isRequired: false },
        { name: 'skip', isRequired: false },
      ],
      extraSupported: ['genre', 'skip'],
    });
  }
  for (const type of ['movie', 'series']) {
    // Só as épocas que têm títulos deste tipo.
    const options = engine.countrySeasons(config).filter((id) => engine.hasContent(id, type, config)).map((id) => seasonLabel(id, config, lang));
    if (!options.length) continue;
    catalogs.push({
      type,
      id: ALL_ID,
      name: text.all,
      genres: options,
      extra: [
        { name: 'genre', options, isRequired: true },
        { name: 'skip', isRequired: false },
      ],
      extraSupported: ['genre', 'skip'],
      extraRequired: ['genre'],
    });
  }
  return {
    id: 'pt.especial-da-epoca',
    version: VERSION,
    name: text.addonName,
    description: text.addonDescription,
    logo: `${origin}/logo.svg`,
    resources: ['catalog'],
    types: ['movie', 'series'],
    idPrefixes: ['tt'],
    catalogs,
    behaviorHints: { configurable: true, configurationRequired: false },
  };
}

function toMeta(id, it, config) {
  const country = engine.getCountry(config.country);
  const region = country.region;
  const lang = LANGS.includes(config.lang) ? config.lang : country.lang;
  // Poster do TMDB na língua escolhida, senão o principal; sem TMDB, o do serviço de imagens do Cinemeta.
  const tmdbPoster = (it.pl && it.pl[lang]) || it.pp;
  return {
    id,
    type: it.t,
    name: (region && it.l && it.l[region]) || it.n,
    poster: tmdbPoster ? `https://image.tmdb.org/t/p/w342${tmdbPoster}` : POSTER_URL.replace('{id}', id),
    posterShape: 'poster',
    releaseInfo: it.y ? String(it.y) : undefined,
    genres: it.g,
    imdbRating: it.r ? String(it.r) : undefined,
  };
}

const allSeasonsInOrder = (config, type) =>
  engine
    .upcoming(config)
    .map((o) => o.id)
    .filter((id) => engine.hasContent(id, type, config));

function catalogMetas(catalogId, type, extra, config) {
  if (type !== 'movie' && type !== 'series') return null;
  const skip = Math.max(0, parseInt(extra.skip, 10) || 0);
  let seasonIds;
  let genre = null;
  if (catalogId === CURRENT_ID) {
    seasonIds = engine.currentSeasons(config, type);
    genre = genreFromLabel(type, extra.genre);
  } else if (catalogId === ALL_ID) {
    const seasonId = seasonFromLabel(config, extra.genre);
    // Sem época escolhida ("Todos os géneros" no Nuvio): todas as épocas, primeiro as ativas e depois
    // as seguintes pela ordem do calendário.
    seasonIds = seasonId ? [seasonId] : allSeasonsInOrder(config, type);
  } else {
    return null;
  }
  const entries = engine.catalogEntries({ seasonIds, type, config, genre });
  // Fila do ecrã inicial (Especial da Época sem género): 10 títulos que mudam todos os dias.
  if (catalogId === CURRENT_ID && !genre) {
    const day = engine.localToday(config).toISOString().slice(0, 10);
    const name = `epocas|${type}|${config.country}|${seasonIds.join(',')}`;
    return rotate(entries, { name, day, skip, pool: PAGE_SIZE, pageSize: PAGE_SIZE }).map((e) => toMeta(e.id, e.it, config));
  }
  return entries.slice(skip, skip + PAGE_SIZE).map((e) => toMeta(e.id, e.it, config));
}

// ---- HTTP ----
const DATE_FORMATS = new Map();
function formatDate(date, lang, withYear = false) {
  const key = `${lang}|${withYear}`;
  if (!DATE_FORMATS.has(key)) {
    DATE_FORMATS.set(key, new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' }));
  }
  return DATE_FORMATS.get(key).format(date);
}

function send(res, status, body, contentType, cacheSeconds, extraHeaders = {}) {
  res.writeHead(status, {
    ...CORS,
    'Content-Type': contentType,
    'Cache-Control': cacheSeconds ? `public, max-age=${cacheSeconds}` : 'no-cache',
    ...extraHeaders,
  });
  res.end(body);
}

const sendJson = (res, data, cacheSeconds, extraHeaders) => send(res, 200, JSON.stringify(data), 'application/json; charset=utf-8', cacheSeconds, extraHeaders);
const notFound = (res) => send(res, 404, JSON.stringify({ err: 'Not found' }), 'application/json; charset=utf-8', 0);

function originFromRequest(req) {
  const host = req.headers.host || 'localhost';
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' ? 'https' : 'http';
  return `${proto}://${host}`;
}

// A cache dos catálogos acaba, no máximo, à meia-noite do país: a época muda no próprio dia.
function catalogCache(config) {
  return Math.min(6 * 3600, secondsToMidnight(engine.getCountry(config.country).tz));
}

function parseExtra(rawSegment) {
  const extra = {};
  if (!rawSegment) return extra;
  for (const [key, value] of new URLSearchParams(rawSegment)) extra[key] = value;
  return extra;
}

// O manifest só muda com a configuração, a língua e o endereço: guarda-se em memória.
const MANIFEST_CACHE = new Map();
function cachedManifest(rawConfig, config, lang, origin) {
  const key = `${rawConfig || ''}|${lang}|${origin}`;
  if (!MANIFEST_CACHE.has(key)) {
    if (MANIFEST_CACHE.size > 200) MANIFEST_CACHE.clear();
    MANIFEST_CACHE.set(key, JSON.stringify(getManifest(config, lang, origin)));
  }
  return MANIFEST_CACHE.get(key);
}

const LOG_REQUESTS = typeof process !== 'undefined' && Boolean(process.env) && !process.env.VERCEL && !process.env.QUIET;
const ROOTS = ['manifest.json', 'catalog', 'configure', 'calendario', 'logo.svg'];

function requestHandler(req, res) {
  if (LOG_REQUESTS) console.log(`[Época] ${req.method} ${req.url}`);
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    return res.end();
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return notFound(res);

  let segments = (req.url || '/').split('?')[0].split('/').filter(Boolean);
  const origin = originFromRequest(req);

  if (segments.length === 1 && segments[0] === 'logo.svg') return send(res, 200, LOGO_SVG, 'image/svg+xml', 7 * 86400);

  let rawConfig = null;
  if (segments.length && !ROOTS.includes(segments[0])) {
    rawConfig = segments[0];
    segments = segments.slice(1);
  }
  const config = parseConfig(rawConfig);
  const country = engine.getCountry(config.country);
  const lang = resolveLang(config, country, req.headers['accept-language']);

  if (segments.length === 0 || (segments.length === 1 && segments[0] === 'configure')) {
    const html = renderConfigurePage({ origin, config, lang, engine, rawConfig, acceptLanguage: req.headers['accept-language'], formatDate });
    return send(res, 200, html, 'text/html; charset=utf-8', 0);
  }

  if (segments.length === 1 && segments[0] === 'calendario') {
    return send(res, 200, renderCalendarPage({ config, lang, engine, formatDate, text: strings(lang) }), 'text/html; charset=utf-8', 0);
  }

  if (segments.length === 1 && segments[0] === 'manifest.json') {
    return send(res, 200, cachedManifest(rawConfig, config, lang, origin), 'application/json; charset=utf-8', 3600, { Vary: 'Accept-Language' });
  }

  // /catalog/<tipo>/<id>.json ou /catalog/<tipo>/<id>/<extra>.json
  if (segments[0] === 'catalog' && (segments.length === 3 || segments.length === 4)) {
    const last = segments[segments.length - 1];
    if (!last.endsWith('.json')) return notFound(res);
    const catalogId = safeDecode(segments.length === 3 ? last.slice(0, -5) : segments[2]);
    const extra = segments.length === 4 ? parseExtra(last.slice(0, -5)) : {};
    const metas = catalogMetas(catalogId, segments[1], extra, config);
    if (!metas) return notFound(res);
    const cache = catalogCache(config);
    return sendJson(res, { metas, cacheMaxAge: cache, staleRevalidate: 3600 }, cache, { Vary: 'Accept-Language' });
  }

  return notFound(res);
}

module.exports = { requestHandler, getManifest, parseConfig, catalogMetas, formatDate };
