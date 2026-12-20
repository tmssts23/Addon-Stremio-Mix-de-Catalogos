// Separador "Documentários" no Descobrir: Filmes Documentários e Séries Documentais, com um filtro de
// temas (1.ª Guerra Mundial, 2.ª Guerra Mundial, Vietname…). O primeiro é "Todos os géneros".
// Vem tudo do TMDB na hora (com cache de 3 horas), do mais bem avaliado para o pior: o que o TMDB
// acrescenta aparece sozinho. Só títulos já lançados e com ID IMDb (para as fichas e os streams).
const tmdbCatalogs = require('./tmdb-catalogs');
const { rotate, SIZE } = require('./rotation');

const DOCS_NAMES = { pt: 'Documentários', en: 'Documentaries', es: 'Documentales', fr: 'Documentaires', it: 'Documentari', de: 'Dokumentationen' };
const docsName = (lang) => DOCS_NAMES[lang] || DOCS_NAMES.en;
const isDocsName = (type) => Object.values(DOCS_NAMES).includes(type);

const CATALOG_NAMES = {
  movie: { pt: 'Filmes Documentários', en: 'Documentary Films', es: 'Películas Documentales', fr: 'Films Documentaires', it: 'Film Documentari', de: 'Dokumentarfilme' },
  series: { pt: 'Séries Documentais', en: 'Documentary Series', es: 'Series Documentales', fr: 'Séries Documentaires', it: 'Serie Documentarie', de: 'Dokuserien' },
};
const IDS = { movie: 'docs-filmes', series: 'docs-series' };
const ALL = { pt: 'Todos os géneros', en: 'All genres', es: 'Todos los géneros', fr: 'Tous les genres', it: 'Tutti i generi', de: 'Alle Genres' };

// Temas: palavras-chave do TMDB (várias separadas por "|" = qualquer uma). `adult`: escondido com a
// faixa etária até 12 anos.
const T = (keywords, pt, en, es, fr, it, de, adult = false) => ({ keywords, names: { pt, en, es, fr, it, de }, adult });
const TOPICS = [
  T('2504', '1.ª Guerra Mundial', 'World War I', 'Primera Guerra Mundial', 'Première Guerre mondiale', 'Prima guerra mondiale', 'Erster Weltkrieg'),
  T('1956', '2.ª Guerra Mundial', 'World War II', 'Segunda Guerra Mundial', 'Seconde Guerre mondiale', 'Seconda guerra mondiale', 'Zweiter Weltkrieg'),
  T('1739|2450', 'Holocausto', 'Holocaust', 'Holocausto', 'Shoah', 'Olocausto', 'Holocaust', true),
  T('2957', 'Guerra do Vietname', 'Vietnam War', 'Guerra de Vietnam', 'Guerre du Viêt Nam', 'Guerra del Vietnam', 'Vietnamkrieg'),
  T('2106', 'Guerra Fria', 'Cold War', 'Guerra Fría', 'Guerre froide', 'Guerra fredda', 'Kalter Krieg'),
  T('15087', 'Guerra do Iraque', 'Iraq War', 'Guerra de Irak', "Guerre d'Irak", "Guerra d'Iraq", 'Irakkrieg'),
  T('15012|157894|5049', 'História Antiga', 'Ancient History', 'Historia Antigua', 'Histoire ancienne', 'Storia antica', 'Antike'),
  T('9882|191132|1432|15325', 'Espaço e Universo', 'Space & Universe', 'Espacio y Universo', 'Espace et Univers', 'Spazio e Universo', 'Weltraum'),
  T('18330|9902|18165|270', 'Natureza e Animais', 'Nature & Wildlife', 'Naturaleza y Animales', 'Nature et Animaux', 'Natura e Animali', 'Natur & Tiere'),
  T('12616', 'Dinossauros', 'Dinosaurs', 'Dinosaurios', 'Dinosaures', 'Dinosauri', 'Dinosaurier'),
  T('33577|2210', 'Ambiente e Clima', 'Environment & Climate', 'Medio Ambiente y Clima', 'Environnement et Climat', 'Ambiente e Clima', 'Umwelt & Klima'),
  T('287067|1576|14544', 'Ciência e Tecnologia', 'Science & Technology', 'Ciencia y Tecnología', 'Science et Technologie', 'Scienza e Tecnologia', 'Wissenschaft & Technik'),
  T('10168', 'Aviação', 'Aviation', 'Aviación', 'Aviation', 'Aviazione', 'Luftfahrt'),
  T('33722|10714|10391', 'Crime Real', 'True Crime', 'Crimen Real', 'Faits divers', 'True Crime', 'True Crime', true),
  // Serviços de emergência (polícia, bombeiros, emergência médica, hospitais e salvamento). Nos filmes,
  // pelas palavras-chave. Nas séries, a lista de data/emergency-series.json (COPS, todas as Live PD,
  // Border Security, 24 Hours in A&E, Paramedics, Bondi Rescue, Feuer & Flamme…), feita todos os dias
  // por tools/update-emergency.js: muitas destas séries não têm palavras-chave no TMDB. Antes chamava-se
  // "Polícia e Patrulhas" (o nome antigo continua a funcionar).
  {
    ...T(
      '6149|163081|154781|2296|243753|301189|284946|192094|327105|262227|1845|353904|41603|1546|177127|224423|221218|11612|317189|302933|3547|160961|356841',
      'Serviços de Emergência', 'Emergency Services', 'Servicios de Emergencia', "Services d'urgence", 'Servizi di emergenza', 'Einsatzkräfte', true,
    ),
    seriesList: 'emergency',
    // Sem os documentários de crimes reais (têm o seu tema).
    withoutKeywords: '33722|10714|10391',
    oldNames: ['Polícia e Patrulhas', 'Police & Patrols', 'Policía y Patrullas', 'Police et Patrouilles', 'Polizia e Pattuglie', 'Polizei & Streife'],
  },
  T('6158|11208', 'Seitas e Conspirações', 'Cults & Conspiracies', 'Sectas y Conspiraciones', 'Sectes et Complots', 'Sette e Complotti', 'Sekten & Verschwörungen', true),
  T('5565', 'Biografias', 'Biographies', 'Biografías', 'Biographies', 'Biografie', 'Biografien'),
  T('283297|6029', 'Música', 'Music', 'Música', 'Musique', 'Musica', 'Musik'),
  T('333328|13042|6496|209476|2006', 'Desporto', 'Sports', 'Deportes', 'Sport', 'Sport', 'Sport'),
  T('10637|1918', 'Comida', 'Food', 'Comida', 'Cuisine', 'Cibo', 'Essen'),
  T('14893', 'Arte', 'Art', 'Arte', 'Art', 'Arte', 'Kunst'),
  T('9935', 'Viagens', 'Travel', 'Viajes', 'Voyages', 'Viaggi', 'Reisen'),
];
const label = (names, lang) => names[lang] || names.en;
const ADULT_KEYWORDS = TOPICS.filter((t) => t.adult).map((t) => t.keywords).join('|');
// Temas para crianças (até 6 anos): só estes aparecem no filtro, e "Todos os géneros" junta só estes.
const KIDS_TOPICS = ['Espaço e Universo', 'Natureza e Animais', 'Dinossauros', 'Ciência e Tecnologia', 'Aviação', 'Arte'];
const KIDS_KEYWORDS = TOPICS.filter((t) => KIDS_TOPICS.includes(t.names.pt)).map((t) => t.keywords).join('|');
// Temas que a faixa etária deixa ver (os escondidos saem do filtro, em vez de aparecerem vazios).
const topicsFor = (age) => TOPICS.filter((t) => !age || (age <= 6 ? KIDS_TOPICS.includes(t.names.pt) : !(age <= 12 && t.adult)));

function catalogs(lang, age = 0) {
  const options = [label(ALL, lang), ...topicsFor(age).map((t) => label(t.names, lang))];
  return ['movie', 'series'].map((kind) => ({
    type: docsName(lang),
    id: IDS[kind],
    name: label(CATALOG_NAMES[kind], lang),
    genres: options,
    // Filtro obrigatório: só no Descobrir, com "Todos os géneros" (o nosso) em primeiro.
    extra: [{ name: 'genre', options, isRequired: true }, { name: 'skip', isRequired: false }],
    extraSupported: ['genre', 'skip'],
    extraRequired: ['genre'],
  }));
}

// Fila "Documentários · Destaques" do ecrã inicial: 10 por dia, filmes e séries juntos.
const HIGHLIGHTS_ID = 'docs-destaques';
const HIGHLIGHTS_NAMES = { pt: 'Destaques', en: 'Highlights', es: 'Destacados', fr: 'À la une', it: 'In evidenza', de: 'Highlights' };
const highlightsName = (lang) => `${docsName(lang)} · ${label(HIGHLIGHTS_NAMES, lang)}`;
const highlightsCatalog = (lang) => ({ type: docsName(lang), id: HIGHLIGHTS_ID, name: highlightsName(lang), extra: [] });

// Os documentários mais populares do último ano, com nota de 6 ou mais, que já se podem ver em casa.
// Os 20 primeiros filmes e as 20 primeiras séries, alternados, com a rotação diária das outras filas.
async function highlightMetas(ctx) {
  if (!ctx.key) return [];
  const kids = ctx.age && ctx.age <= 6;
  const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
  // Até 6 anos há poucos por ano: vale os últimos 10 anos, só de família e nos temas para crianças.
  const since = day(kids ? -3650 : -365);
  const base = {
    language: ctx.language,
    with_genres: kids ? '99,10751' : '99',
    sort_by: 'popularity.desc',
    include_adult: 'false',
    'vote_average.gte': '6',
    ...(kids ? { with_keywords: KIDS_KEYWORDS } : {}),
    ...(ctx.age && ctx.age <= 12 ? { without_keywords: ADULT_KEYWORDS } : {}),
  };
  // 2 listas + 40 IDs IMDb: dentro do limite de pedidos do Cloudflare.
  const budget = tmdbCatalogs.ON_WORKERS ? { left: 45 } : null;
  const load = async (media, type, params) => {
    const data = await tmdbCatalogs.cachedList(`/discover/${media}`, { ...base, ...params }, ctx.key, budget);
    if (!data) return null;
    const results = (data.results || []).filter(tmdbCatalogs.hasPoster);
    const ids = await Promise.all(results.map((r) => tmdbCatalogs.imdbId(media, r.id, ctx.key, budget)));
    return results.map((r, i) => ids[i] && tmdbCatalogs.toMeta(r, ids[i], type)).filter(Boolean);
  };
  const [movies, series] = await Promise.all([
    load('movie', 'movie', { with_release_type: '4|5|6', 'release_date.lte': day(0), 'primary_release_date.gte': since, 'vote_count.gte': kids ? '5' : '10' }),
    load('tv', 'series', { 'first_air_date.gte': since, 'first_air_date.lte': day(0), 'vote_count.gte': '5' }),
  ]);
  // O TMDB falhou nas duas listas: erro temporário (uma lista vazia ficava em cache).
  if (!movies && !series) throw Object.assign(new Error('TMDB indisponível'), { tmdbUnavailable: true });
  const pool = [];
  for (let i = 0; i < 20; i++) pool.push(...[(movies || [])[i], (series || [])[i]].filter((m) => m && !pool.some((x) => x.id === m.id)));
  const picked = rotate(pool, { name: `docs|destaques|${ctx.language}|${ctx.age || 0}`, day: ctx.day || day(0), skip: 0, pool: pool.length, pageSize: SIZE });
  return withDays(picked, ctx);
}

const owns = (id) => Object.values(IDS).includes(id);

// Títulos de um catálogo: do mais recente para o mais antigo (só já lançados), com pelo menos alguns
// votos, para não aparecerem títulos sem informação nenhuma.
async function catalogMetas(id, extra, ctx) {
  const kind = id === IDS.series ? 'series' : id === IDS.movie ? 'movie' : null;
  if (!kind || !ctx.key) return [];
  const tv = kind === 'series';
  const topic = TOPICS.find((t) => Object.values(t.names).includes(extra.genre) || (t.oldNames || []).includes(extra.genre));
  if (topic && !topicsFor(ctx.age).includes(topic)) return [];
  const skip = Math.max(0, parseInt(extra.skip, 10) || 0);
  if (topic && topic.seriesList && tv) return withDays(await listedSeries(EMERGENCY_SERIES, skip, ctx), ctx);
  // Até 6 anos: só documentários de família (natureza, animais, ciência para miúdos…).
  const today = new Date().toISOString().slice(0, 10);
  const params = {
    language: ctx.language,
    // Até 6 anos: só documentários também marcados como de família, nos temas para crianças.
    with_genres: ctx.age && ctx.age <= 6 ? '99,10751' : '99',
    sort_by: 'vote_average.desc',
    [tv ? 'first_air_date.lte' : 'primary_release_date.lte']: today,
    include_adult: 'false',
    ...(topic ? { with_keywords: topic.keywords } : ctx.age && ctx.age <= 6 ? { with_keywords: KIDS_KEYWORDS } : {}),
    ...(ctx.age && ctx.age <= 12 ? { without_keywords: ADULT_KEYWORDS } : topic && topic.withoutKeywords ? { without_keywords: topic.withoutKeywords } : {}),
  };
  // Do mais bem avaliado para o pior, com a lista toda em dois níveis: primeiro os que têm votos
  // suficientes para a nota ser fiável (50 nos filmes, 20 nas séries; os documentários têm menos votos
  // do que os filmes e séries normais), depois os restantes, também pela nota.
  const votes = tv ? 20 : 50;
  const req = [`/discover/${tv ? 'tv' : 'movie'}`, { ...params, 'vote_count.gte': String(votes) }, { ...params, 'vote_count.lte': String(votes - 1) }];
  return withDays(await tmdbCatalogs.fullCatalogPage(req, kind, skip, ctx), ctx);
}

// A data completa por baixo do título.
const withDays = (metas, ctx) => metas.map((m) => ({ ...m, releaseInfo: m.released ? formatDay(m.released.slice(0, 10), ctx.language) : m.releaseInfo }));

// Séries de uma lista fixa (data/…json), pela mesma ordem dos outros temas: primeiro as com votos
// suficientes, da melhor nota para a pior, depois as restantes. Como a lista é fixa, cada página tem
// sempre 20 séries (sem contas de páginas). O nome, a descrição e a capa vêm do TMDB na língua escolhida
// (1 pedido por série, em cache); se o TMDB falhar, ficam os da lista.
let EMERGENCY_SERIES;
try {
  EMERGENCY_SERIES = require('../data/emergency-series.json');
} catch {
  EMERGENCY_SERIES = [];
}
const SERIES_VOTES = 20;
const byRating = (a, b) => b.rating - a.rating || b.votes - a.votes || a.id - b.id;
const sortedLists = new WeakMap();
async function listedSeries(list, skip, ctx) {
  if (!sortedLists.has(list)) {
    const good = list.filter((s) => s.votes >= SERIES_VOTES).sort(byRating);
    const rest = list.filter((s) => s.votes < SERIES_VOTES).sort(byRating);
    sortedLists.set(list, [...good, ...rest]);
  }
  const page = sortedLists.get(list).slice(skip, skip + 20);
  const budget = tmdbCatalogs.ON_WORKERS ? { left: 45 } : null;
  return Promise.all(
    page.map(async (s) => {
      const fallback = { name: s.name, first_air_date: s.date, poster_path: s.poster, backdrop_path: s.backdrop, vote_average: s.rating };
      const data = await tmdbCatalogs.cachedList(`/tv/${s.id}`, { language: ctx.language }, ctx.key, budget);
      const r = data ? { ...fallback, ...data, name: data.name || s.name, poster_path: data.poster_path || s.poster } : fallback;
      return tmdbCatalogs.toMeta(r, s.imdb, 'series');
    }),
  );
}

function formatDay(iso, language) {
  try {
    return new Intl.DateTimeFormat(language || 'pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
  } catch {
    return iso;
  }
}

module.exports = { HIGHLIGHTS_ID, highlightsCatalog, highlightsName, highlightMetas, catalogs, catalogMetas, owns, docsName, isDocsName, DOCS_NAMES, TOPICS, IDS };
