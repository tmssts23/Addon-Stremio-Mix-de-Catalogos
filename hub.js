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
const { rotate, SIZE: ROTATION_SIZE } = require('./lib/rotation');
const { secondsToMidnight } = require('./lib/dates');
const { LANGS } = require('./lib/i18n');
const engine = require('./lib/engine');
const { renderHubPage } = require('./lib/hub-page');
const { LOGO_SVG } = require('./lib/pages');

let sagas = require('./modules/sagas');
const SAGAS_LIST = require('./modules/sagas/lib/sagas');
let wrestling = require('./modules/wrestling');
const fightVisual = require('./lib/fight-visual');
const fightI18n = require('./lib/fight-i18n');
const docsCatalogs = require('./lib/docs-catalogs');
let wrestlingCatalogs = require('./modules/wrestling/lib/catalogs');
let sagaViews = require('./modules/sagas/lib/views');

// Sobe sozinha sempre que o código muda (tools/version.js, antes de start/test/deploy).
const VERSION = require('./version.json').version;
const ADDON_NAME = 'Mix de Catálogos';
const MODULES = ['epocas', 'tmdb', 'sagas', 'wrestling', 'docs'];
// Módulos que existiam antes de os links guardarem `mk`: os mais recentes ficam ligados sozinhos nos links antigos.
const FIRST_MODULES = ['epocas', 'tmdb', 'sagas', 'wrestling'];
// Separadores do Descobrir que se podem ordenar (ordem por defeito).
const DISCOVER_KEYS = ['movie', 'series', 'sagas', 'animacao', 'fight', 'docs'];
const AGES = [0, 6, 12, 16];
// Os catálogos TMDB da primeira versão (os links gerados nessa altura não guardavam esta lista).
const FIRST_TMDB_KINDS = ['popular', 'tendencias', 'top', 'ano', 'lingua'];
// Os catálogos de luta que já existiam antes de os links guardarem a lista (todos menos o ufc7).
const FIRST_WRESTLING_TOKENS = ['wwe', 'wwe7', 'wweano', 'wwetop', 'aew', 'aew7', 'aewano', 'aewtop', 'tna', 'tna7', 'tnaano', 'tnatop', 'ufc', 'ufcano', 'ufcfn', 'ufctop', 'ufcshows'];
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
//   t  { c catálogos TMDB ligados, k catálogos TMDB que já existiam quando o link foi gerado }
//   s  { h sagas no ecrã inicial }
//   w  { c catálogos de wrestling, l "fight" (separador próprio) | "classic" (Filmes e Séries),
//        h catálogos de wrestling também no ecrã inicial, d 0 = sem a fila de Destaques }
//   r  ordem das filas do ecrã inicial: chaves de rowKey() ("epocas:movie", "tmdb:top10:series", "sagas:marvel",
//      "wrestling:ufc"; "epocas", "tmdb:top10", "sagas" e "wrestling", dos links antigos, valem por todas
//      as filas desse grupo)
//   dd 0 = sem a fila "Documentários · Destaques"
//   dt ordem dos separadores do Descobrir: chaves de DISCOVER_KEYS
//   mk módulos que existiam quando o link foi gerado (os que vierem depois ficam ligados sozinhos)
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
    r: [],
    dd: 1,
    dt: [],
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
    if (Array.isArray(json.m)) {
      const known = Array.isArray(json.mk) ? json.mk : FIRST_MODULES;
      config.m = MODULES.filter((m) => json.m.includes(m) || !known.includes(m));
    }
    if (json.e && typeof json.e === 'object') config.e = { ...config.e, ...json.e };
    // Configurações antigas: "Modo Família" = até 12 anos.
    if (!config.a && json.e && json.e.f) config.a = 12;
    // Catálogos TMDB: os escolhidos, mais os que apareceram depois de o link ser gerado (ficam ligados
    // sozinhos). Links antigos sem `k` foram gerados quando só havia os 5 primeiros catálogos.
    if (json.t && Array.isArray(json.t.c)) {
      const known = Array.isArray(json.t.k) ? json.t.k : FIRST_TMDB_KINDS;
      config.t.c = tmdbCatalogs.KINDS.filter((k) => json.t.c.includes(k) || !known.includes(k));
    }
    if (json.s && Array.isArray(json.s.h)) config.s.h = json.s.h.map(String);
    if (Array.isArray(json.r)) {
      config.r = json.r.map(String).slice(0, 300);
      // Links de antes do "Documentários · Destaques": fica antes do Desporto de Luta, se este
      // estiver no fim (se a pessoa o pôs mais acima, fica a seguir às filas da lista).
      const fight = config.r.findLastIndex((k) => !/^(luta|wrestling)(:|$)/.test(k)) + 1;
      if (fight > 0 && fight < config.r.length && !config.r.includes(DOCS_HIGHLIGHTS_KEY)) config.r.splice(fight, 0, DOCS_HIGHLIGHTS_KEY);
    }
    if (json.dd !== undefined) config.dd = Number(json.dd) === 0 ? 0 : 1;
    if (Array.isArray(json.dt)) config.dt = json.dt.map(String).filter((k) => DISCOVER_KEYS.includes(k));
    if (json.w && typeof json.w === 'object') {
      config.w = { ...config.w, ...json.w };
      // Catálogos de luta que apareceram depois de o link ser gerado: ficam ligados sozinhos (se forem
      // dos que vêm ligados por defeito). Links antigos sem `k` não tinham o "UFC · Últimos 7 eventos".
      if (Array.isArray(json.w.c)) {
        const known = Array.isArray(json.w.k) ? json.w.k : FIRST_WRESTLING_TOKENS;
        const added = wrestlingCatalogs.defaultTokens().filter((t) => !known.includes(t) && !json.w.c.includes(t));
        config.w.c = wrestlingCatalogs.CATALOGS.map((c) => c.token).filter((t) => json.w.c.includes(t) || added.includes(t));
      }
    }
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
  // O país escolhido vale para tudo (estreias, datas e títulos), mesmo com a Especial da Época desligada.
  const country = config.e.p && config.e.p !== 'mundo' ? config.e.p : null;
  const language = (config.l === 'pt' && country === 'br') || (config.l === 'es' && country === 'mx') ? TMDB_REGIONS[country] : LANG_REGIONS[config.l];
  const region = country && TMDB_REGIONS[country] ? TMDB_REGIONS[country].slice(3) : undefined;
  // Dia no fuso do país (a rotação diária das filas do início muda à meia-noite desse país).
  const day = engine.localToday({ country: config.e.p || 'mundo' }).toISOString().slice(0, 10);
  // noDocs: com o separador dos Documentários ligado, os documentários saem dos Filmes e das Séries.
  return { key: tmdbKey(config), language, region, age: config.a, day, noDocs: on(config, 'docs') };
}

// Põe a opção "Todos" (se existir) em primeiro lugar no filtro de um catálogo: assim fica escolhida
// por defeito no Descobrir. Usado nas Sagas, onde vinha depois dos universos.
// Sagas em espanhol, francês, italiano e alemão: o módulo só fala português e inglês. O hub traduz os
// separadores e as vistas comuns e, ao pedir ao módulo, volta a pô-los em inglês.
const SAGA_WORDS = {
  'Sagas & Collections': { es: 'Sagas y Colecciones', fr: 'Sagas et Collections', it: 'Saghe e Collezioni', de: 'Sagas & Sammlungen' },
  'Animated Sagas & Collections': { es: 'Animación – Sagas y Colecciones', fr: 'Animation – Sagas et Collections', it: 'Animazione – Saghe e Collezioni', de: 'Animation – Sagas & Sammlungen' },
  Default: { es: 'Predeterminada', fr: 'Par défaut', it: 'Predefinita', de: 'Standard' },
  All: { es: 'Todos', fr: 'Tous', it: 'Tutti', de: 'Alle' },
  'Chronological order': { es: 'Orden cronológico', fr: 'Ordre chronologique', it: 'Ordine cronologico', de: 'Chronologische Reihenfolge' },
  Movies: { es: 'Películas', fr: 'Films', it: 'Film', de: 'Filme' },
  Series: { es: 'Series', fr: 'Séries', it: 'Serie', de: 'Serien' },
  'Upcoming releases': { es: 'Próximos estrenos', fr: 'Prochaines sorties', it: 'Prossime uscite', de: 'Demnächst' },
};
const sagaTranslated = (lang) => ['es', 'fr', 'it', 'de'].includes(lang);
const sagaWord = (text, lang) => (sagaTranslated(lang) && SAGA_WORDS[text] ? SAGA_WORDS[text][lang] : text);
const sagaEnglish = (text, lang) => {
  if (!sagaTranslated(lang)) return text;
  const found = Object.entries(SAGA_WORDS).find(([, t]) => t[lang] === text);
  return found ? found[0] : text;
};
function localizeSaga(c, lang) {
  if (!sagaTranslated(lang)) return c;
  const tr = (s) => sagaWord(s, lang);
  return {
    ...c,
    type: tr(c.type),
    name: tr(c.name),
    ...(c.genres ? { genres: c.genres.map(tr) } : {}),
    extra: (c.extra || []).map((e) => (e.options ? { ...e, options: e.options.map(tr) } : e)),
  };
}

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

// ---- Destaques do Desporto de Luta ----
// Uma fila no ecrã inicial com os 12 mais recentes de todas as promoções ligadas, juntos por data. O UFC e
// o boxe têm 3 lugares cada um: os programas semanais da WWE, AEW e TNA são quase diários e, só pela data,
// enchiam a fila toda. Liga-se e desliga-se na página (w.d = 0 desliga).
// Catálogo Completo (toda a base do TMDB): o primeiro do Descobrir.
const FULL_CATALOG_ID = `${tmdbCatalogs.ID_PREFIX}completo`;
const HIGHLIGHTS_KEY = 'luta:destaques';
const DOCS_HIGHLIGHTS_KEY = 'docs:destaques';
const HIGHLIGHTS_ID = 'fight-destaques';
const HIGHLIGHTS_SIZE = 12;
const HIGHLIGHTS_RESERVED = { ufc: 3, boxe: 3 };
const HIGHLIGHTS_NAMES = { pt: 'Destaques', en: 'Highlights', es: 'Destacados', fr: 'À la une', it: 'In evidenza', de: 'Highlights' };
const highlightsName = (lang) => `${fightName(lang)} · ${HIGHLIGHTS_NAMES[lang] || HIGHLIGHTS_NAMES.en}`;
const docsHighlightsOn = (config) => on(config, 'docs') && config.dd !== 0;
// Faixa etária no Desporto de Luta: até 6 anos não aparece; até 12, sem o UFC nem o boxe (combates reais).
const fightAllowed = (config) => !(config.a && config.a <= 6);
const ufcAllowed = (config) => !(config.a && config.a <= 12);
const highlightsOn = (config) => on(config, 'wrestling') && fightAllowed(config) && Number(config.w.d) !== 0;
const promoOf = (def) => def.promo || (String(def.id).startsWith('ufc') ? 'ufc' : null);
// De onde vêm os destaques: os "últimos dias" das promoções que a pessoa tem ligadas e, no boxe, o "Por
// ano" (deste ano e do anterior, para janeiro não ficar vazio).
function highlightSources(config) {
  const promos = new Set(wrestlingCatalogs.CATALOGS.filter((c) => config.w.c.includes(c.token)).map(promoOf).filter(Boolean));
  if (!ufcAllowed(config)) ['ufc', 'boxe'].forEach((p) => promos.delete(p));
  const year = new Date().getUTCFullYear();
  return wrestlingCatalogs.CATALOGS.filter((c) => promos.has(promoOf(c))).flatMap((c) => {
    if (c.kind === 'recent' || c.kind === 'ufcrecent') return [{ id: c.id, promo: promoOf(c), path: c.id }];
    if (c.promo === 'boxe' && c.kind === 'years') return [year, year - 1].map((y) => ({ id: c.id, promo: 'boxe', path: `${c.id}/genre=${y}` }));
    return [];
  });
}
const HIGHLIGHTS_CACHE = new Map();
async function highlightMetas(req, config) {
  const cfg = moduleConfig(config, 'wrestling');
  const today = engine.localToday({ country: config.e.p || 'mundo' }).toISOString().slice(0, 10);
  const cacheKey = `${cfg}|${config.l}|${config.a}|${today}`;
  const hit = HIGHLIGHTS_CACHE.get(cacheKey);
  if (hit && hit.expires > Date.now()) return hit.value;
  const lists = await Promise.all(
    highlightSources(config).map(async ({ id, promo, path }) => {
      const out = await capture('wrestling', req, `/${cfg}/catalog/${encodeURIComponent(FIGHT_TYPE)}/fight_${path}.json`);
      try {
        const metas = (JSON.parse(out.body).metas || []).filter((m) => m && m.id);
        const shown = fightI18n.metas(fightVisual.decorateCatalog(metas, { catalogId: id, language: config.l, today }), config.l);
        return metas.map((m, i) => {
          const d = String(m.releaseInfo || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
          return { m: shown[i], promo, date: d ? `${d[3]}-${d[2]}-${d[1]}` : '' };
        });
      } catch {
        return [];
      }
    }),
  );
  const seen = new Set();
  const recent = lists
    .flat()
    .filter((x) => x.date && x.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter((x) => !seen.has(x.m.id) && seen.add(x.m.id));
  // Primeiro os lugares do UFC e do boxe; o resto enche-se com os mais recentes.
  const chosen = new Set(Object.entries(HIGHLIGHTS_RESERVED).flatMap(([promo, n]) => recent.filter((x) => x.promo === promo).slice(0, n)));
  const others = recent.filter((x) => !HIGHLIGHTS_RESERVED[x.promo]);
  for (const x of [...others, ...recent]) if (chosen.size < HIGHLIGHTS_SIZE) chosen.add(x);
  const value = recent.filter((x) => chosen.has(x)).map((x) => x.m);
  if (HIGHLIGHTS_CACHE.size > 500) HIGHLIGHTS_CACHE.clear();
  HIGHLIGHTS_CACHE.set(cacheKey, { value, expires: Date.now() + 30 * 60 * 1000 });
  return value;
}

// ---- Ordem das filas do ecrã inicial ----
// Cada fila tem uma chave: "epocas:<tipo>" (Especial da Época), "tmdb:<catálogo>:<tipo>" (Top 10, Popular…;
// tipo: movie ou series), "sagas:<saga>" (cada saga marcada para o início) e "wrestling:<catálogo>" (cada
// catálogo de luta marcado). Ordem por defeito: Especial da Época, todas as filas de filmes, todas as de
// séries, as sagas, os Documentários e, por fim, o Desporto de Luta. Os links antigos só guardavam o grupo
// ("epocas", "tmdb:top10", "sagas"…): vale por todas as filas desse grupo.
const homeKinds = (type) => tmdbCatalogs.KINDS.filter((k) => !tmdbCatalogs.DISCOVER_ONLY.includes(k) && tmdbCatalogs.typesOf(k).includes(type)).map((k) => `tmdb:${k}:${type}`);
const ROW_KEYS = [
  'epocas:movie',
  'epocas:series',
  ...homeKinds('movie'),
  ...homeKinds('series'),
  'sagas',
  DOCS_HIGHLIGHTS_KEY,
  HIGHLIGHTS_KEY,
  'wrestling',
];
// A mesma lista com cada saga e cada catálogo de luta em separado, para a página de configuração.
const allRowKeys = () =>
  ROW_KEYS.flatMap((key) => {
    if (key === 'sagas') return ['sagas', 'animation'].flatMap((tab) => SAGAS_LIST.filter((s) => s.tab === tab).map((s) => `sagas:${s.key}`));
    if (key === 'wrestling') return wrestlingCatalogs.CATALOGS.map((c) => `wrestling:${c.token}`);
    return key;
  });
function rowKey(mod, { id: catalogId, type }) {
  if (mod === 'highlights') return HIGHLIGHTS_KEY;
  if (mod === 'docs') return DOCS_HIGHLIGHTS_KEY;
  if (mod === 'tmdb') return `tmdb:${String(catalogId).slice(tmdbCatalogs.ID_PREFIX.length)}:${type}`;
  if (mod === 'epocas') return `epocas:${type}`;
  if (mod === 'sagas') return `sagas:${String(catalogId).replace(/^saga_/, '')}`;
  if (mod === 'wrestling') return `wrestling:${(wrestlingCatalogs.byId(catalogId) || {}).token || ''}`;
  return mod;
}
// Ordena as filas pela ordem escolhida; as que não estão na lista ficam depois, pela ordem por defeito.
function orderRows(rows, order) {
  const wanted = Array.isArray(order) ? order : [];
  const find = (list, key) => {
    const own = list.indexOf(key);
    return own === -1 ? list.indexOf(key.slice(0, key.lastIndexOf(':'))) : own;
  };
  const rank = (key) => {
    const chosen = find(wanted, key);
    if (chosen !== -1) return chosen;
    const i = find(ROW_KEYS, key);
    return wanted.length + (i === -1 ? ROW_KEYS.length : i);
  };
  return [...rows].sort((a, b) => rank(a.key) - rank(b.key) || a.index - b.index).map((r) => r.c);
}

// ---- Ordem dos separadores do Descobrir ----
// O Nuvio mostra os separadores (Filmes, Séries, Sagas…) pela ordem em que aparece o primeiro catálogo de
// cada um no manifest. Por isso, à frente de tudo vai um catálogo de cada separador, pela ordem escolhida:
// um dos que só aparecem no Descobrir (filtro obrigatório), para não mexer nas filas do ecrã inicial. Nos
// Filmes e nas Séries é o Catálogo Completo, que assim também é o primeiro dentro deles.
function discoverType(key, defs, config) {
  if (key === 'movie' || key === 'series') return key;
  const byId = (id) => [...defs.values()].find((c) => c.id === id);
  if (key === 'sagas') return (byId('sagas_search') || {}).type;
  if (key === 'animacao') return (byId('animacao_search') || {}).type;
  if (key === 'fight') return config.w.l === 'classic' ? null : fightName(config.l);
  if (key === 'docs') return docsCatalogs.docsName(config.l);
  return null;
}
function discoverOnly(c) {
  const extra = c.extra || [];
  const genre = extra.find((e) => e.name === 'genre');
  return Boolean(genre && genre.isRequired && (genre.options || []).length) && !extra.some((e) => e.name !== 'genre' && e.isRequired);
}
function withDiscoverOrder(catalogs, defs, config) {
  const order = [...new Set([...(config.dt || []), ...DISCOVER_KEYS])];
  const anchors = [];
  for (const key of order) {
    const type = discoverType(key, defs, config);
    if (!type) continue;
    const own = catalogs.filter((c) => c.type === type && discoverOnly(c) && !anchors.includes(c));
    const anchor = own.find((c) => c.id === FULL_CATALOG_ID) || own[0];
    if (anchor) anchors.push(anchor);
  }
  return [...anchors, ...catalogs.filter((c) => !anchors.includes(c))];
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
      if (required) discoverCatalogs.push(c);
      else homeCatalogs.push({ c, key: rowKey(mod, c), index: homeCatalogs.length });
    }
  };

  if (on(config, 'epocas')) {
    const cfg = epocas.parseConfig(moduleConfig(config, 'epocas'));
    add('epocas', epocas.getManifest(cfg, config.l, origin).catalogs);
  }
  if (on(config, 'tmdb')) add('tmdb', [...tmdbCatalogs.catalogs(config.t.c, config.l, on(config, 'docs')), ...tmdbCatalogs.searchCatalogs(config.l)]);
  if (on(config, 'sagas')) {
    const raw = moduleConfig(config, 'sagas');
    const lang = config.l === 'pt' ? 'pt' : 'en';
    add('sagas', sagas.getManifest(sagas.parseConfig(raw), lang, origin).catalogs.map((c) => localizeSaga(allFirst(c, sagaViews.viewLabel('all', lang)), config.l)));
  }
  if (on(config, 'wrestling') && fightAllowed(config)) {
    wrestlingManifest = wrestling.getManifest(origin, wrestlingCatalogs.parseConfig(moduleConfig(config, 'wrestling')));
    const rename = (type) => (type === FIGHT_TYPE ? fightName(config.l) : type);
    const home = new Set(Array.isArray(config.w.h) ? config.w.h : []);
    // UFC e boxe: só a partir dos 16 anos (como a UFC já estava).
    const isUfc = (c) => /(^|_)(ufc|boxe)/.test(String(c.id).replace(/^fight_/, ''));
    // Nomes, filtros e géneros na língua escolhida (o módulo só fala português).
    const localize = (c) => fightI18n.catalog(c, (wrestlingCatalogs.byId(c.id) || {}).token, config.l);
    add('wrestling', wrestlingManifest.catalogs.filter((c) => ufcAllowed(config) || !isUfc(c)).map((c) => localize(homeRule({ ...c, type: rename(c.type) }, home))));
    wrestlingManifest = { ...wrestlingManifest, types: wrestlingManifest.types.map(rename) };
    if (highlightsOn(config)) add('highlights', [{ id: HIGHLIGHTS_ID, type: config.w.l === 'classic' ? 'movie' : fightName(config.l), name: highlightsName(config.l), extra: [] }]);
  }
  if (on(config, 'docs')) add('docs', [...docsCatalogs.catalogs(config.l, config.a), ...(docsHighlightsOn(config) ? [docsCatalogs.highlightsCatalog(config.l)] : [])]);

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
    catalogs: withDiscoverOrder([...orderRows(homeCatalogs, config.r), ...discoverCatalogs], defs, config),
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
// Só no servidor Node: no Cloudflare não há __dirname nem ficheiros (os dados vão dentro do addon).
if (require('./lib/live-data').active) {
  require('./lib/live-data').watchJson(require('path').join(__dirname, 'data', 'sagas-tmdb.json'), (data) => {
    SAGAS_TMDB = data;
  });
}

// Sagas e Desporto de Luta: quando a atualização grava dados novos nos módulos, o servidor volta a
// carregá-los (sem reiniciar) e refaz os manifests. Só no servidor Node.
if (require('./lib/live-data').active) {
  const live = require('./lib/live-data');
  const path = require('path');
  const dataFiles = (mod) => {
    const dir = path.join(__dirname, 'modules', mod, 'data');
    try {
      return require('fs').readdirSync(dir).map((f) => path.join(dir, f));
    } catch {
      return [];
    }
  };
  live.watchFiles(dataFiles('sagas'), () => {
    sagas = live.reloadModule(path.join(__dirname, 'modules', 'sagas'));
    sagaViews = require('./modules/sagas/lib/views');
    BUILD_CACHE.clear();
    console.log('[dados] Sagas e Coleções recarregadas');
  });
  live.watchFiles(dataFiles('wrestling'), () => {
    wrestling = live.reloadModule(path.join(__dirname, 'modules', 'wrestling'));
    wrestlingCatalogs = require('./modules/wrestling/lib/catalogs');
    BUILD_CACHE.clear();
    console.log('[dados] Desporto de Luta recarregado');
  });
  // Épocas: as listas novas também mudam os filtros do manifest.
  live.watchFiles([path.join(__dirname, 'data', 'pools.json')], () => BUILD_CACHE.clear());
}
const TMDB_IMG = 'https://image.tmdb.org/t/p/w342';

// Pede a lista ao módulo das Sagas e troca o nome e o poster pelos do TMDB.
// Faixa etária nas Sagas: a idade mínima de cada título (classificação do país, senão a dos EUA),
// guardada pelo "npm run update". Sem classificação conhecida: fica, exceto com "até 6 anos".
function sagaAgeFits(id, age, country) {
  if (!age) return true;
  const ages = (SAGAS_TMDB[id] && SAGAS_TMDB[id].ag) || {};
  const known = ages[engine.COUNTRY_CODES[country]] ?? ages.US;
  return known === undefined ? age > 6 : known <= age;
}
const SAGA_PAGE = 100;
function askSagas(req, url) {
  return new Promise((resolve) => {
    let status = 200;
    let headers = {};
    const fake = { writeHead(s, h) { status = s; headers = h || {}; this.headersSent = true; }, end(body) { resolve({ status, headers, body }); } };
    Promise.resolve(sagas.requestHandler({ method: req.method, url, headers: req.headers, socket: req.socket }, fake)).catch(() => resolve({ status: 404, headers: {}, body: '' }));
  });
}
async function sagasWithTmdb(req, res, url, language, age = 0, country = 'mundo') {
  let out;
  if (!age) out = await askSagas(req, url);
  else {
    // Com faixa etária: junta a lista toda (é local, não gasta pedidos), tira os que não cabem na
    // idade e devolve a página pedida (sem buracos nem repetidos entre páginas).
    const m = url.match(/^(.*\/catalog\/[^/]+\/[^/]+?)(?:\/([^/]*))?\.json$/);
    const params = new URLSearchParams(m && m[2] ? m[2] : '');
    const skip = Math.max(0, parseInt(params.get('skip'), 10) || 0);
    params.delete('skip');
    const all = [];
    for (let from = 0; m && from < 3000; from += SAGA_PAGE) {
      const p = new URLSearchParams(params);
      if (from) p.set('skip', String(from));
      const extra = p.toString().replace(/\+/g, '%20');
      const page = await askSagas(req, `${m[1]}${extra ? `/${extra}` : ''}.json`);
      let metas = [];
      try {
        metas = JSON.parse(page.body).metas || [];
      } catch {
        metas = [];
      }
      if (!out) out = page;
      all.push(...metas);
      if (metas.length < SAGA_PAGE) break;
    }
    if (!m) out = await askSagas(req, url);
    else if (out && out.status === 200) {
      const fit = all.filter((x) => sagaAgeFits(x.id, age, country));
      out = { ...out, body: JSON.stringify({ ...JSON.parse(out.body), metas: fit.slice(skip, skip + SAGA_PAGE) }) };
    }
  }
  let body = out.body;
  if (out.status === 200) {
    try {
      const data = JSON.parse(body);
      data.metas = (data.metas || []).map((m) => {
        const t = SAGAS_TMDB[m.id];
        if (!t) return m;
        const poster = (t.pl && t.pl[language.slice(0, 2)]) || t.pp; // poster na língua escolhida, senão o principal
        return { ...m, name: (t.l && t.l[language]) || m.name, poster: poster ? `${TMDB_IMG}${poster}` : m.poster };
      });
      body = JSON.stringify(data);
    } catch {
      // Resposta inesperada: segue como veio.
    }
  }
  res.writeHead(out.status, withoutLength(out.headers));
  res.end(body);
}

// Cabeçalhos de uma resposta cujo corpo mudou: o tamanho antigo deixa de servir.
function withoutLength(headers) {
  const out = { ...(headers || {}) };
  for (const k of Object.keys(out)) if (k.toLowerCase() === 'content-length') delete out[k];
  return out;
}

// Resposta do Desporto de Luta (ficha ou streams) traduzida para a língua escolhida.
function localizeFightBody(body, field, lang) {
  if (lang === 'pt') return body;
  try {
    const data = JSON.parse(body);
    if (field === 'meta' && data.meta) data.meta = fightI18n.meta(data.meta, lang);
    if (field === 'streams' && Array.isArray(data.streams)) data.streams = data.streams.map((x) => fightI18n.stream(x, lang));
    return JSON.stringify(data);
  } catch {
    return body;
  }
}

// Id do catálogo de luta sem o prefixo do Mix ("fight_wwe_recent" -> "wwe_recent").
function fightCatalogId(id) {
  return String(id).replace(/^fight_/, '');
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
    const html = renderHubPage({ origin, config, hasConfig: Boolean(rawConfig), acceptLanguage: req.headers['accept-language'], formatDate: epocas.formatDate, engine, fightName, rowKeys: allRowKeys(), discoverKeys: DISCOVER_KEYS, modules: MODULES });
    return send(res, 200, html, 'text/html; charset=utf-8', 0);
  }

  if (first === 'calendario') return forward('epocas', req, res, `/${moduleConfig(config, 'epocas')}/calendario`);

  if (first === 'manifest.json') return send(res, 200, build(rawConfig, config, origin).manifest, 'application/json; charset=utf-8', 3600);

  // /catalog/<tipo>/<id>.json ou /catalog/<tipo>/<id>/<extra>.json
  if (first === 'catalog' && (segments.length === 3 || segments.length === 4)) {
    const type = decodeURIComponent(segments[1]);
    const id = decodeURIComponent(segments[2].replace(/\.json$/, ''));
    const built = build(rawConfig, config, origin);
    const key = `${isFightName(type) ? fightName(config.l) : docsCatalogs.isDocsName(type) ? docsCatalogs.docsName(config.l) : type}|${id}`;
    const mod = built.owner.get(key);
    if (!mod) return notFound(res);
    const extra = segments.length === 4 ? parseExtra(segments[3].replace(/\.json$/, '')) : {};
    if (mod === 'highlights') {
      // Sempre os mesmos: as páginas seguintes vêm vazias.
      const metas = Number(extra.skip) > 0 ? [] : await highlightMetas(req, config);
      return send(res, 200, JSON.stringify({ metas, cacheMaxAge: 1800 }), 'application/json; charset=utf-8', 1800);
    }
    // Sagas sem vista (filas do início): a 1.ª opção do filtro, que é "Todos" quando a saga o tem.
    if (mod === 'sagas' && !extra.genre) {
      const genre = (built.defs.get(key).extra || []).find((e) => e.name === 'genre');
      if (genre && genre.options && genre.options.length) {
        extra.genre = genre.options[0];
        segments[2] = segments[2].replace(/\.json$/, '');
        segments[3] = `${new URLSearchParams(extra).toString().replace(/\+/g, '%20')}.json`;
      }
    }
    // Sagas noutras línguas: o módulo só conhece os nomes em inglês.
    if (mod === 'sagas' && sagaTranslated(config.l)) {
      segments[1] = encodeURIComponent(sagaEnglish(type, config.l));
      if (extra.genre) {
        extra.genre = sagaEnglish(extra.genre, config.l);
        segments[2] = segments[2].replace(/\.json$/, '');
        segments[3] = `${new URLSearchParams(extra).toString().replace(/\+/g, '%20')}.json`;
      }
    }
    // A rotação diária muda à meia-noite do país: a cache das respostas não passa dessa hora.
    const untilMidnight = Math.min(3 * 3600, secondsToMidnight(engine.getCountry(config.e.p || 'mundo').tz));
    if (mod === 'docs' || mod === 'tmdb') {
      try {
        // Documentários: do TMDB na hora (3 horas de cache), o que o TMDB acrescenta aparece sozinho.
        const isRow = id === docsCatalogs.HIGHLIGHTS_ID;
        const metas = isRow ? (Number(extra.skip) > 0 ? [] : await docsCatalogs.highlightMetas(tmdbContext(config))) : mod === 'docs' ? await docsCatalogs.catalogMetas(id, extra, tmdbContext(config)) : await tmdbCatalogs.catalogMetas(id, type, extra, tmdbContext(config));
        const maxAge = mod === 'docs' && !isRow ? 10800 : untilMidnight;
        return send(res, 200, JSON.stringify({ metas, cacheMaxAge: maxAge }), 'application/json; charset=utf-8', maxAge);
      } catch (err) {
        // O TMDB falhou: erro temporário, sem cache (uma lista vazia faria a app dar a lista por acabada).
        if (!(err && err.tmdbUnavailable)) throw err;
        return send(res, 503, JSON.stringify({ err: 'TMDB indisponível, tenta de novo' }), 'application/json; charset=utf-8', 0);
      }
    }
    // O Wrestling só conhece o seu separador pelo nome interno ("Fight") e os filtros em português.
    if (mod === 'wrestling' && isFightName(type)) segments[1] = encodeURIComponent(FIGHT_TYPE);
    if (mod === 'wrestling' && extra.genre && fightI18n.wordToPt(extra.genre, config.l) !== extra.genre) {
      extra.genre = fightI18n.wordToPt(extra.genre, config.l);
      segments[3] = `${new URLSearchParams(extra).toString().replace(/\+/g, '%20')}.json`;
    }
    const rest = segments.join('/') + (query ? `?${query}` : '');
    const cfg = moduleConfig(config, mod);
    // Catálogos de luta marcados para o ecrã inicial, pedidos sem género: 10 títulos do dia na 1.ª página.
    const def = built.defs.get(key);
    const genreExtra = def && (def.extra || []).find((e) => e.name === 'genre');
    const skip = Math.max(0, parseInt(extra.skip, 10) || 0);
    // O "Brevemente" não roda: fica por ordem de data.
    const soon = mod === 'wrestling' && (wrestlingCatalogs.byId(id) || {}).kind === 'soon';
    if (mod === 'wrestling' && !soon && !extra.genre && !extra.search && (!genreExtra || !genreExtra.isRequired) && (skip === 0 || skip === ROTATION_SIZE)) {
      const firstPage = await capture('wrestling', req, `/${cfg}/catalog/${segments[1]}/${segments[2].replace(/\.json$/, '')}.json`);
      let metas = [];
      try {
        metas = JSON.parse(firstPage.body).metas || [];
      } catch {
        metas = [];
      }
      const day = engine.localToday({ country: config.e.p || 'mundo' }).toISOString().slice(0, 10);
      const rotated = rotate(metas, { name: `wrestling|${id}`, day, skip, pool: metas.length, pageSize: metas.length });
      const page = fightI18n.metas(fightVisual.decorateCatalog(rotated, { catalogId: fightCatalogId(id), language: config.l, today: day }), config.l);
      return send(res, 200, JSON.stringify({ metas: page, cacheMaxAge: untilMidnight }), 'application/json; charset=utf-8', untilMidnight);
    }
    if (mod === 'sagas') return sagasWithTmdb(req, res, `${cfg ? `/${cfg}` : ''}/${rest}`, tmdbContext(config).language, config.a, config.e.p || 'mundo');
    if (mod === 'wrestling') {
      // Posters mais leves, dia do episódio no nome e "🔴 Hoje".
      const out = await capture('wrestling', req, `${cfg ? `/${cfg}` : ''}/${rest}`);
      let body = out.body;
      if (out.status === 200) {
        try {
          const data = JSON.parse(body);
          const day = engine.localToday({ country: config.e.p || 'mundo' }).toISOString().slice(0, 10);
          data.metas = fightI18n.metas(fightVisual.decorateCatalog(data.metas, { catalogId: fightCatalogId(id), language: config.l, today: day }), config.l);
          body = JSON.stringify(data);
        } catch {
          // Resposta inesperada: segue como veio.
        }
      }
      res.writeHead(out.status, withoutLength(out.headers));
      return res.end(body);
    }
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
      const fromWrestling = await capture('wrestling', req, wrestlingUrl);
      if (fromWrestling.status === 200 && /"meta":\{/.test(fromWrestling.body || '')) {
        // Logótipo oficial no topo da ficha (do evento ou programa; senão, da promoção).
        const body = await fightVisual.withLogo(localizeFightBody(fromWrestling.body, 'meta', config.l), { language: tmdbContext(config).language, key: config.k });
        res.writeHead(200, withoutLength(fromWrestling.headers));
        return res.end(body);
      }
      if (!id.startsWith('tt')) {
        res.writeHead(fromWrestling.status, fromWrestling.headers);
        return res.end(fromWrestling.body);
      }
    }
    if (!/^tt\d+$/.test(id) || (type !== 'movie' && type !== 'series')) return notFound(res);
    const ctx = tmdbContext(config);
    const meta = (await tmdbMeta.meta(type, id, ctx.language, config.k, ctx.region)) || (await cinemetaMeta(type, id));
    if (!meta) return sendJson(res, 404, { meta: null });
    return send(res, 200, JSON.stringify({ meta, cacheMaxAge: 6 * 3600 }), 'application/json; charset=utf-8', 6 * 3600);
  }

  // Streams: só os do Desporto de Luta.
  if (first === 'stream' && on(config, 'wrestling')) {
    if (segments[1] && isFightName(decodeURIComponent(segments[1]))) segments[1] = encodeURIComponent(FIGHT_TYPE);
    const rest = segments.join('/') + (query ? `?${query}` : '');
    if (config.l === 'pt') return forward('wrestling', req, res, `/${moduleConfig(config, 'wrestling')}/${rest}`);
    const out = await capture('wrestling', req, `/${moduleConfig(config, 'wrestling')}/${rest}`);
    res.writeHead(out.status, withoutLength(out.headers));
    return res.end(out.status === 200 ? localizeFightBody(out.body, 'streams', config.l) : out.body);
  }

  return notFound(res);
}

module.exports = { requestHandler, decodeConfig, moduleConfig, defaultConfig, build, MODULES, FIGHT_NAMES, ROW_KEYS, allRowKeys, HIGHLIGHTS_KEY, DISCOVER_KEYS };
