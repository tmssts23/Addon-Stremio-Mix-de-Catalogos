// Que épocas estão ativas, que títulos tem cada uma e por que ordem aparecem.
const SEASONS = require('../data/seasons');
const COUNTRIES = require('../data/countries');
const { isActive, currentOrNext, previous, today, daysBetween } = require('./dates');

let POOLS = { items: {}, pools: {}, highlights: { movie: [], series: [] } };
try {
  POOLS = require('../data/pools.json');
} catch {
  console.warn('[Época] data/pools.json não existe: corre "npm run update" para gerar as listas.');
}
// A atualização diária grava listas novas: o servidor passa a usá-las sem reiniciar.
// Só no servidor Node: no Cloudflare não há __dirname nem ficheiros (os dados vão dentro do addon).
if (require('./live-data').active) {
  require('./live-data').watchJson(require('path').join(__dirname, '..', 'data', 'pools.json'), (data) => {
    POOLS = data;
  });
}

const SEASON_BY_ID = new Map(SEASONS.map((s) => [s.id, s]));
const COUNTRY_CODES = { pt: 'PT', br: 'BR', es: 'ES', fr: 'FR', it: 'IT', de: 'DE', gb: 'GB', us: 'US', mx: 'MX' };

const getCountry = (code) => COUNTRIES[code] || COUNTRIES.mundo;

function ruleFor(seasonId, countryCode) {
  const country = getCountry(countryCode);
  return (country.rules && country.rules[seasonId]) || SEASON_BY_ID.get(seasonId).rule;
}

function seasonName(seasonId, countryCode, lang) {
  const country = getCountry(countryCode);
  const override = country.seasonNames && country.seasonNames[lang] && country.seasonNames[lang][seasonId];
  const season = SEASON_BY_ID.get(seasonId);
  return override || season.names[lang] || season.names.en;
}

// Épocas do país, sem as que a pessoa desligou na configuração.
function countrySeasons(config) {
  return getCountry(config.country).seasons.filter((id) => SEASON_BY_ID.has(id) && !config.off.includes(id));
}

function localToday(config, now) {
  return today(getCountry(config.country).tz, now);
}

// Épocas ativas hoje, da mais importante para a menos.
function activeSeasons(config, now = new Date()) {
  const date = localToday(config, now);
  return countrySeasons(config)
    .filter((id) => isActive(ruleFor(id, config.country), date))
    .sort((a, b) => SEASON_BY_ID.get(b).prio - SEASON_BY_ID.get(a).prio);
}

// Próxima ocorrência de cada época (a atual, se já começou), por ordem de início.
function upcoming(config, now = new Date()) {
  const date = localToday(config, now);
  return countrySeasons(config)
    .map((id) => {
      const range = currentOrNext(ruleFor(id, config.country), date);
      return range && { id, start: range[0], end: range[1], active: range[0] <= date };
    })
    .filter(Boolean)
    .sort((a, b) => a.start - b.start || SEASON_BY_ID.get(b.id).prio - SEASON_BY_ID.get(a.id).prio);
}

function nextSeason(config, now = new Date()) {
  return upcoming(config, now).find((s) => !s.active) || null;
}

// ---- Títulos ----
const item = (id) => POOLS.items[id];

// Faixa etária: usa a idade mínima do país (classificação etária guardada pelo `npm run update` com a
// chave do TMDB, em `ag`); sem ela, a dos EUA; sem nenhuma, uma estimativa pelos géneros.
const ADULT_GENRES = ['Horror', 'Thriller', 'Crime', 'War'];
function ageAllowed(it, countryCode, maxAge) {
  if (!maxAge) return true;
  const ages = it.ag || {};
  const known = ages[COUNTRY_CODES[countryCode]] ?? ages.US;
  if (known !== undefined) return known <= maxAge;
  const adult = ADULT_GENRES.some((g) => it.g.includes(g));
  if (maxAge <= 6) return !adult && (it.g.includes('Family') || it.g.includes('Animation'));
  if (maxAge <= 12) return !adult;
  return !it.g.includes('Horror');
}

// Títulos de uma época: os escritos à mão (pela ordem), os automáticos e os das épocas incluídas.
function seasonEntries(seasonId, type, seen = new Set()) {
  const season = SEASON_BY_ID.get(seasonId);
  const pool = POOLS.pools[seasonId] || { core: [], auto: [] };
  const out = [];
  const add = (id, core, rank) => {
    const it = item(id);
    if (!it || it.t !== type || seen.has(id)) return;
    seen.add(id);
    out.push({ id, it, core, rank });
  };
  pool.core.forEach((id, i) => add(id, true, i));
  pool.auto.forEach((id) => add(id, false, Infinity));
  for (const inc of season.include || []) {
    if (inc.types && !inc.types.includes(type)) continue;
    const incPool = POOLS.pools[inc.season] || { core: [], auto: [] };
    for (const id of [...incPool.core, ...incPool.auto]) {
      const it = item(id);
      if (it && inc.genres && !inc.genres.some((g) => it.g.includes(g))) continue;
      add(id, false, Infinity);
    }
  }
  return out;
}

const byPop = (a, b) => b.it.p - a.it.p || b.it.r - a.it.r;
const SORTS = {
  popular: byPop,
  rating: (a, b) => b.it.r - a.it.r || byPop(a, b),
  recent: (a, b) => (b.it.y || 0) - (a.it.y || 0) || byPop(a, b),
  classic: (a, b) => Number((a.it.y || 0) >= 2005) - Number((b.it.y || 0) >= 2005) || b.it.r - a.it.r || byPop(a, b),
};

function sortEntries(entries, order, seasonId) {
  if (SORTS[order]) return [...entries].sort(SORTS[order]);
  // Recomendada: os escritos à mão pela sua ordem, depois os outros (por popularidade ou mais recentes).
  const season = SEASON_BY_ID.get(seasonId);
  const rest = season && season.order === 'recent' ? SORTS.recent : byPop;
  return [...entries].sort((a, b) => Number(b.core) - Number(a.core) || a.rank - b.rank || rest(a, b));
}

// Lista final de um catálogo: as épocas pedidas (a primeira à frente), já filtradas e ordenadas.
// `genre` é um filtro do Descobrir ({ match: [...] }); com menos de 10 resultados junta o resto da época.
function catalogEntries({ seasonIds, type, config, genre }) {
  const seen = new Set();
  let entries = [];
  for (const id of seasonIds) entries.push(...sortEntries(seasonEntries(id, type, seen), config.order, id));
  if (!seasonIds.length) {
    entries = (POOLS.highlights[type] || []).map((id, rank) => ({ id, it: item(id), core: true, rank })).filter((e) => e.it);
    if (config.order !== 'rec') entries = sortEntries(entries, config.order);
  }
  if (config.age) entries = entries.filter((e) => ageAllowed(e.it, config.country, config.age));
  if (genre) {
    // Categoria escolhida no Descobrir: da melhor nota (IMDb) para a pior.
    const matches = entries.filter((e) => genre.match.some((g) => e.it.g.includes(g))).sort((x, y) => (y.it.r || 0) - (x.it.r || 0));
    entries = matches.length >= 10 ? matches : [...matches, ...entries.filter((e) => !matches.includes(e))];
  }
  return entries;
}

// Uma época só conta se tiver pelo menos MIN_ITEMS títulos desse tipo (com os filtros da pessoa).
const MIN_ITEMS = 10;
const hasContent = (id, type, config) => catalogEntries({ seasonIds: [id], type, config }).length >= MIN_ITEMS;

// Épocas da linha "Especial da Época" para filmes ou séries. Se as épocas ativas não tiverem títulos
// desse tipo, usa a época vizinha mais próxima que tenha (a que acabou há menos tempo ou a que começa
// mais cedo). Sem nenhuma época ativa, fica vazia ("Em Destaque").
function currentSeasons(config, type, now = new Date()) {
  const active = activeSeasons(config, now);
  const withContent = active.filter((id) => hasContent(id, type, config));
  if (withContent.length || !active.length) return withContent;
  const date = localToday(config, now);
  let best = null;
  for (const id of countrySeasons(config)) {
    if (active.includes(id) || id === 'sexta-13' || !hasContent(id, type, config)) continue;
    const rule = ruleFor(id, config.country);
    const prev = previous(rule, date);
    const next = currentOrNext(rule, date);
    for (const dist of [prev && daysBetween(prev[1], date), next && daysBetween(date, next[0])]) {
      if (dist !== null && dist !== undefined && (!best || dist < best.dist)) best = { id, dist };
    }
  }
  return best ? [best.id] : [];
}

module.exports = {
  SEASONS,
  SEASON_BY_ID,
  COUNTRIES,
  POOLS: () => POOLS,
  getCountry,
  ruleFor,
  seasonName,
  countrySeasons,
  localToday,
  activeSeasons,
  upcoming,
  nextSeason,
  catalogEntries,
  currentSeasons,
  hasContent,
  COUNTRY_CODES,
};
