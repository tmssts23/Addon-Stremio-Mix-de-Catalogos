// Gera data/pools.json, os títulos de cada época, a partir de:
//   - as listas escritas à mão em data/seasons.js (o ID IMDb de cada título encontra-se no Cinemeta);
//   - as fontes automáticas de data/sources.js: o Wikidata (filmes e séries com o género ou o tema
//     da época) e os géneros do Cinemeta, sem chave;
//   - o Cinemeta, para os géneros, a nota, o ano e a popularidade de cada título;
//   - "Em Destaque" (quando não há época): os mais populares do Cinemeta.
// Opcional: com a variável TMDB_API_KEY, vai também buscar ao TMDB os títulos traduzidos e as
// classificações etárias de cada país (para a faixa etária). Sem ela, a faixa etária usa os géneros.
//
// Uso: npm run update
//      npm run update -- --dry     (não grava, só mostra o resumo)
const fs = require('fs');
const path = require('path');

const SEASONS = require('../data/seasons');
const COUNTRIES = require('../data/countries');
const SOURCES = require('../data/sources');

const DATA = path.join(__dirname, '..', 'data');
const POOLS_FILE = path.join(DATA, 'pools.json');
const RESOLVED_FILE = path.join(DATA, 'resolved.json');
const CINEMETA = 'https://v3-cinemeta.strem.io';
const WDQS = 'https://query.wikidata.org/sparql';
const TMDB = 'https://api.themoviedb.org/3';
const TMDB_KEY = process.env.TMDB_API_KEY || '';
const USER_AGENT = 'EspecialDaEpocaAddon/1.0 (addon Stremio/Nuvio; atualizacao diaria de catalogos)';
const DRY = process.argv.includes('--dry');
const WIKIDATA_LIMIT = 500; // por fonte, os mais conhecidos (nº de artigos na Wikipédia)
const POOL_LIMIT = 400; // títulos automáticos por época e por tipo, além dos escritos à mão
const MIN_RATING = 5.5; // nota IMDb mínima dos títulos automáticos
const THIS_YEAR = new Date().getUTCFullYear();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

async function getJson(url, headers = {}) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, ...headers } });
      if (res.status === 404) return null;
      if (res.status === 429 || res.status >= 500) {
        await sleep((Number(res.headers.get('retry-after')) || 3 * (attempt + 1)) * 1000);
        continue;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch {
      await sleep(2000 * (attempt + 1));
    }
  }
  return null;
}

// Corre `fn` sobre a lista com `limit` pedidos ao mesmo tempo.
async function pool(list, limit, fn) {
  const out = new Array(list.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, list.length) }, async () => {
      while (next < list.length) {
        const i = next++;
        out[i] = await fn(list[i], i);
      }
    }),
  );
  return out;
}

const normalize = (text) =>
  String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const yearOf = (value) => parseInt(String(value || '').slice(0, 4), 10) || null;

// ---- Listas escritas à mão: "Título|ano", "S:Título|ano" ou um ID "tt…" ----
function parseTitle(entry) {
  const series = entry.startsWith('S:');
  const text = series ? entry.slice(2) : entry;
  const type = series ? 'series' : 'movie';
  if (/^tt\d+$/.test(text)) return { type, id: text };
  const [name, year] = text.split('|');
  return { type, name, year: Number(year) || null };
}

async function resolveTitle(entry, resolved) {
  const t = parseTitle(entry);
  if (t.id) return t;
  const key = `${t.type}:${t.name}|${t.year}`;
  if (resolved[key]) return { ...t, id: resolved[key] };
  const data = await getJson(`${CINEMETA}/catalog/${t.type}/top/search=${encodeURIComponent(t.name)}.json`);
  const metas = (data && data.metas) || [];
  const wanted = normalize(t.name);
  const score = (m) => {
    const y = yearOf(m.releaseInfo || m.year);
    if (t.year && (!y || Math.abs(y - t.year) > 1)) return -1;
    const n = normalize(m.name);
    let s = t.year && y === t.year ? 2 : 1;
    if (n === wanted) s += 3;
    else if (n.includes(wanted) || wanted.includes(n)) s += 2;
    return s;
  };
  const best = metas
    .map((m, i) => ({ m, s: score(m) - i * 0.01 }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)[0];
  if (!best) return { ...t, id: null };
  resolved[key] = best.m.id;
  return { ...t, id: best.m.id };
}

// ---- Wikidata ----
async function sparql(query) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(WDQS, {
      method: 'POST',
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `format=json&query=${encodeURIComponent(query)}`,
    }).catch(() => null);
    if (!res || res.status === 429 || res.status >= 500) {
      await sleep(Math.min(Number(res && res.headers.get('retry-after')) || 15 * (attempt + 1), 120) * 1000);
      continue;
    }
    if (!res.ok) throw new Error(`Wikidata: ${res.status} ${(await res.text()).slice(0, 200)}`);
    return (await res.json()).results.bindings;
  }
  throw new Error('Wikidata: não respondeu depois de 4 tentativas');
}

// Filmes (Q11424) e séries (Q5398426) com a propriedade, sem documentários (Q93204) nem curtas (Q24862).
function wikidataQuery(link) {
  const [prop, entity] = link.split(':');
  return `SELECT ?imdb ?kind (MAX(?links) AS ?sl) WHERE {
    ?item wdt:${prop} wd:${entity}; wdt:P345 ?imdb; wikibase:sitelinks ?links.
    FILTER(STRSTARTS(?imdb, "tt"))
    { ?item wdt:P31/wdt:P279* wd:Q11424. BIND("movie" AS ?kind) }
    UNION
    { ?item wdt:P31/wdt:P279* wd:Q5398426. BIND("series" AS ?kind) }
    FILTER NOT EXISTS { ?item (wdt:P31|wdt:P136)/wdt:P279* ?bad. VALUES ?bad { wd:Q93204 wd:Q24862 } }
  } GROUP BY ?imdb ?kind ORDER BY DESC(?sl) LIMIT ${WIKIDATA_LIMIT}`;
}

// ---- Cinemeta ----
async function cinemetaMeta(type, id) {
  const data = await getJson(`${CINEMETA}/meta/${type}/${id}.json`);
  return data && data.meta && data.meta.name ? data.meta : null;
}

// Os mais populares de um género (5 páginas de 50).
const GENRE_CACHE = new Map();
async function cinemetaGenre(type, genre) {
  const key = `${type}|${genre}`;
  if (!GENRE_CACHE.has(key)) {
    const pages = await Promise.all(
      [0, 50, 100, 150, 200].map((skip) =>
        getJson(`${CINEMETA}/catalog/${type}/top/genre=${encodeURIComponent(genre)}${skip ? `&skip=${skip}` : ''}.json`),
      ),
    );
    GENRE_CACHE.set(key, pages.flatMap((p) => (p && p.metas) || []).map((m) => m.id).filter((id) => /^tt\d+$/.test(id)));
  }
  return GENRE_CACHE.get(key);
}

async function cinemetaTop(type) {
  const pages = await Promise.all([0, 50].map((skip) => getJson(`${CINEMETA}/catalog/${type}/top${skip ? `/skip=${skip}` : ''}.json`)));
  return pages.flatMap((p) => (p && p.metas) || []).map((m) => m.id).filter((id) => /^tt\d+$/.test(id));
}

// ---- TMDB (opcional) ----
// Idade mínima de cada classificação etária, por país. As que têm número ("M/12", "16", "6+") lêem-se
// diretamente; estas são as que não têm.
const CERT_AGES = {
  ALL: { T: 0, TP: 0, A: 0, AA: 0, L: 0, U: 0, APTA: 0, G: 0, 'TV-Y': 0, 'TV-G': 0, 'TV-Y7': 7, PG: 10, 'TV-PG': 10, 'PG-13': 13, 'TV-14': 14, R: 17, 'TV-MA': 17, 'NC-17': 18 },
  GB: { PG: 8, '12A': 12 },
  MX: { A: 0, B: 12, B15: 15, C: 18, D: 18 },
  IT: { VM14: 14, VM18: 18 },
  ES: { A: 0 },
};
// Línguas dos posters guardados por título (as 6 línguas do addon).
const POSTER_LANGS = ['pt', 'en', 'es', 'fr', 'it', 'de'];
const CERT_COUNTRIES = ['PT', 'BR', 'ES', 'FR', 'IT', 'DE', 'GB', 'US', 'MX'];
function certAge(country, cert) {
  const text = String(cert).trim().toUpperCase();
  const table = { ...CERT_AGES.ALL, ...(CERT_AGES[country] || {}) };
  if (table[text] !== undefined) return table[text];
  const num = text.match(/(\d{1,2})/);
  return num ? Number(num[1]) : undefined;
}
const REGIONS = [...new Set(Object.values(COUNTRIES).map((c) => c.region).filter(Boolean))];

// Categorias procuradas uma a uma em cada época (géneros do TMDB). Sem isto, os 100 mais populares de uma
// época eram quase só comédias e filmes de família, e categorias como ação ou terror ficavam curtas.
const KEYWORD_GENRES = {
  movie: [28, 12, 16, 35, 80, 18, 10751, 14, 878, 36, 27, 10402, 9648, 10749, 53, 10752, 37],
  tv: [10759, 16, 35, 80, 18, 10751, 10762, 9648, 10765, 10768, 37],
};
const GENRE_PAGES = 2; // até 40 por categoria
const GENRE_MIN_VOTES = { movie: 30, tv: 10 }; // sem títulos quase desconhecidos

// Filmes e séries do TMDB com alguma das palavras-chave, já com o ID IMDb: os mais populares (até 5
// páginas de cada tipo) e, a seguir, os mais populares de cada categoria.
async function tmdbKeywordTitles(keywords) {
  const auth = TMDB_KEY.length > 40 ? { Authorization: `Bearer ${TMDB_KEY}` } : {};
  const key = auth.Authorization ? '' : `api_key=${TMDB_KEY}&`;
  const out = [];
  for (const [media, type] of [['movie', 'movie'], ['tv', 'series']]) {
    const tmdbIds = [];
    const base = `${TMDB}/discover/${media}?${key}with_keywords=${keywords.join('|')}&sort_by=popularity.desc&include_adult=false`;
    for (let page = 1; page <= 5; page++) {
      const data = await getJson(`${base}&vote_count.gte=${media === 'tv' ? 3 : 10}&page=${page}`, auth);
      if (!data) break;
      tmdbIds.push(...(data.results || []).map((r) => r.id));
      if (page >= (data.total_pages || 1)) break;
    }
    for (const genre of KEYWORD_GENRES[media]) {
      for (let page = 1; page <= GENRE_PAGES; page++) {
        const data = await getJson(`${base}&with_genres=${genre}&vote_count.gte=${GENRE_MIN_VOTES[media]}&page=${page}`, auth);
        if (!data) break;
        for (const r of data.results || []) if (!tmdbIds.includes(r.id)) tmdbIds.push(r.id);
        if (page >= (data.total_pages || 1)) break;
      }
    }
    const imdb = await pool(tmdbIds, 10, async (id) => {
      const ext = await getJson(`${TMDB}/${media}/${id}/external_ids?${key}`.replace(/[?&]$/, ''), auth);
      return ext && ext.imdb_id;
    });
    imdb.forEach((id) => {
      if (id && /^tt\d+$/.test(id)) out.push({ id, type });
    });
  }
  return out;
}

async function tmdbDetails(type, imdbId) {
  const auth = TMDB_KEY.length > 40 ? { Authorization: `Bearer ${TMDB_KEY}` } : {};
  const key = auth.Authorization ? '' : `api_key=${TMDB_KEY}&`;
  const found = await getJson(`${TMDB}/find/${imdbId}?${key}external_source=imdb_id`, auth);
  const hit = found && (type === 'movie' ? found.movie_results : found.tv_results)[0];
  if (!hit) return null;
  const kind = type === 'movie' ? 'movie' : 'tv';
  const extra = type === 'movie' ? 'translations,release_dates,images' : 'translations,content_ratings,images';
  const d = await getJson(`${TMDB}/${kind}/${hit.id}?${key}append_to_response=${extra}&include_image_language=${POSTER_LANGS.join(',')}`, auth);
  if (!d) return null;
  // Poster em cada língua (o mais votado), quando é diferente do poster principal.
  const posters = {};
  for (const lang of POSTER_LANGS) {
    const best = ((d.images && d.images.posters) || []).filter((p) => p.iso_639_1 === lang).sort((a, b) => b.vote_average - a.vote_average || b.vote_count - a.vote_count)[0];
    if (best && best.file_path !== d.poster_path) posters[lang] = best.file_path;
  }
  const names = {};
  for (const tr of (d.translations && d.translations.translations) || []) {
    const code = `${tr.iso_639_1}-${tr.iso_3166_1}`;
    const title = tr.data && (tr.data.title || tr.data.name);
    if (title && REGIONS.includes(code)) names[code] = title;
  }
  const certs = {};
  if (type === 'movie') {
    for (const r of (d.release_dates && d.release_dates.results) || []) {
      const c = (r.release_dates || []).map((x) => x.certification).find(Boolean);
      if (c) certs[r.iso_3166_1] = c;
    }
  } else {
    for (const r of (d.content_ratings && d.content_ratings.results) || []) if (r.rating) certs[r.iso_3166_1] = r.rating;
  }
  const ages = {};
  for (const country of CERT_COUNTRIES) {
    const age = certs[country] !== undefined ? certAge(country, certs[country]) : undefined;
    if (age !== undefined) ages[country] = age;
  }
  return { names, ages, tmdbPop: d.popularity, poster: d.poster_path || '', posters };
}

async function main() {
  const resolved = readJson(RESOLVED_FILE, {});
  const wanted = new Map(); // id -> { type, curated }
  const seasonSources = {};
  const missing = [];

  // 1. Listas escritas à mão
  for (const season of SEASONS) {
    const titles = await pool(season.titles || [], 6, (entry) => resolveTitle(entry, resolved));
    seasonSources[season.id] = { core: [], kw: [], auto: [] };
    titles.forEach((t, i) => {
      if (!t.id) return missing.push(`${season.id}: ${season.titles[i]}`);
      seasonSources[season.id].core.push(t.id);
      wanted.set(t.id, { type: t.type, curated: true });
    });
  }

  // 2. Wikidata. Se uma consulta falhar (o Wikidata às vezes demora demasiado ou limita os pedidos), a
  // época mantém os títulos automáticos que já tinha, para as listas não encolherem.
  const previous = readJson(POOLS_FILE, { items: {}, pools: {} });
  for (const season of SEASONS) {
    let failed = false;
    for (const link of (SOURCES[season.id] || {}).wikidata || []) {
      try {
        const rows = await sparql(wikidataQuery(link));
        for (const row of rows) {
          const id = row.imdb.value;
          seasonSources[season.id].auto.push(id);
          if (!wanted.has(id)) wanted.set(id, { type: row.kind.value, curated: false });
        }
        console.log(`[Wikidata] ${season.id} ${link}: ${rows.length}`);
      } catch (err) {
        failed = true;
        console.warn(`[Wikidata] ${season.id} ${link}: ${err.message}`);
      }
      await sleep(1500);
    }
    if (failed) {
      const old = (previous.pools[season.id] || {}).auto || [];
      for (const id of old) {
        const it = previous.items[id];
        if (!it) continue;
        seasonSources[season.id].auto.push(id);
        if (!wanted.has(id)) wanted.set(id, { type: it.t, curated: false });
      }
      console.warn(`[Wikidata] ${season.id}: falhou uma consulta, mantêm-se os ${old.length} títulos automáticos anteriores`);
    }
  }

  // 2b. Géneros do Cinemeta
  for (const season of SEASONS) {
    for (const genre of (SOURCES[season.id] || {}).cinemeta || []) {
      for (const type of ['movie', 'series']) {
        for (const id of await cinemetaGenre(type, genre)) {
          seasonSources[season.id].auto.push(id);
          if (!wanted.has(id)) wanted.set(id, { type, curated: false });
        }
      }
      console.log(`[Cinemeta] ${season.id} ${genre}`);
    }
  }

  // 2c. Palavras-chave do TMDB (com TMDB_API_KEY): as fontes mais certeiras de cada época.
  if (TMDB_KEY) {
    for (const season of SEASONS) {
      const keywords = (SOURCES[season.id] || {}).tmdb || [];
      if (!keywords.length) continue;
      const found = await tmdbKeywordTitles(keywords);
      for (const { id, type } of found) {
        seasonSources[season.id].kw.push(id);
        if (!wanted.has(id)) wanted.set(id, { type, curated: false });
      }
      console.log(`[TMDB] ${season.id} palavras-chave ${keywords.join(',')}: ${found.length}`);
    }
  }

  // 3. Em Destaque
  const highlights = {};
  for (const type of ['movie', 'series']) {
    highlights[type] = await cinemetaTop(type);
    for (const id of highlights[type]) if (!wanted.has(id)) wanted.set(id, { type, curated: false });
  }

  // 4. Dados de cada título no Cinemeta (e no TMDB, se houver chave)
  const ids = [...wanted.keys()];
  console.log(`[Cinemeta] ${ids.length} títulos…`);
  const items = {};
  let done = 0;
  await pool(ids, 10, async (id) => {
    const info = wanted.get(id);
    const meta = await cinemetaMeta(info.type, id);
    if (++done % 250 === 0) console.log(`[Cinemeta] ${done}/${ids.length}`);
    if (!meta || !meta.poster) return;
    const genres = meta.genres || meta.genre || [];
    const year = yearOf(meta.releaseInfo || meta.year);
    const rating = Number(meta.imdbRating) || 0;
    if (!info.curated) {
      if (!year || year > THIS_YEAR) return;
      if (rating < MIN_RATING) return;
      if (genres.includes('Documentary') || genres.includes('Short') || genres.includes('Reality-TV')) return;
    }
    const pops = meta.popularities || {};
    const item = { t: info.type, n: meta.name, y: year, g: genres, r: rating, p: Math.round((pops.moviedb || 0) * 10) / 10};
    if (TMDB_KEY) {
      const extra = await tmdbDetails(info.type, id);
      if (extra) {
        if (Object.keys(extra.names).length) item.l = extra.names;
        if (Object.keys(extra.ages).length) item.ag = extra.ages;
        if (!item.p && extra.tmdbPop) item.p = Math.round(extra.tmdbPop * 10) / 10;
        // Poster do TMDB: alguns títulos não têm poster no serviço de imagens do Cinemeta.
        if (extra.poster) item.pp = extra.poster;
        // Poster em cada língua (quando é diferente do principal).
        if (Object.keys(extra.posters).length) item.pl = extra.posters;
      }
    }
    items[id] = item;
  });

  // 5. Junta tudo por época
  const pools = {};
  for (const season of SEASONS) {
    const src = seasonSources[season.id];
    // Primeiro os escritos à mão (pela sua ordem), depois os das palavras-chave do TMDB (por popularidade).
    const curated = [...new Set(src.core)].filter((id) => items[id]);
    const kwAll = [...new Set(src.kw)].filter((id) => items[id] && !curated.includes(id)).sort((a, b) => items[b].p - items[a].p);
    const kw = ['movie', 'series'].flatMap((type) => kwAll.filter((id) => items[id].t === type).slice(0, POOL_LIMIT));
    const core = [...curated, ...kw];
    const coreSet = new Set(core);
    const autoAll = [...new Set(src.auto)].filter((id) => items[id] && !coreSet.has(id)).sort((a, b) => items[b].p - items[a].p);
    const auto = ['movie', 'series'].flatMap((type) => autoAll.filter((id) => items[id].t === type).slice(0, POOL_LIMIT));
    pools[season.id] = { core, auto };
  }
  const usedIds = new Set([...Object.values(pools).flatMap((p) => [...p.core, ...p.auto]), ...highlights.movie, ...highlights.series]);
  const finalItems = Object.fromEntries(Object.entries(items).filter(([id]) => usedIds.has(id)).sort(([a], [b]) => a.localeCompare(b)));
  const out = {
    updated: new Date().toISOString(),
    tmdb: Boolean(TMDB_KEY),
    items: finalItems,
    pools,
    highlights: { movie: highlights.movie.filter((id) => finalItems[id]), series: highlights.series.filter((id) => finalItems[id]) },
  };

  console.log('\nÉpoca                filmes   séries');
  for (const season of SEASONS) {
    const all = [...pools[season.id].core, ...pools[season.id].auto];
    const count = (type) => all.filter((id) => items[id].t === type).length;
    console.log(`${season.id.padEnd(20)}${String(count('movie')).padStart(7)}${String(count('series')).padStart(9)}`);
  }
  console.log(`Em Destaque: ${out.highlights.movie.length} filmes, ${out.highlights.series.length} séries. Total: ${Object.keys(finalItems).length} títulos.`);
  if (missing.length) console.log(`\nNão encontrados no Cinemeta (${missing.length}) — corrige o título/ano ou põe o ID tt…:\n  ${missing.join('\n  ')}`);

  if (DRY) return;
  fs.writeFileSync(POOLS_FILE, `${JSON.stringify(out)}\n`);
  fs.writeFileSync(RESOLVED_FILE, `${JSON.stringify(Object.fromEntries(Object.entries(resolved).sort()), null, 1)}\n`);
  console.log(`\nGravado em ${path.relative(process.cwd(), POOLS_FILE)}`);
  if (TMDB_KEY) await enrichSagas();
}

// Sagas e Coleções (modules/sagas): o nome em cada língua e o poster do TMDB de cada título, em
// data/sagas-tmdb.json. O hub.js usa-os quando mostra as sagas. Precisa de TMDB_API_KEY.
const SAGAS_TMDB_FILE = path.join(DATA, 'sagas-tmdb.json');
async function enrichSagas() {
  let sagas;
  let views;
  try {
    sagas = require('../modules/sagas/lib/sagas');
    views = require('../modules/sagas/lib/views');
  } catch {
    console.warn('[Sagas] modules/sagas não existe: corre "npm run sync" primeiro.');
    return;
  }
  const list = new Map();
  for (const saga of sagas) {
    for (const key of ['all', 'default', 'upcoming']) {
      for (const it of views.viewItems(saga, key)) if (/^tt\d+$/.test(it.id)) list.set(it.id, it.type);
    }
  }
  const old = readJson(SAGAS_TMDB_FILE, {});
  const out = {};
  const ids = [...list.keys()];
  console.log(`\n[Sagas] ${ids.length} títulos no TMDB…`);
  await pool(ids, 10, async (id) => {
    const extra = await tmdbDetails(list.get(id), id);
    if (extra) {
      const item = {};
      if (Object.keys(extra.names).length) item.l = extra.names;
      if (extra.poster) item.pp = extra.poster;
      if (Object.keys(extra.posters).length) item.pl = extra.posters;
      // Idade mínima por país (classificação etária), para a faixa etária das Sagas.
      if (Object.keys(extra.ages).length) item.ag = extra.ages;
      if (Object.keys(item).length) out[id] = item;
    } else if (old[id]) {
      out[id] = old[id]; // o TMDB não respondeu agora: fica o que já havia
    }
  });
  const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(SAGAS_TMDB_FILE, `${JSON.stringify(sorted)}\n`);
  console.log(`[Sagas] ${Object.keys(sorted).length} títulos com dados do TMDB. Gravado em ${path.relative(process.cwd(), SAGAS_TMDB_FILE)}`);
}

// "node tools/update.js --sagas": só os dados do TMDB das Sagas (nomes, posters e idades).
(process.argv.includes('--sagas') ? enrichSagas() : main()).catch((err) => {
  console.error(err);
  process.exit(1);
});
