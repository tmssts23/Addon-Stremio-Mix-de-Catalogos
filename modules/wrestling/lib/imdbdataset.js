// IDs IMDb dos combates de boxe pela lista publica de titulos do IMDb
// (https://datasets.imdbws.com/title.basics.tsv.gz, atualizada todos os dias, uso nao comercial).
//
// O TMDB e o Cinemeta so tem o ID de cerca de 50 combates; no IMDb ha centenas, como
// especiais de TV ou episodios ("HBO World Championship Boxing", "PBC on Fox"...). So corre
// na recolha diaria (scripts/refresh-data.js): le o ficheiro em fluxo, sem o guardar.
//
// Um ID errado e pior do que nenhum. Exige-se: os dois pugilistas (apelido igual e, se o IMDb
// der o nome proprio, tambem esse), o mesmo ano, o mesmo numero de desforra e que o titulo seja
// o combate (nao a pesagem, a conferencia de imprensa, a antevisao ou um documentario).
const DATASET = 'https://datasets.imdbws.com/title.basics.tsv.gz';
const VS_WORD = /\b(?:vs?|versus)\b/i;
const VS_SPLIT = /\s+(?:vs?\.?|versus)\s+/i;
// Confirmados a mao: o titulo no IMDb nao segue o padrao "X vs. Y" (id do TMDB -> id do IMDb).
const KNOWN = { 86166: 'tt0894119' }; // "Thrilla in Manila Ali vs. Frazier" (1975)
const TYPES = { movie: 3, tvSpecial: 3, tvMovie: 3, video: 2, tvEpisode: 1 };

const NOT_THE_FIGHT =
  /press conf|weigh|work-?out|preview|pre-?show|prelim|undercard|all access|countdown|story|trilogy|road to|\b\d+ days|\bpart\b|episode|arrivals?|\bnews\b|media|inside|one night|aftermath|fight week|gloves off|staredown|face ?off|fist to face|launch|famil|epilogue|prologue|the moment|may day|documentary|behind|making of|collide|\bbet\b|highlights|reaction|prediction|breakdown|analysis|podcast|review|recap|interview|training|camp|journey|legacy|rivals|dethrone|blood, sweat|chasing|heavy:|gladiator|greatest|legendary nights|post-?fight|face to face|look back|revisited|showdown -|\bufc\b|mma|kickbox|bare ?knuckle|wrestl|exhibition/i;

const SUFFIXES = new Set(['jr', 'sr', 'junior', 'senior']);
const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, 1: 1, 2: 2, 3: 3, 4: 4 };
// O mesmo pugilista com grafias diferentes.
const ALIASES = { saul: 'canelo', gennadiy: 'gennady', marvelous: '', sugar: '', dereck: 'derek', teofimo: 'teofimo', roman: 'roman', cassius: 'muhammad', clay: 'ali', jersey: '', iron: '', prince: '', mike: 'michael', joe: 'joseph', manny: 'manny', alexander: 'oleksandr', aleksandr: 'oleksandr' };

const clean = (text) =>
  String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

const person = (words) =>
  words.filter((w) => !SUFFIXES.has(w)).map((w) => (w in ALIASES ? ALIASES[w] : w)).filter(Boolean);

// "Andy Ruiz Jr. vs. Anthony Joshua II" -> { a: [...], b: [...], number: 2 }
function parseEvent(name) {
  const text = String(name || '').replace(/^[^:]*:\s*(?=.*\bv(?:s|ersus)?\b)/i, '').replace(/\s+[-–—]\s+.*$/, '');
  const parts = text.split(VS_SPLIT);
  if (parts.length !== 2) return null;
  const right = clean(parts[1].replace(/\s*[:(&].*$/, ''));
  let number = 0;
  if (right.length > 1 && ROMAN[right[right.length - 1]]) number = ROMAN[right.pop()];
  const a = person(clean(parts[0]));
  const b = person(right);
  return a.length && b.length ? { a, b, number } : null;
}

// As palavras de um pugilista no fim (lado esquerdo) ou no inicio (lado direito) de um titulo.
// Devolve o que sobra, ou null se nao for ele.
function take(words, fighter, side) {
  const last = fighter[fighter.length - 1];
  const list = words.filter((w) => !SUFFIXES.has(w)).map((w) => (w in ALIASES ? ALIASES[w] : w)).filter(Boolean);
  if (side === 'left') {
    if (list[list.length - 1] !== last) return null;
    const before = list.slice(0, -1);
    const given = before[before.length - 1];
    return { rest: before.filter((w) => !fighter.includes(w)), given };
  }
  const at = list.indexOf(last);
  if (at < 0 || at > 3) return null;
  return { rest: list.slice(at + 1), given: at > 0 ? list[at - 1] : null, middle: list.slice(0, at) };
}

// O nome proprio confere? Do lado direito tudo o que vem antes do apelido e nome; do esquerdo
// pode ser o nome do programa ("Fight Night: Bivol"), por isso so se compara depois dos ":" .
function sameGiven(words, fighter) {
  const given = words.filter((w) => w !== fighter[fighter.length - 1]);
  return !given.length || given.some((w) => fighter.includes(w));
}

// Titulo do IMDb -> confere com os dois pugilistas (por qualquer ordem)?
function matchTitle(title, event) {
  if (NOT_THE_FIGHT.test(title)) return null;
  const parts = String(title).split(VS_SPLIT);
  if (parts.length !== 2) return null;
  const leftName = clean(parts[0].split(/:\s*|\s+[-–—]\s*/).pop());
  const right = clean(parts[1]);
  for (const [x, y] of [[event.a, event.b], [event.b, event.a]]) {
    const l = take(leftName, x, 'left');
    const r = take(right, y, 'right');
    if (!l || !r) continue;
    const leftWords = person(leftName);
    if (!sameGiven(leftWords, x) || !sameGiven(r.middle, y)) continue;
    const number = r.rest.length && ROMAN[r.rest[0]] ? ROMAN[r.rest[0]] : 0;
    const extra = number ? r.rest.slice(1) : r.rest;
    return { number, extra: extra.length };
  }
  return null;
}

const keyOf = (p) => [p.a[p.a.length - 1], p.b[p.b.length - 1]].sort().join('|');
const yearOf = (e) => Number(String(e.date || '').slice(0, 4)) || null;

// Que encontro e entre os dois (1.o, 2.o...): pelo numero no nome ou pela ordem das datas.
function withNumbers(events) {
  const list = events.map((event) => ({ event, parsed: parseEvent(event.name), year: yearOf(event) })).filter((x) => x.parsed && x.year);
  const groups = new Map();
  for (const x of list) {
    const key = keyOf(x.parsed);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(x);
  }
  for (const group of groups.values()) {
    group.sort((x, y) => String(x.event.date).localeCompare(String(y.event.date)));
    let number = 0;
    let before = '';
    for (const x of group) {
      // O mesmo combate pode ter duas fichas no TMDB (mesma data, ou um dia de diferenca).
      const same = before && Math.abs(Date.parse(x.event.date) - Date.parse(before)) <= 2 * 86400000;
      number = x.parsed.number || (same ? number : number + 1);
      x.number = number;
      before = x.event.date;
    }
    for (const x of group) x.sameYear = new Set(group.filter((y) => y.year === x.year).map((y) => y.number)).size;
  }
  return { list, groups };
}

// `rows`: linhas do ficheiro do IMDb ja separadas. Devolve Map(id do TMDB -> id IMDb).
function matchRows(events, rows) {
  const { list, groups } = withNumbers(events);
  const taken = new Set(events.map((e) => e.imdb).filter(Boolean));
  const byYear = new Map();
  for (const row of rows) {
    const [id, type, title, original, , year, , , genres] = row;
    if (!TYPES[type] || taken.has(id) || !/\bSport\b/.test(genres || '') || /Comedy|Talk-Show|News|Animation/.test(genres)) continue;
    if (!byYear.has(Number(year))) byYear.set(Number(year), []);
    byYear.get(Number(year)).push({ id, type, title, original });
  }
  const found = new Map(events.filter((e) => !e.imdb && KNOWN[e.id] && !taken.has(KNOWN[e.id])).map((e) => [e.id, KNOWN[e.id]]));
  const used = new Set(found.values());
  for (const group of groups.values()) {
    for (const x of group) {
      if (x.event.imdb || found.has(x.event.id)) continue;
      // Duas fichas do mesmo combate: basta uma com ID (a outra seria uma repeticao no catalogo).
      if (group.some((y) => y !== x && y.number === x.number && y.year === x.year && (y.event.imdb || found.has(y.event.id)))) continue;
      const hits = [];
      for (const c of byYear.get(x.year) || []) {
        if (used.has(c.id)) continue;
        const m = matchTitle(c.title, x.parsed) || matchTitle(c.original, x.parsed);
        if (!m || (c.type === 'tvEpisode' && m.extra)) continue;
        hits.push({ ...c, ...m, score: TYPES[c.type] * 100 - m.extra * 5 - c.title.length / 10 });
      }
      const numbered = hits.some((h) => h.number);
      const good = hits.filter((h) => {
        if (h.number) return h.number === x.number;
        if (x.sameYear < 2) return true;
        // Dois combates entre eles no mesmo ano: um titulo sem numero so serve para o 1.o, e so
        // quando o IMDb numera o outro.
        return x.number === 1 && numbered;
      });
      good.sort((p, q) => q.score - p.score);
      if (!good.length) continue;
      found.set(x.event.id, good[0].id);
      used.add(good[0].id);
      x.title = good[0];
    }
  }
  return { found, details: list.filter((x) => x.title).map((x) => ({ date: x.event.date, name: x.event.name, imdb: x.title.id, type: x.title.type, title: x.title.title })) };
}

// Le o ficheiro do IMDb em fluxo e fica so com os titulos "X vs Y".
async function fetchRows(url = DATASET) {
  const { createGunzip } = require('zlib');
  const { Readable } = require('stream');
  const readline = require('readline');
  const res = await fetch(url);
  if (!res.ok) throw new Error(`IMDb respondeu ${res.status}`);
  const source = Readable.fromWeb(res.body);
  const gunzip = createGunzip();
  source.on('error', (err) => gunzip.destroy(err));
  const rows = [];
  for await (const line of readline.createInterface({ input: source.pipe(gunzip), crlfDelay: Infinity })) {
    if (!VS_WORD.test(line)) continue;
    const row = line.split('\t');
    if (VS_WORD.test(row[2]) || VS_WORD.test(row[3])) rows.push(row);
  }
  return rows;
}

// Preenche o `imdb` dos combates que nao o tem.
async function fillBoxing(events, { rows = null } = {}) {
  if (!events.some((e) => !e.imdb)) return { movies: events, encontrados: 0, details: [] };
  const { found, details } = matchRows(events, rows || (await fetchRows()));
  return { movies: events.map((e) => (found.has(e.id) ? { ...e, imdb: found.get(e.id) } : e)), encontrados: found.size, details };
}

module.exports = { fillBoxing, matchRows, fetchRows, parseEvent, matchTitle };
