// Documentários › Séries › "Serviços de Emergência": as séries de polícia, bombeiros, emergência médica,
// hospitais e salvamento (COPS, Live PD, On Patrol: Live, Border Security, 24 Hours in A&E, Paramedics,
// Bondi Rescue, Feuer & Flamme…), em data/emergency-series.json.
// O TMDB não chega para isto com uma pesquisa só: muitas destas séries não têm palavras-chave (o Live PD,
// o On Patrol: Live, o Alaska State Troopers…) e umas estão como documentário, outras como reality.
// Por isso junta-se:
//   A. as séries com palavras-chave de polícia, bombeiros, emergência e hospitais (documentário ou reality);
//   B. as séries de crime + reality cujo nome ou palavras-chave são de polícia;
//   C. uma pesquisa pelos nomes destas séries (Live PD, Police Ten 7, Paramedics, Feuerwehr, Bondi Rescue…);
//   D. algumas semelhantes escolhidas à mão (EXTRA_IDS), que nenhuma pesquisa apanha.
// Sem tribunais nem crimes reais (têm o seu tema) e sem programas de animais, de casas, de restaurantes…
// Só séries já estreadas (ou sem data, as antigas), com capa e ID IMDb. Corre todos os dias no GitHub
// Actions. Uso: TMDB_API_KEY=… node tools/update-emergency.js
const fs = require('fs');
const path = require('path');

const KEY = process.env.TMDB_API_KEY || '';
const API = 'https://api.themoviedb.org/3';
const FILE = path.join(__dirname, '..', 'data', 'emergency-series.json');
const MAX_PAGES = 100;

// Palavras-chave do TMDB (procuradas pelo nome exato), mais as de lib/docs-catalogs.js.
const KEYWORDS = [
  // polícia
  'police', 'law enforcement', 'traffic cop', 'police officer', 'police custody', 'british police', 'police patrol', 'patrol', 'police chase', 'bodycam', 'border patrol', 'traffic police', 'state trooper', 'highway patrol', 'sheriff', 'police investigation', 'politie', 'cops', 'swat team', 'police car',
  // bombeiros, emergência médica, hospitais e salvamento
  'firefighter', 'firefighters', 'fire department', 'fire brigade', 'fire station', 'paramedic', 'ambulance', 'emergency room', 'emergency services', 'emergency', 'first responders', 'hospital', 'trauma center', 'search and rescue', 'coast guard', 'lifeguard', 'rescue helicopter', 'mountain rescue', 'sea rescue', 'air ambulance', 'emergency medicine',
];
const KEYWORD_IDS = ['6149', '163081', '154781', '2296', '243753', '301189', '284946'];
// Nomes destas séries (para as que não têm palavras-chave).
const SEARCHES = [
  'Live PD', 'On Patrol', 'Police Ten 7', 'PD Cam', 'Cops', 'Police', 'Patrol', 'Troopers', 'Border Security', 'Border Control', 'Border Force', 'Highway Patrol', 'Sheriffs', 'Traffic Cops', 'Motorway Cops', 'Police Interceptors', 'Night Patrol', 'Bodycam', 'Body Cam', 'Policías', 'Polizei', 'Politi', 'Poliisit',
  'Firefighters', 'Fire Rescue', 'Fire Department', 'Fire Brigade', 'Feuerwehr', 'Brandweer', 'Bombeiros', 'Bomberos', 'Pompiers', 'Paramedics', 'Ambulance', 'Emergency', 'A&E', 'Hospital', 'Trauma', 'Urgences', 'Urgencias', 'Lifeguard', 'Coast Guard', 'Air Ambulance', 'Search and Rescue', 'Mountain Rescue', 'Sea Rescue', 'Bondi Rescue', 'Rettung', '911', '999', '112',
  'Air Rescue', 'Ice Road Rescue', 'Heavy Rescue', 'Extreme Rescue', 'Rescue Cam', 'Everest Rescue', 'Critical Rescue', 'Yukon Rescue', 'Helicopter Rescue', 'ER', 'Junior Doctors', 'Flying Doctors', 'Bushfire', 'Wildfire', 'Contraband', 'Urgence', "Appel d'urgence", 'NYPD', 'LAPD', 'FDNY',
];
// Nome de série de polícia, bombeiros, emergência ou hospital. Nas de crime + reality (B), também
// "… Law" (North Woods Law, Lone Star Law).
const EMERGENCY_NAME = new RegExp(
  [
    // polícia
    'police', 'policing', 'polic[ií]as?', 'polizei\\w*', 'politi', 'politiet', 'politijagt', 'politistationen', 'polisen', 'poliisi', 'poliisit', 'cops?', 'coppers', 'patrol\\w*', 'pd', 'nypd', 'lapd', 'troopers?', 'sheriffs?', 'lawman', 'border ?(security|control|force|patrol|wars)', 'borderforce', 'custody', 'interceptors', 'body ?cam', 'swat', 'k-?9', 'contraband',
    // bombeiros
    'fire ?fighters?', 'firefighting', 'fire (department|brigade|station|crew|rescue|service|house)', 'firehouse', 'bombeiros?', 'bomberos', 'pompiers?', 'sapeurs', 'feuerwehr\\w*', 'feuerwache', 'brandweer', 'brandm[aä]n\\w*', 'vigili del fuoco', 'fdny', 'lafd', 'bushfires?', 'wildfires?', 'firestorm',
    // emergência médica e hospitais
    'paramedics?', 'ambulance\\w*', 'ems', 'emt', 'emergency', 'emergencias?', 'urgences?', 'urgencias', 'urgências', 'hospitals?', 'a ?& ?e', 'trauma', 'notaufnahme', 'notarzt\\w*', 'spoed', 'junior doctors', 'flying doctors?',
    // salvamento
    'lifeguards?', 'coast ?guard', 'air ambulance', 'rettung\\w*', 'bergretter', '(sea|air|mountain|search|coast|helicopter|live|cave|ski|alpine|beach|bondi|fire|911|999|swift ?water|ocean|lake|ice road|heavy|everest|critical|extreme|yukon|northern air|hostage|combat|emergency) (and |& )?rescues?', 'rescue (911|999|squad|team|heroes|helicopter|1122|cops|cam)', 'redning\\w*', '911', '999', '112', '1122',
  ].join('|').replace(/^/, '\\b(').replace(/$/, ')\\b'),
  'i',
);
// "ER" (urgências) só em maiúsculas: em alemão "er" é uma palavra comum.
const ER_NAME = /\bE\.?R\.?(\b|$)/;
const LAW_NAME = /\blaw$/i;
// Programas que só parecem de emergência pelo nome (moda, casas, animais, restaurantes…).
// Também os de crimes reais pelo nome ("999: Killer on the Line").
const NOT_EMERGENCY_NAME = /\b(fashion|wedding|makeover|style|beauty|kitchen|restaurant|bar|hotel|garage|bakery|salon|business|marriage|relationship|food|cake|treasure|antiques?|garden|house|home|renovation|vets?|pets?|dogs?|puppy|puppies|cats?|cesar|horses?|zoo|wildlife|animal(?! cops)|bears?|chimps?|crocs?|bees?|paranormal|haunted|ghosts?|money|diet|nanny|girls planet|camping|killers?|murder\w*)\b/i;
// Palavras-chave de serviço de emergência (só "police" ou "hospital" não chegam: também estão em
// documentários de crimes e de história).
// "hospital" e "rescue" contam (já são só documentários e reality), menos com animais e sobrevivência.
const SERVICE_KEYWORD = /patrol|police officer|police chase|bodycam|traffic cop|traffic police|police custody|policial|trooper|sheriff|border|first responders|emergency|\bcops?\b|swat|firefight|fire department|fire brigade|fire station|brandweer|noodcentrale|paramedic|ambulance|hospital|rescue|coast guard|lifeguard|trauma center/i;
const NOT_SERVICE_KEYWORD = /animal|\bdogs?\b|\bcats?\b|wildlife|survival|history|histoire|veterinar|plastic surgery|cosmetic/i;
// Crimes reais (têm o seu tema) e tribunais não são serviços de emergência.
const TRUE_CRIME = /true crime|serial killer|murder|homicide|cold case|unsolved|killer/i;
const NOT_SERVICE = /\bcourt|judge|courtroom|tribunal/i;
const DOC_OR_REALITY = (genres) => genres.includes(99) || genres.includes(10764);
// Semelhantes que nenhuma pesquisa apanha: Live Rescue, 60 Days In, World's Wildest Police Videos,
// To Catch a Predator, The Force, Rugged Justice, Manhunters: Fugitive Task Force, Inside the FBI: New York.
// E também: Hopkins, Highway Thru Hell, Toto & Harry, Achtung Kontrolle!, Enquête d'action, Great Ormond
// Street, RPA, NYPD 24/7, Airport Brazil: Restricted Areas, Contraband: Seized at the Airport.
const EXTRA_IDS = [88744, 65854, 3944, 15095, 20334, 64821, 16357, 71489, 20052, 59097, 112035, 127838, 62079, 32835, 11969, 27285, 103972, 274942];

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
  const named = (r) => (EMERGENCY_NAME.test(r.name) || EMERGENCY_NAME.test(r.original_name || '') || ER_NAME.test(r.name)) && !NOT_EMERGENCY_NAME.test(r.name);

  // A. Palavras-chave.
  const ids = new Set(KEYWORD_IDS);
  for (const name of KEYWORDS) {
    const d = await get('/search/keyword', { query: name });
    for (const k of (d && d.results) || []) if (k.name.toLowerCase() === name) ids.add(String(k.id));
  }
  // O TMDB não aceita listas muito compridas num pedido: em grupos de 15.
  const idList = [...ids];
  for (let i = 0; i < idList.length; i += 15) {
    const a = await allPages('/discover/tv', { ...base, with_genres: '99|10764', with_keywords: idList.slice(i, i + 15).join('|') });
    a.forEach((r) => add(r, 'A'));
  }

  // B. Crime + reality.
  const b = await allPages('/discover/tv', { ...base, with_genres: '80,10764' });
  b.forEach((r) => add(r, 'B'));

  // C. Pesquisa pelos nomes (documentário ou reality, ou sem género, com nome de serviço de emergência).
  for (const q of SEARCHES) {
    const results = await allPages('/search/tv', { query: q, include_adult: 'false' });
    for (const r of results) {
      const genres = r.genre_ids || [];
      if (genres.length && !DOC_OR_REALITY(genres)) continue;
      if (!named(r)) continue;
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

  // Filtro comum: nome ou palavras-chave de serviço de emergência; sem tribunais nem crimes reais.
  const keep = new Map();
  await pool([...found.values()], 8, async (item) => {
    const { r, why } = item;
    const byName = named(r) || (why === 'B' && LAW_NAME.test(r.name));
    if (NOT_SERVICE.test(r.name) || NOT_SERVICE.test(r.original_name || '') || NOT_EMERGENCY_NAME.test(r.name)) return;
    const kw = await get(`/tv/${r.id}/keywords`);
    const names = ((kw && kw.results) || []).map((k) => k.name);
    if (names.some((n) => NOT_SERVICE.test(n))) return;
    if (!byName && names.some((n) => TRUE_CRIME.test(n))) return;
    if (!(byName || (names.some((n) => SERVICE_KEYWORD.test(n)) && !names.some((n) => NOT_SERVICE_KEYWORD.test(n))))) return;
    // Sem género no TMDB: só se o tipo for reality ou documentário (não ficção, ex.: Space Patrol).
    if (!(r.genre_ids || []).length) {
      const d = await get(`/tv/${r.id}`);
      if (!d || !['Reality', 'Documentary'].includes(d.type)) return;
    }
    keep.set(r.id, item);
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
  if (out.length < 100) throw new Error(`Só ${out.length} séries: o TMDB falhou? Fica a lista que já havia.`);
  fs.writeFileSync(FILE, `${JSON.stringify(out)}\n`);
  const count = (s) => out.filter((x) => x.src === s).length;
  console.log(`[Serviços de Emergência] ${out.length} séries (A ${count('A')}, B ${count('B')}, C ${count('C')}, à mão ${count('D')}). Gravado em ${path.relative(process.cwd(), FILE)}`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
