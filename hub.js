// Addon central: junta num só addon os módulos
//   - epocas     Especial da Época (index.js)
//   - tmdb       catálogos Popular, Em Tendência, Mais Bem Avaliados, Por Ano e Por Língua (lib/tmdb-catalogs.js)
//   - sagas      Sagas e Coleções (modules/sagas, copiado por `npm run sync`)
//   - wrestling  Wrestling & UFC (modules/wrestling, copiado por `npm run sync`)
// O manifest junta os catálogos de todos os módulos ligados; cada pedido de catálogo vai para o módulo
// que o declarou, com a configuração própria desse módulo. As fichas e os streams são do Wrestling.
const epocas = require('./index');
const tmdbCatalogs = require('./lib/tmdb-catalogs');
const tmdbMeta = require('./lib/tmdb-meta');
const { LANGS } = require('./lib/i18n');
const engine = require('./lib/engine');
const { renderHubPage } = require('./lib/hub-page');
const { LOGO_SVG } = require('./lib/pages');

const sagas = require('./modules/sagas');
const wrestling = require('./modules/wrestling');
const wrestlingCatalogs = require('./modules/wrestling/lib/catalogs');
const sagaViews = require('./modules/sagas/lib/views');

const VERSION = '2.1.0';
const ADDON_NAME = 'Mix de Catálogos';
const MODULES = ['epocas', 'tmdb', 'sagas', 'wrestling'];
const AGES = [0, 6, 12, 16];
const TMDB_REGIONS = { pt: 'pt-PT', br: 'pt-BR', es: 'es-ES', mx: 'es-MX', fr: 'fr-FR', it: 'it-IT', de: 'de-DE', gb: 'en-GB', us: 'en-US' };
const LANG_REGIONS = { pt: 'pt-PT', en: 'en-US', es: 'es-ES', fr: 'fr-FR', it: 'it-IT', de: 'de-DE' };

// O separador próprio do Wrestling ("Fight" dentro do módulo) aparece com este nome, na língua escolhida.
const FIGHT_TYPE = wrestlingCatalogs.FIGHT_TYPE;
const FIGHT_NAMES = { pt: 'Desporto de Luta', en: 'Combat Sports', es: 'Deportes de Combate', fr: 'Sports de Combat', it: 'Sport da Combattimento', de: 'Kampfsport' };
const fightName = (lang) => FIGHT_NAMES[lang] || FIGHT_NAMES.en;
const isFightName = (type) => type === FIGHT_TYPE || Object.values(FIGHT_NAMES).includes(type);

const DESCRIPTIONS = {
  pt: 'Especial da Época, Popular, Em Tendência, Mais Bem Avaliados, Por Ano, Por Língua, Sagas e Coleções e Desporto de Luta, num só addon.',
  en: 'Seasonal Specials, Popular, Trending, Top Rated, By Year, By Language, Sagas & Collections and Combat Sports, in one addon.',
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Private-Network': 'true',
};

// ---- Configuração ----
// Um só segmento no endereço: JSON em base64url.
//   l  língua (pt, en, es, fr, it, de)       k  chave do TMDB
//   a  idade máxima (0 = sem restrição, 6, 12, 16)
//   m  módulos ligados                       e  { p país, o ordem, s épocas desligadas }
//   t  { c catálogos TMDB }                  s  { h sagas no ecrã inicial }
//   w  { c catálogos de wrestling, l "fight" (separador próprio) | "classic" (Filmes e Séries),
//        h catálogos de wrestling também no ecrã inicial }
function defaultConfig() {
  return {
    l: 'pt',
    k: '',
    a: 0,
    m: [...MODULES],
    e: { p: 'mundo', o: 'rec', s: [] },
    t: { c: [...tmdbCatalogs.KINDS] },
    s: { h: [] },
    w: { c: wrestlingCatalogs.defaultTokens(), l: 'fight', h: [] },
  };
}

// Língua da app (Accept-Language), para quem instala sem configurar.
function appLang(acceptLanguage) {
  return (
    String(acceptLanguage || '')
      .split(',')
      .map((p) => p.trim().slice(0, 2).toLowerCase())
      .find((code) => LANGS.includes(code)) || 'pt'
  );
}

function decodeConfig(raw, acceptLanguage) {
  const config = defaultConfig();
  if (!raw) {
    config.l = appLang(acceptLanguage);
    return config;
  }
  try {
    const text = Buffer.from(String(raw).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    const json = JSON.parse(text);
    if (LANGS.includes(json.l)) config.l = json.l;
    if (typeof json.k === 'string') config.k = json.k.trim();
    if (AGES.includes(Number(json.a))) config.a = Number(json.a);
    if (Array.isArray(json.m)) config.m = MODULES.filter((m) => json.m.includes(m));
    if (json.e && typeof json.e === 'object') config.e = { ...config.e, ...json.e };
    // Configurações antigas: "Modo Família" = até 12 anos.
    if (!config.a && json.e && json.e.f) config.a = 12;
    if (json.t && Array.isArray(json.t.c)) config.t.c = tmdbCatalogs.KINDS.filter((k) => json.t.c.includes(k));
    if (json.s && Array.isArray(json.s.h)) config.s.h = json.s.h.map(String);
    if (json.w && typeof json.w === 'object') config.w = { ...config.w, ...json.w };
  } catch {
    // Configuração estragada: fica a predefinida.
  }
  return config;
}

const on = (config, mod) => config.m.includes(mod);
const tmdbKey = (config) => config.k || (typeof process !== 'undefined' && process.env && process.env.TMDB_API_KEY) || '';

// Configuração de cada módulo, no formato que ele entende.
function moduleConfig(config, mod) {
  if (mod === 'epocas') {
    const e = config.e;
    const parts = [`pais=${e.p}`, `lingua=${config.l}`];
    if (config.a) parts.push(`idade=${config.a}`);
    if (e.o && e.o !== 'rec') parts.push(`ordem=${e.o}`);
    if (Array.isArray(e.s) && e.s.length) parts.push(`sem=${e.s.join(',')}`);
    return encodeURIComponent(parts.join('|'));
  }
  if (mod === 'sagas') {
    const lang = config.l === 'pt' ? 'pt' : 'en';
    const parts = [`lang=${lang}`, `fallback=${lang}`];
    if (config.s.h.length) parts.push(`home=${config.s.h.join(',')}`);
    return encodeURIComponent(parts.join('|'));
  }
  if (mod === 'wrestling') {
    return wrestlingCatalogs.encodeConfig({ tokens: config.w.c, key: tmdbKey(config), layout: config.w.l === 'classic' ? 'classic' : 'fight' });
  }
  return '';
}

function tmdbContext(config) {
  const country = on(config, 'epocas') ? config.e.p : null;
  const language = (config.l === 'pt' && country === 'br') || (config.l === 'es' && country === 'mx') ? TMDB_REGIONS[country] : LANG_REGIONS[config.l];
  const region = country && TMDB_REGIONS[country] ? TMDB_REGIONS[country].slice(3) : undefined;
  return { key: tmdbKey(config), language, region, age: config.a };
}

// Põe a opção "Todos" (se existir) em primeiro lugar no filtro de um catálogo: assim fica escolhida
// por defeito no Descobrir. Usado nas Sagas, onde vinha depois dos universos.
function allFirst(catalog, allLabel) {
  const move = (list) => (Array.isArray(list) && list.includes(allLabel) ? [allLabel, ...list.filter((o) => o !== allLabel)] : list);
  return {
    ...catalog,
    ...(catalog.genres ? { genres: move(catalog.genres) } : {}),
    extra: (catalog.extra || []).map((e) => (e.name === 'genre' ? { ...e, options: move(e.options) } : e)),
  };
}

// Desporto de Luta: a mesma regra das Sagas. Os catálogos marcados para o ecrã inicial ficam com o
// filtro opcional (aparecem no início, e o Nuvio junta "Todos os géneros"). Os outros ficam só no
// Descobrir, com o filtro obrigatório e "Todos" em primeiro lugar (nos "Por ano", o ano atual).
function homeRule(catalog, home) {
  const def = wrestlingCatalogs.byId(catalog.id);
  const onHome = Boolean(def && home.has(def.token));
  const extras = (catalog.extra || []).filter((e) => e.name !== 'genre');
  const genre = (catalog.extra || []).find((e) => e.name === 'genre');
  let options = genre ? genre.options || [] : [];
  if (!onHome && def && def.kind !== 'years' && !options.includes(wrestlingCatalogs.ALL_GENRE)) options = [wrestlingCatalogs.ALL_GENRE, ...options];
  const out = { ...catalog };
  delete out.extraRequired;
  if (options.length) {
    out.extra = [{ name: 'genre', isRequired: !onHome, options }, ...extras];
    out.genres = options;
    out.extraSupported = [...new Set(['genre', ...(catalog.extraSupported || extras.map((e) => e.name))])];
    if (!onHome) out.extraRequired = ['genre'];
  } else {
    out.extra = extras;
  }
  return out;
}

// ---- Manifest ----
// Guarda-se em memória: o manifest e o mapa "catálogo -> módulo" só mudam com a configuração.
const BUILD_CACHE = new Map();

function build(rawConfig, config, origin) {
  const cacheKey = `${rawConfig || config.l}|${origin}`;
  if (BUILD_CACHE.has(cacheKey)) return BUILD_CACHE.get(cacheKey);

  // Sem a chave do TMDB da pessoa, o addon não tem catálogos e a app pede para o configurar.
  if (!config.k) {
    const empty = {
      id: 'pt.mix-de-catalogos',
      version: VERSION,
      name: ADDON_NAME,
      description: DESCRIPTIONS[config.l] || DESCRIPTIONS.en,
      logo: `${origin}/logo.svg`,
      resources: ['catalog'],
      types: ['movie', 'series'],
      catalogs: [],
      behaviorHints: { configurable: true, configurationRequired: true },
    };
    const result = { manifest: JSON.stringify(empty), owner: new Map(), defs: new Map() };
    BUILD_CACHE.set(cacheKey, result);
    return result;
  }

  const owner = new Map();
  const defs = new Map();
  const homeCatalogs = [];
  const discoverCatalogs = [];
  const types = [];
  let wrestlingManifest = null;
  const add = (mod, catalogs) => {
    for (const c of catalogs) {
      owner.set(`${c.type}|${c.id}`, mod);
      defs.set(`${c.type}|${c.id}`, c);
      if (!types.includes(c.type)) types.push(c.type);
      const required = (c.extra || []).some((e) => e.isRequired);
      (required ? discoverCatalogs : homeCatalogs).push(c);
    }
  };

  if (on(config, 'epocas')) {
    const cfg = epocas.parseConfig(moduleConfig(config, 'epocas'));
    add('epocas', epocas.getManifest(cfg, config.l, origin).catalogs);
  }
  if (on(config, 'tmdb')) add('tmdb', tmdbCatalogs.catalogs(config.t.c, config.l));
  if (on(config, 'sagas')) {
    const raw = moduleConfig(config, 'sagas');
    const lang = config.l === 'pt' ? 'pt' : 'en';
    add('sagas', sagas.getManifest(sagas.parseConfig(raw), lang, origin).catalogs.map((c) => allFirst(c, sagaViews.viewLabel('all', lang))));
  }
  if (on(config, 'wrestling')) {
    wrestlingManifest = wrestling.getManifest(origin, wrestlingCatalogs.parseConfig(moduleConfig(config, 'wrestling')));
    const rename = (type) => (type === FIGHT_TYPE ? fightName(config.l) : type);
    const home = new Set(Array.isArray(config.w.h) ? config.w.h : []);
    add('wrestling', wrestlingManifest.catalogs.map((c) => homeRule({ ...c, type: rename(c.type) }, home)));
    wrestlingManifest = { ...wrestlingManifest, types: wrestlingManifest.types.map(rename) };
  }

  // Fichas: de todos os filmes e séries "tt…" (TMDB e, se faltar, Cinemeta) e dos eventos de luta.
  // Streams: só os do Desporto de Luta.
  const metaTypes = [...new Set(['movie', 'series', ...(wrestlingManifest ? wrestlingManifest.types : [])])];
  const metaPrefixes = [...new Set(['tt', ...(wrestlingManifest ? wrestlingManifest.idPrefixes : [])])];
  const resources = ['catalog', { name: 'meta', types: metaTypes, idPrefixes: metaPrefixes }];
  if (wrestlingManifest) resources.push({ name: 'stream', types: wrestlingManifest.types, idPrefixes: wrestlingManifest.idPrefixes });
  const manifest = {
    id: 'pt.mix-de-catalogos',
    version: VERSION,
    name: ADDON_NAME,
    description: DESCRIPTIONS[config.l] || DESCRIPTIONS.en,
    logo: `${origin}/logo.svg`,
    resources,
    types: [...new Set([...(types.length ? types : ['movie', 'series']), 'movie', 'series'])],
    idPrefixes: metaPrefixes,
    catalogs: [...homeCatalogs, ...discoverCatalogs],
    behaviorHints: { configurable: true, configurationRequired: false },
  };
  const result = { manifest: JSON.stringify(manifest), owner, defs };
  if (BUILD_CACHE.size > 200) BUILD_CACHE.clear();
  BUILD_CACHE.set(cacheKey, result);
  return result;
}

// ---- HTTP ----
function send(res, status, body, contentType, cacheSeconds) {
  res.writeHead(status, { ...CORS, 'Content-Type': contentType, 'Cache-Control': cacheSeconds ? `public, max-age=${cacheSeconds}` : 'no-cache' });
  res.end(body);
}
const sendJson = (res, status, data) => send(res, status, JSON.stringify(data), 'application/json; charset=utf-8', 0);
const notFound = (res) => sendJson(res, 404, { err: 'Not found' });

function originFromRequest(req) {
  const host = req.headers.host || 'localhost';
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' ? 'https' : 'http';
  return `${proto}://${host}`;
}

// Nomes (na língua escolhida) e posters do TMDB dos títulos das sagas, gerados pelo `npm run update`.
let SAGAS_TMDB = {};
try {
  SAGAS_TMDB = require('./data/sagas-tmdb.json');
} catch {
  // Ainda não gerado: as sagas ficam com os nomes e posters do módulo.
}
const TMDB_IMG = 'https://image.tmdb.org/t/p/w342';

// Pede a lista ao módulo das Sagas e troca o nome e o poster pelos do TMDB.
async function sagasWithTmdb(req, res, url, language) {
  const out = await new Promise((resolve) => {
    let status = 200;
    let headers = {};
    const fake = { writeHead(s, h) { status = s; headers = h || {}; this.headersSent = true; }, end(body) { resolve({ status, headers, body }); } };
    Promise.resolve(sagas.requestHandler({ method: req.method, url, headers: req.headers, socket: req.socket }, fake)).catch(() => resolve({ status: 404, headers: {}, body: '' }));
  });
  let body = out.body;
  if (out.status === 200) {
    try {
      const data = JSON.parse(body);
      data.metas = (data.metas || []).map((m) => {
        const t = SAGAS_TMDB[m.id];
        if (!t) return m;
        return { ...m, name: (t.l && t.l[language]) || m.name, poster: t.pp ? `${TMDB_IMG}${t.pp}` : m.poster };
      });
      body = JSON.stringify(data);
    } catch {
      // Resposta inesperada: segue como veio.
    }
  }
  res.writeHead(out.status, out.headers);
  res.end(body);
}

// Pede a resposta a um módulo sem a enviar logo (para a poder ver ou mudar antes).
function capture(mod, req, url) {
  return new Promise((resolve) => {
    let status = 200;
    let headers = {};
    const fake = { writeHead(s, h) { status = s; headers = h || {}; this.headersSent = true; }, end(body) { resolve({ status, headers, body: body == null ? '' : String(body) }); } };
    Promise.resolve({ epocas, sagas, wrestling }[mod].requestHandler({ method: req.method, url, headers: req.headers, socket: req.socket }, fake)).catch(() =>
      resolve({ status: 404, headers: {}, body: '' }),
    );
  });
}

// Ficha do Cinemeta, para os títulos que o TMDB não tenha (em inglês).
const CINEMETA_CACHE = new Map();
async function cinemetaMeta(type, id) {
  const key = `${type}/${id}`;
  if (CINEMETA_CACHE.has(key)) return CINEMETA_CACHE.get(key);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  let meta = null;
  try {
    const res = await fetch(`https://v3-cinemeta.strem.io/meta/${type}/${id}.json`, { signal: controller.signal });
    if (res.ok) meta = ((await res.json()) || {}).meta || null;
  } catch {
    meta = null;
  } finally {
    clearTimeout(timer);
  }
  if (meta && meta.name) {
    if (CINEMETA_CACHE.size > 2000) CINEMETA_CACHE.clear();
    CINEMETA_CACHE.set(key, meta);
    return meta;
  }
  return null;
}

// Passa o pedido a um módulo, com outro endereço (e a resposta vai diretamente para a app).
async function forward(mod, req, res, url) {
  const handler = { epocas, sagas, wrestling }[mod].requestHandler;
  try {
    await handler({ method: req.method, url, headers: req.headers, socket: req.socket }, res);
  } catch (err) {
    console.error(`[Mix de Catálogos] erro no módulo ${mod}: ${err && err.message}`);
    if (!res.headersSent) notFound(res);
  }
}

function parseExtra(segment) {
  const extra = {};
  for (const [k, v] of new URLSearchParams(segment || '')) extra[k] = v;
  return extra;
}

const LOG_REQUESTS = typeof process !== 'undefined' && Boolean(process.env) && !process.env.VERCEL && !process.env.QUIET;
const ROOTS = new Set(['manifest.json', 'catalog', 'meta', 'stream', 'configure', 'calendario', 'logo.svg', 'favicon.ico', 'art', 'validar-chave', 'addon-logo.svg', 'health']);
const WRESTLING_ROOTS = new Set(['art', 'validar-chave', 'addon-logo.svg', 'health']);

async function requestHandler(req, res) {
  if (LOG_REQUESTS) console.log(`[Mix de Catálogos] ${req.method} ${req.url}`);
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    return res.end();
  }

  const [pathname, query = ''] = String(req.url || '/').split('?');
  let segments = pathname.split('/').filter(Boolean);
  const origin = originFromRequest(req);
  const head = (segments[0] || '').toLowerCase();

  if (req.method !== 'GET' && req.method !== 'HEAD') return notFound(res);

  if (segments.length === 1 && head === 'logo.svg') return send(res, 200, LOGO_SVG, 'image/svg+xml', 7 * 86400);
  if (WRESTLING_ROOTS.has(head)) return forward('wrestling', req, res, req.url);

  let rawConfig = null;
  if (segments.length && !ROOTS.has(head)) {
    rawConfig = segments[0];
    segments = segments.slice(1);
  }
  const config = decodeConfig(rawConfig, req.headers['accept-language']);
  const first = segments[0] || '';

  if (!first || first === 'configure') {
    const html = renderHubPage({ origin, config, hasConfig: Boolean(rawConfig), acceptLanguage: req.headers['accept-language'], formatDate: epocas.formatDate, engine, fightName });
    return send(res, 200, html, 'text/html; charset=utf-8', 0);
  }

  if (first === 'calendario') return forward('epocas', req, res, `/${moduleConfig(config, 'epocas')}/calendario`);

  if (first === 'manifest.json') return send(res, 200, build(rawConfig, config, origin).manifest, 'application/json; charset=utf-8', 3600);

  // /catalog/<tipo>/<id>.json ou /catalog/<tipo>/<id>/<extra>.json
  if (first === 'catalog' && (segments.length === 3 || segments.length === 4)) {
    const type = decodeURIComponent(segments[1]);
    const id = decodeURIComponent(segments[2].replace(/\.json$/, ''));
    const built = build(rawConfig, config, origin);
    const key = `${isFightName(type) ? fightName(config.l) : type}|${id}`;
    const mod = built.owner.get(key);
    if (!mod) return notFound(res);
    const extra = segments.length === 4 ? parseExtra(segments[3].replace(/\.json$/, '')) : {};
    // Sagas sem vista (filas do início): a 1.ª opção do filtro, que é "Todos" quando a saga o tem.
    if (mod === 'sagas' && !extra.genre) {
      const genre = (built.defs.get(key).extra || []).find((e) => e.name === 'genre');
      if (genre && genre.options && genre.options.length) {
        extra.genre = genre.options[0];
        segments[2] = segments[2].replace(/\.json$/, '');
        segments[3] = `${new URLSearchParams(extra).toString().replace(/\+/g, '%20')}.json`;
      }
    }
    if (mod === 'tmdb') {
      const metas = await tmdbCatalogs.catalogMetas(id, type, extra, tmdbContext(config));
      return send(res, 200, JSON.stringify({ metas, cacheMaxAge: 3 * 3600 }), 'application/json; charset=utf-8', 3 * 3600);
    }
    // O Wrestling só conhece o seu separador pelo nome interno ("Fight").
    if (mod === 'wrestling' && isFightName(type)) segments[1] = encodeURIComponent(FIGHT_TYPE);
    const rest = segments.join('/') + (query ? `?${query}` : '');
    const cfg = moduleConfig(config, mod);
    if (mod === 'sagas') return sagasWithTmdb(req, res, `${cfg ? `/${cfg}` : ''}/${rest}`, tmdbContext(config).language);
    return forward(mod, req, res, `${cfg ? `/${cfg}` : ''}/${rest}`);
  }

  // Fichas: primeiro o Desporto de Luta (os seus eventos); depois o TMDB, na língua escolhida; por fim o
  // Cinemeta, para os títulos que o TMDB não tenha.
  if (first === 'meta' && segments.length === 3 && segments[2].endsWith('.json')) {
    const type = decodeURIComponent(segments[1]);
    const id = decodeURIComponent(segments[2].slice(0, -5));
    if (on(config, 'wrestling')) {
      if (isFightName(type)) segments[1] = encodeURIComponent(FIGHT_TYPE);
      const wrestlingUrl = `/${moduleConfig(config, 'wrestling')}/${segments.join('/')}`;
      if (!id.startsWith('tt')) return forward('wrestling', req, res, wrestlingUrl);
      const fromWrestling = await capture('wrestling', req, wrestlingUrl);
      if (fromWrestling.status === 200 && /"meta":\{/.test(fromWrestling.body || '')) {
        res.writeHead(200, fromWrestling.headers);
        return res.end(fromWrestling.body);
      }
    }
    if (!/^tt\d+$/.test(id) || (type !== 'movie' && type !== 'series')) return notFound(res);
    const meta = (await tmdbMeta.meta(type, id, tmdbContext(config).language, config.k)) || (await cinemetaMeta(type, id));
    if (!meta) return sendJson(res, 404, { meta: null });
    return send(res, 200, JSON.stringify({ meta, cacheMaxAge: 6 * 3600 }), 'application/json; charset=utf-8', 6 * 3600);
  }

  // Streams: só os do Desporto de Luta.
  if (first === 'stream' && on(config, 'wrestling')) {
    if (segments[1] && isFightName(decodeURIComponent(segments[1]))) segments[1] = encodeURIComponent(FIGHT_TYPE);
    const rest = segments.join('/') + (query ? `?${query}` : '');
    return forward('wrestling', req, res, `/${moduleConfig(config, 'wrestling')}/${rest}`);
  }

  return notFound(res);
}

module.exports = { requestHandler, decodeConfig, moduleConfig, defaultConfig, build, MODULES, FIGHT_NAMES };
