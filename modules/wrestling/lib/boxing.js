// Boxe: combates individuais (cada combate e um filme no TMDB, "Canelo Alvarez vs. ...").
//
// O TMDB nao tem uma "promocao" de boxe como a UFC: os combates aparecem pelo nome dos
// pugilistas e pelas empresas que os organizam (Matchroom, Top Rank, PBC, Queensberry...).
// A recolha junta as duas fontes e confirma, combate a combate, que e mesmo boxe (sem
// MMA, kickboxing, wrestling, futebol...). Corre na atualizacao diaria (refresh-data);
// em execucao o addon usa so os dados guardados em data/boxing-events.json.
const { mapLimit } = require('./httpx');
const tmdb = require('./tmdb');

// Pugilistas procurados ("<nome> vs"). Inclui campeoes atuais e lendas.
const BOXERS = [
  'Canelo', 'Alvarez', 'Fury', 'Usyk', 'Joshua', 'Wilder', 'Mayweather', 'Pacquiao', 'Tyson', 'Ali',
  'Frazier', 'Foreman', 'Holyfield', 'Lennox Lewis', 'Klitschko', 'De La Hoya', 'Crawford', 'Spence',
  'Inoue', 'Gervonta Davis', 'Haney', 'Ryan Garcia', 'Lomachenko', 'Golovkin', 'Bivol', 'Beterbiev',
  'Jake Paul', 'Logan Paul', 'KSI', 'Katie Taylor', 'Serrano', 'Shields', 'Parker', 'Ruiz', 'Whyte',
  'Chisora', 'Dubois', 'Benn', 'Eubank', 'Khan', 'Brook', 'Froch', 'Groves', 'Hatton', 'Calzaghe',
  'Hopkins', 'Roy Jones', 'Trinidad', 'Hagler', 'Sugar Ray Leonard', 'Hearns', 'Duran', 'Chavez',
  'Marquez', 'Morales', 'Barrera', 'Cotto', 'Mosley', 'Margarito', 'Shakur Stevenson', 'Teofimo Lopez',
  'Josh Taylor', 'Jose Ramirez', 'Prograis', 'Zepeda', 'Navarrete', 'Estrada', 'Chocolatito', 'Andre Ward',
  'Kovalev', 'Charlo', 'Benavidez', 'Plant', 'Munguia', 'Berlanga', 'Stanionis', 'Ennis', 'Hitchins',
  'Valdez', 'Fulton', 'Figueroa', 'Rigondeaux', 'Buster Douglas', 'Spinks', 'Larry Holmes', 'Norton',
  'Liston', 'Floyd Patterson', 'Marciano', 'Joe Louis', 'Dempsey', 'Naseem Hamed', 'Bowe', 'Moorer',
  'Haye', 'Povetkin', 'Ortiz', 'Hrgovic', 'Zhilei Zhang', 'Itauma', 'Opetaia', 'Okolie', 'Callum Smith',
  'Billy Joe Saunders', 'Conlan', 'Warrington', 'Frampton', 'Nakatani', 'Wardley', 'Makhmudov', 'Tszyu',
  'Zayas', 'Collazo', 'Roach', 'Romero', 'Puello', 'Buatsi', 'Billam-Smith', 'Yarde', 'Mbilli',
  'Tommy Fury', 'Nasukawa', 'Paro', 'Crocker', 'Andrade', 'Garcia', 'Mikey Garcia', 'Broner',
];

// Nomes que, no titulo, chegam para saber que e boxe (sem ambiguidade com outros filmes).
const KNOWN = new RegExp(
  `\\b(${[
    'Canelo', 'Usyk', 'Fury', 'Joshua', 'Wilder', 'Mayweather', 'Pacquiao', 'Klitschko', 'Holyfield', 'Frazier',
    'Foreman', 'Crawford', 'Inoue', 'Lomachenko', 'Golovkin', 'Bivol', 'Beterbiev', 'Jake Paul', 'Logan Paul',
    'KSI', 'Katie Taylor', 'Serrano', 'Chisora', 'Dubois', 'Eubank', 'Hatton', 'Calzaghe', 'Hagler', 'Hearns',
    'Margarito', 'Tyson', 'Muhammad Ali', 'Liston', 'Marciano', 'Dempsey', 'Haye', 'Povetkin', 'Hrgovic',
    'Itauma', 'Benavidez', 'Haney', 'Gervonta', 'Teofimo', 'Zepeda', 'Navarrete', 'Shields', 'Rigondeaux',
    'De La Hoya', 'Spence', 'Charlo', 'Munguia', 'Berlanga', 'Wardley', 'Makhmudov', 'Tszyu', 'Nakatani',
    'Opetaia', 'Chocolatito', 'Lennox Lewis', 'Leon Spinks', 'Ken Norton', 'Joe Louis', 'Naseem Hamed',
  ].join('|')})\\b`,
  'i'
);

// Empresas e palavras-chave do TMDB ligadas ao boxe (descobrem combates sem pugilista da lista).
const COMPANIES = [177153, 183122, 23273, 268437, 178794, 120196, 183118];
const KEYWORDS = [209476, 308144, 346693, 360963]; // boxing, boxing match, title fight, title fight live

const VS = /\bvs?\.?\s|\sv\.?\s|\bversus\b/i;
// Eventos de MMA e de outros desportos de combate com "vs" no nome.
const OTHER_PROMO = /^\s*(ufc|wec|world series of fighting|wsof|bkfc|fury fc|cffc|one\b|one friday|bellator|pfl|shoxc|strikeforce|cage|lfa|ksw|rizin|glory|invicta|combate|pancrase|shooto|m-1|aca\b|brave|oktagon|hexagone|karate combat|power slap|dirty boxing|bare knuckle|naciones mma|wwe|aew|tna|impact|roh)\b/i;
const OTHER_SPORT = /\b(ufc|mma|mixed martial|bellator|kick-?boxing|muay thai|k-1|bare[- ]knuckle|bkfc|wrestl\w*|jiu[- ]jitsu|grappl\w*|karate|taekwondo|judo|sumo|chess|football|soccer|basketball|nba|nfl|tennis|formula (one|1)|f1|rally|motogp|golf|cricket|rugby|darts|snooker|e-?sports?)\b/i;
const BOXING_TEXT = /\b(box(e|ing|er|ers)|heavyweight|cruiserweight|middleweight|welterweight|lightweight|featherweight|bantamweight|flyweight|wba|wbc|ibf|wbo|bout|title fight|undisputed|knock-?out|ring magazine)\b/i;
const BOXING_COMPANY = /boxing|top rank|golden boy|queensberry|premier boxing|matchroom|showtime sports|hbo (boxing|sports)|don king|probellum|most valuable promotions|salita|dazn/i;
// Programas e documentarios a volta dos combates ("Countdown: ...", "Rivals: Fury v Joshua").
const SHOW = /^\s*(countdown|rivals|camp life|made in|blood, sweat|24\/7|all access|embedded|fight week|inside|road to|the clash of|the making|legendary nights|joshua: teenager)\b/i;

// Filmes de ficcao com nome de combate (ex.: a curta "Dante vs. Mohammed Ali").
const NOT_FIGHTS = new Set([601285]);

// Top 10 de sempre: os combates mais lendarios da historia (ids do TMDB), por ordem.
// Escolhidos a mao: no TMDB os combates quase nao tem votos, e os mais vistos agora
// (Jake Paul, YouTubers) nao sao os melhores de sempre. A lista e mais longa que 10:
// mostram-se os 10 primeiros com ID IMDb (os que tem streams). Quando a atualizacao
// diaria encontra o ID de um classico, ele entra sozinho no lugar dele.
const TOP_ALL_TIME = [
  86164, // Muhammad Ali vs. Joe Frazier I (1971), "O Combate do Seculo"
  268633, // Foreman vs. Ali (1974), "Rumble in the Jungle"
  86166, // Muhammad Ali vs. Joe Frazier III (1975), "Thrilla in Manila"
  847675, // Marvin Hagler vs. Thomas Hearns (1985), "The War"
  86421, // Sugar Ray Leonard vs. Thomas Hearns I (1981), "The Showdown"
  281999, // Mike Tyson vs. Buster Douglas (1990), a maior surpresa da historia
  86015, // Marvin Hagler vs. Sugar Ray Leonard (1987), "The Super Fight"
  409389, // Mike Tyson vs. Evander Holyfield I (1996)
  86163, // Mike Tyson vs. Evander Holyfield II (1997), "The Bite Fight"
  857157, // Diego Corrales vs. Jose Luis Castillo I (2005)
  848245, // Tyson Fury vs. Deontay Wilder III (2021)
  329648, // Mayweather vs. Pacquiao (2015), "The Fight of the Century"
  86160, // Lennox Lewis vs. Mike Tyson (2002)
  811558, // Anthony Joshua vs. Wladimir Klitschko (2017)
  857142, // Oscar De La Hoya vs. Felix Trinidad (1999)
  548551, // Canelo Alvarez vs. Gennady Golovkin II (2018)
  86035, // Manny Pacquiao vs. Ricky Hatton (2009)
  63802, // Pacquiao vs. Morales III (2006)
  355520, // Rocky Marciano vs. Jersey Joe Walcott II (1953)
  1073092, // Joe Frazier vs. George Foreman (1973)
  703166, // Evander Holyfield vs. George Foreman (1991)
  1023118, // Muhammad Ali vs. Ken Norton III (1976)
];

// E boxe? `raw`: ficha do TMDB em ingles com keywords e produtoras.
function isBoxing(name, raw) {
  if (raw && NOT_FIGHTS.has(raw.id)) return false;
  const title = String(name || '');
  const original = String((raw && raw.original_title) || '');
  if (!VS.test(title) && !VS.test(original)) return false;
  if (OTHER_PROMO.test(title) || OTHER_PROMO.test(original) || SHOW.test(title) || SHOW.test(original)) return false;
  if (OTHER_SPORT.test(title) || OTHER_SPORT.test(original)) return false;
  const genres = ((raw && raw.genres) || []).map((g) => g.id);
  if (genres.includes(99) && /:/.test(title)) return false; // documentario sobre um combate
  if (genres.includes(16)) return false; // animacao (ex.: Hajime no Ippo)
  const text = `${(raw && raw.overview) || ''} ${(raw && raw.tagline) || ''}`;
  const keywords = (((raw && raw.keywords) || {}).keywords || []).map((k) => k.name);
  const companies = ((raw && raw.production_companies) || []).map((c) => c.name);
  const boxingSignal =
    keywords.some((k) => /box(ing|er)|heavyweight/i.test(k)) ||
    companies.some((c) => BOXING_COMPANY.test(c)) ||
    BOXING_TEXT.test(text);
  if (OTHER_SPORT.test(text) && !/\bboxing\b/i.test(text) && !KNOWN.test(title)) return false;
  return boxingSignal || KNOWN.test(title) || KNOWN.test(original);
}

// Ficha em ingles com keywords, produtoras e id IMDb (so na atualizacao diaria).
async function rawDetails(client, id) {
  const auth = client._auth;
  return tmdb.call(auth, `/movie/${id}`, { language: 'en-US', append_to_response: 'keywords,external_ids' }, { retries: 2 });
}

async function discoverAll(client, params, maxPages = 40) {
  const out = [];
  for (let page = 1; page <= maxPages; page++) {
    const json = await tmdb.call(client._auth, '/discover/movie', { ...params, language: tmdb.LANG, include_adult: 'false', page });
    if (!json || !Array.isArray(json.results)) break;
    for (const raw of json.results) {
      const item = tmdb.normalizeMovie(raw);
      if (item && item.name) out.push(item);
    }
    if (page >= (Number(json.total_pages) || 1)) break;
  }
  return out;
}

// Todos os combates de boxe do TMDB, do mais recente para o mais antigo.
async function fetchBoxingEvents(client, { log = () => {} } = {}) {
  if (!client || !client.enabled) return [];
  const byName = await mapLimit(BOXERS, tmdb.CONCURRENCY, tmdb.SPACING_MS, (name) => client.searchMovies(`${name} vs`, { maxPages: 3 }));
  const byCompany = await mapLimit(COMPANIES, 2, tmdb.SPACING_MS, (id) => discoverAll(client, { with_companies: id }));
  const byKeyword = await mapLimit(KEYWORDS, 2, tmdb.SPACING_MS, (id) => discoverAll(client, { with_keywords: id }));
  const candidates = new Map();
  for (const list of [...byName, ...byCompany, ...byKeyword]) {
    for (const item of list || []) {
      if (!item || !item.id || candidates.has(item.id)) continue;
      if (!VS.test(item.name) && !VS.test(item.originalName || '')) continue;
      candidates.set(item.id, item);
    }
  }
  log(`  boxe: ${candidates.size} candidatos com "vs"`);
  const items = [...candidates.values()];
  const details = await mapLimit(items, tmdb.CONCURRENCY, tmdb.SPACING_MS, (item) => rawDetails(client, item.id));
  const out = [];
  items.forEach((item, i) => {
    const raw = details[i];
    if (!raw || !item.date || !isBoxing(item.name, raw)) return;
    const imdb = (raw.external_ids && raw.external_ids.imdb_id) || item.imdb || null;
    out.push({
      ...item,
      summary: item.summary || String(raw.overview || '').trim(),
      runtime: raw.runtime || item.runtime || null,
      imdb,
      kind: 'movie',
      promoKey: 'boxe',
    });
  });
  return out.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}

module.exports = { fetchBoxingEvents, isBoxing, BOXERS, TOP_ALL_TIME };
