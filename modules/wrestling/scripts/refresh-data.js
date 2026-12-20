#!/usr/bin/env node
// Actualiza os dados incluidos no repositorio (data/*.json) a partir do TMDB.
//
//   npm run refresh-data                 -> promocoes + eventos UFC
//   node scripts/refresh-data.js --shows -> so as promocoes
//   node scripts/refresh-data.js --ufc   -> so os eventos UFC
//   node scripts/refresh-data.js --docs  -> so os documentarios WWE (Cinemeta, sem chave)
//   node scripts/refresh-data.js --boxe  -> so os combates de boxe
//
// Precisa de TMDB_API_KEY (ou TMDB_ACCESS_TOKEN). Os dados ficam no repositorio
// para que os catalogos respondam de imediato em arranques a frio; em execucao o
// addon actualiza-se sozinho em segundo plano a partir da mesma fonte.
const fs = require('fs');
const path = require('path');

const tmdb = require('../lib/tmdb');
const store = require('../lib/store');
const imdbids = require('../lib/imdbids');
const imdbdataset = require('../lib/imdbdataset');
const documentaries = require('../lib/documentaries');
const boxing = require('../lib/boxing');
const { PROMOTIONS, WRESTLING_KEYS } = require('../lib/promotions');

const DATA_DIR = path.join(__dirname, '..', 'data');
const args = process.argv.slice(2);
const onlyShows = args.includes('--shows');
const onlyUfc = args.includes('--ufc');
const onlyDocs = args.includes('--docs');
const onlyBoxing = args.includes('--boxe');
const client = tmdb.client();

function write(name, value) {
  const file = path.join(DATA_DIR, name);
  fs.writeFileSync(file, `${JSON.stringify(value, null, 1)}\n`, 'utf8');
  console.log(`  -> ${name} (${(fs.statSync(file).size / 1024).toFixed(1)} KB)`);
}

function read(name, fallback) {
  try {
    return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8'));
  } catch (_) {
    return fallback;
  }
}

function resumo(list) {
  if (!list.length) return 'vazio';
  const poster = list.filter((i) => i.poster).length;
  const sinopse = list.filter((i) => i.summary).length;
  return `póster ${poster}/${list.length} | sinopse ${sinopse}/${list.length}`;
}

async function refreshShows() {
  console.log('A actualizar promoções (TMDB)...');
  const anterior = read('shows.json', {}) || {};
  const out = {};
  for (const key of Object.keys(PROMOTIONS)) {
    const data = await store.fetchPromotion(key, client);
    const previous = anterior[key] || { tv: [], movies: [] };
    if (!data.tv.length && !data.movies.length && (previous.tv || []).length) {
      console.log(`  ${key}: sem resposta, mantém o que estava guardado`);
      out[key] = previous;
      continue;
    }
    // Wrestling: os eventos em que o TMDB nao traz `imdb_id` levam com o id procurado
    // pelo nome no Cinemeta, senao nenhum addon de streams responde por eles.
    if (WRESTLING_KEYS.includes(key)) {
      const semId = data.movies.filter((m) => !m.imdb).length;
      if (semId) {
        const r = await imdbids.fillMissing(data.movies, key);
        data.movies = r.movies;
        console.log(`  ${key}: ids IMDb pelo Cinemeta -> ${r.encontrados} de ${semId} em falta`);
      }
    }

    out[key] = data;
    const grupos = store.buildFranchises(key, data.movies);
    console.log(
      `  ${key}: ${data.tv.length} programas | ${data.movies.length} eventos | ` +
        `${grupos.length} coleções por ano | ${resumo(data.movies)}`
    );
    if (grupos.length) {
      const topo = grupos
        .slice(0, 4)
        .map((g) => `${g.name} (${g.editions})`)
        .join(', ');
      console.log(`      ex.: ${topo}`);
    }
  }
  write('shows.json', out);
}

async function refreshUfc() {
  console.log('A actualizar eventos UFC (TMDB)...');
  const anterior = read('ufc-events.json', []) || [];
  const list = await store.fetchUfcEvents(client);
  if (!list.length) {
    console.log(`  sem resposta, mantém ${anterior.length} eventos guardados`);
    return;
  }
  console.log(
    `  ${list.length} eventos (${list[list.length - 1].date} a ${list[0].date}) | ${resumo(list)}`
  );
  write('ufc-events.json', list);
}

// Combates de boxe: so se guardam se a recolha correr bem (senao fica o que estava).
async function refreshBoxing() {
  console.log('A actualizar combates de boxe (TMDB)...');
  const anterior = read('boxing-events.json', []) || [];
  const list = await boxing.fetchBoxingEvents(client, { log: console.log });
  if (list.length < Math.max(100, anterior.length * 0.8)) {
    console.log(`  só ${list.length} combates (antes ${anterior.length}): mantém o que estava guardado`);
    return;
  }
  // IDs IMDb guardados antes (a pesquisa no Cinemeta e lenta) e, para os que faltam, pelo nome.
  const before = new Map(anterior.filter((e) => e.imdb).map((e) => [e.id, e.imdb]));
  let movies = list.map((e) => (e.imdb || !before.has(e.id) ? e : { ...e, imdb: before.get(e.id) }));
  // Primeiro a lista oficial de titulos do IMDb (a mais completa); se falhar, segue sem ela.
  try {
    const r = await imdbdataset.fillBoxing(movies);
    movies = r.movies;
    console.log(`  ids IMDb pela lista do IMDb -> ${r.encontrados} novos`);
  } catch (err) {
    console.log(`  lista do IMDb indisponivel (${err.message}): ficam os ids que ja havia`);
  }
  const semId = movies.filter((m) => !m.imdb).length;
  if (semId) {
    const usados = new Set(movies.map((m) => m.imdb).filter(Boolean));
    const r = await imdbids.fillMissing(movies, 'boxe');
    // Um id que ja e de outro combate (a mesma luta com duas fichas no TMDB) nao se repete.
    movies = r.movies.map((m, i) => (!movies[i].imdb && usados.has(m.imdb) ? movies[i] : m));
    console.log(`  ids IMDb pelo Cinemeta -> ${r.encontrados} de ${semId} em falta`);
  }
  console.log(`  ${movies.length} combates (${movies[movies.length - 1].date} a ${movies[0].date}) | IMDb ${movies.filter((m) => m.imdb).length} | ${resumo(movies)}`);
  write('boxing-events.json', movies);
}

async function refreshDocs() {
  console.log('A actualizar documentários WWE (Cinemeta)...');
  const list = await documentaries.resolveAll({ skipBaked: false });
  const faltam = documentaries.DOCUMENTARIES.filter(
    (doc) => !list.some((item) => item.key === documentaries.keyOf(doc))
  );
  if (!list.length) {
    console.log('  sem resposta, mantém o que estava guardado');
    return;
  }
  console.log(`  ${list.length} de ${documentaries.DOCUMENTARIES.length} encontrados | ${resumo(list)}`);
  if (faltam.length) console.log(`  não encontrados: ${faltam.map((d) => d.title).join('; ')}`);
  write('wwe-docs.json', list);
}

(async () => {
  if (onlyDocs) return refreshDocs();
  if (!client.enabled) {
    console.error(
      'Falta TMDB_API_KEY.\n' +
        'Cria a chave em https://www.themoviedb.org/settings/api e depois:\n' +
        '  PowerShell:  $env:TMDB_API_KEY = "a_tua_chave"\n' +
        '  bash:        export TMDB_API_KEY=a_tua_chave'
    );
    process.exit(1);
  }
  const started = Date.now();
  if (onlyBoxing) {
    await refreshBoxing();
    return;
  }
  if (!onlyUfc) await refreshShows();
  if (!onlyShows) await refreshUfc();
  if (!onlyShows && !onlyUfc) await refreshBoxing();
  if (!onlyShows && !onlyUfc) await refreshDocs();
  // Data da recolha: o addon usa-a para nao repetir a recolha em execucao antes de 24 h.
  write('meta.json', { generatedAt: new Date().toISOString() });
  console.log(`Concluído em ${((Date.now() - started) / 1000).toFixed(1)}s`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
