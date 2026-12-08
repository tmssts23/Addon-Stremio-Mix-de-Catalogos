// Documentários › Séries › "Polícia e Patrulhas": a lista das séries de polícia, patrulhas e fronteiras
// (COPS, Live PD, On Patrol: Live, Police Interceptors, Border Security…), em data/police-series.json.
// O TMDB não chega para isto com uma pesquisa só: muitas destas séries não têm palavras-chave (o Live PD,
// o On Patrol: Live, o Alaska State Troopers…) e umas estão como documentário, outras como reality.
// Por isso junta-se:
//   A. as séries com as palavras-chave de polícia (documentário ou reality);
//   B. as séries de crime + reality cujo nome ou palavras-chave são de polícia (sem os programas de
//      tribunal nem os de crimes reais, que têm o seu tema);
//   C. uma pesquisa pelos nomes destas séries (Live PD, On Patrol, Police Ten 7…);
//   D. algumas semelhantes escolhidas à mão (EXTRA_IDS), que nenhuma pesquisa apanha.
// Só séries já estreadas (ou sem data, as antigas), com capa e ID IMDb. Corre todos os dias no GitHub Actions.
// Uso: TMDB_API_KEY=… node tools/update-police.js
const fs = require('fs');
const path = require('path');

const KEY = process.env.TMDB_API_KEY || '';
const API = 'https://api.themoviedb.org/3';
const FILE = path.join(__dirname, '..', 'data', 'police-series.json');
const MAX_PAGES = 100;

// Palavras-chave do TMDB (procuradas pelo nome exato).
const KEYWORDS = ['police', 'law enforcement', 'traffic cop', 'police officer', 'police custody', 'british police', 'police patrol', 'patrol', 'police chase', 'bodycam', 'border patrol', 'traffic police', 'state trooper', 'highway patrol', 'sheriff', 'police investigation', 'politie', 'cops', 'swat team', 'police car'];
const KEYWORD_IDS = ['6149', '163081', '154781', '2296', '243753', '301189', '284946']; // as do tema até agora
// Nomes de séries de polícia (para as que não têm palavras-chave).
const SEARCHES = ['Live PD', 'On Patrol', 'Police Ten 7', 'PD Cam', 'Cops', 'Police', 'Patrol', 'Troopers', 'Border Security', 'Border Control', 'Border Force', 'Highway Patrol', 'Sheriffs', 'Traffic Cops', 'Motorway Cops', 'Police Interceptors', 'Night Patrol', 'Bodycam', 'Body Cam', 'Policías', 'Polizei', 'Politi', 'Poliisit'];
// Nome de série de polícia. Nas de crime + reality (B), também "… Law" (North Woods Law, Lone Star Law).
const POLICE_NAME = /\b(police|policing|polic[ií]as?|polizei\w*|politi|politiet|politijagt|politistationen|polisen|poliisi|poliisit|cops?|coppers|patrol\w*|pd|troopers?|sheriffs?|lawman|border ?(security|control|force|patrol|wars)|borderforce|custody|interceptors|body ?cam|swat|k-?9)\b/i;
// Semelhantes que nenhuma pesquisa apanha (sem palavras-chave nem nome de polícia, ou com outros
// géneros no TMDB): Live Rescue, 60 Days In, World's Wildest Police Videos, To Catch a Predator, The
// Force, Rugged Justice, Manhunters: Fugitive Task Force, Inside the FBI: New York.
const EXTRA_IDS = [88744, 65854, 3944, 15095, 20334, 64821, 16357, 71489];
const LAW_NAME = /\blaw$/i;
// Palavras-chave de patrulha (só "police" não chega: também está em muitos documentários de crimes).
const PATROL_KEYWORD = /patrol|police officer|police chase|bodycam|traffic cop|traffic police|police custody|trooper|sheriff|border|first responders|emergency call|\bcops?\b|swat/i;
// Crimes reais (têm o seu tema), tribunais e prisões não são patrulhas.
const TRUE_CRIME = /true crime|serial killer|murder|homicide|cold case|unsolved|killer/i;
const NOT_POLICE = /\bcourt|judge|courtroom|tribunal/i;
const DOC_OR_REALITY = (genres) => genres.includes(99) || genres.includes(10764);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(p, params = {}) {
  const url = `${API}${p}?${new URLSearchParams({ ...params, api_key: KEY })}`;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(url);
      if (res.status === 404) return null;
      if (res.status === 429 || res.status >= 500) {
        await sleep(2000 * (attempt + 1));
        continue;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch {
      await sleep(2000 * (attempt + 1));
    }
  }
  throw new Error(`TMDB não respondeu: ${p}`);
}
async function pool(list, limit, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, async () => {
    while (next < list.length) {
      const i = next++;
      await fn(list[i]);
    }
  }));
}
async function allPages(p, params) {
  const out = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const d = await get(p, { ...params, page: String(page) });
    if (!d) break;
    out.push(...(d.results || []));
    if (page >= (d.total_pages || 1)) break;
  }
  return out;
}

async function main() {
  if (!KEY) throw new Error('Falta TMDB_API_KEY');
  const today = new Date().toISOString().slice(0, 10);
  const base = { include_adult: 'false', 'first_air_date.lte': today, sort_by: 'vote_count.desc' };
  const found = new Map(); // id do TMDB -> resultado
  const add = (r, why) => {
    if (!found.has(r.id)) found.set(r.id, { r, why });
  };

  // A. Palavras-chave de polícia.
  const ids = new Set(KEYWORD_IDS);
  for (const name of KEYWORDS) {
    const d = await get('/search/keyword', { query: name });
    for (const k of (d && d.results) || []) if (k.name.toLowerCase() === name) ids.add(String(k.id));
  }
  const a = await allPages('/discover/tv', { ...base, with_genres: '99|10764', with_keywords: [...ids].join('|') });
  a.forEach((r) => add(r, 'A'));

  // B. Crime + reality.
  const b = await allPages('/discover/tv', { ...base, with_genres: '80,10764' });
  b.forEach((r) => add(r, 'B'));

  // C. Pesquisa pelos nomes (documentário ou reality, com nome de polícia).
  for (const q of SEARCHES) {
    const results = await allPages('/search/tv', { query: q, include_adult: 'false' });
    for (const r of results) {
      // Documentário ou reality; ou sem género nenhum no TMDB (ex.: Live PD Presents: Women On Patrol).
      const genres = r.genre_ids || [];
      if (genres.length && !DOC_OR_REALITY(genres)) continue;
      if (!(POLICE_NAME.test(r.name) || POLICE_NAME.test(r.original_name))) continue;
      // Sem data (séries antigas, ex.: Police Ten 7) também entram; só as que ainda não estrearam não.
      if (r.first_air_date && r.first_air_date > today) continue;
      add(r, 'C');
    }
  }

  // D. As semelhantes escolhidas à mão.
  const extras = [];
  for (const id of EXTRA_IDS) {
    const d = await get(`/tv/${id}`);
    if (d) extras.push({ ...d, genre_ids: (d.genres || []).map((g) => g.id) });
  }

  // Filtro comum: nome de polícia ou palavras-chave de patrulha; sem tribunais nem crimes reais.
  const keep = new Map();
  await pool([...found.values()], 8, async (item) => {
    const { r, why } = item;
    const named = POLICE_NAME.test(r.name) || POLICE_NAME.test(r.original_name) || (why === 'B' && LAW_NAME.test(r.name));
    if (NOT_POLICE.test(r.name) || NOT_POLICE.test(r.original_name)) return;
    const kw = await get(`/tv/${r.id}/keywords`);
    const names = ((kw && kw.results) || []).map((k) => k.name);
    if (names.some((n) => NOT_POLICE.test(n))) return;
    if (!named && names.some((n) => TRUE_CRIME.test(n))) return;
    // Sem género no TMDB: só se o tipo for reality ou documentário (não ficção, ex.: Space Patrol).
    if (!(r.genre_ids || []).length) {
      const d = await get(`/tv/${r.id}`);
      if (!d || !['Reality', 'Documentary'].includes(d.type)) return;
    }
    if (named || names.some((n) => PATROL_KEYWORD.test(n))) keep.set(r.id, item);
  });
  extras.forEach((r) => keep.set(r.id, { r, why: 'D' }));

  // Só com capa e ID IMDb.
  const out = [];
  await pool([...keep.values()], 8, async ({ r, why }) => {
    if (!r.poster_path) return;
    const ext = await get(`/tv/${r.id}/external_ids`);
    if (!ext || !ext.imdb_id) return;
    out.push({ id: r.id, imdb: ext.imdb_id, name: r.name, date: r.first_air_date || '', votes: r.vote_count || 0, rating: r.vote_average || 0, poster: r.poster_path, backdrop: r.backdrop_path || '', src: why });
  });
  out.sort((x, y) => y.votes - x.votes || x.id - y.id);
  if (out.length < 50) throw new Error(`Só ${out.length} séries: o TMDB falhou? Fica a lista que já havia.`);
  fs.writeFileSync(FILE, `${JSON.stringify(out)}\n`);
  console.log(`[Polícia e Patrulhas] ${out.length} séries (A ${out.filter((x) => x.src === 'A').length}, B ${out.filter((x) => x.src === 'B').length}, C ${out.filter((x) => x.src === 'C').length}, à mão ${out.filter((x) => x.src === 'D').length}). Gravado em ${path.relative(process.cwd(), FILE)}`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
