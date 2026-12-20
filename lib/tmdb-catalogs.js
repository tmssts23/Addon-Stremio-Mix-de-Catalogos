// Catálogos gerais do TMDB, ao estilo das plataformas de streaming: Top 10 Hoje, Acabados de Chegar,
// Popular, Em Tendência, Mais Bem Avaliados, Nos Cinemas, Brevemente, filas temáticas (Família,
// Comédias, Aclamados, Séries para Maratonar, Minisséries, Filmes com menos de 90 minutos), Por Ano
// e Por Língua. Os nomes não dizem de onde vêm os dados. Cada título é devolvido com o ID IMDb (tt…),
// para as fichas e os streams funcionarem com os outros addons. Precisa da chave do TMDB da instalação.
const API = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p';
const LIST_TTL = 3 * 3600 * 1000;
const TIMEOUT = 8000;

// Pela ordem em que aparecem no ecrã inicial.
const NAMES = {
  top10: { pt: 'Top 10 Hoje', en: 'Top 10 Today', es: 'Top 10 de Hoy', fr: 'Top 10 du Jour', it: 'Top 10 di Oggi', de: 'Top 10 Heute' },
  novidades: { pt: 'Acabados de Chegar', en: 'Just Arrived', es: 'Recién Llegados', fr: 'Tout Juste Arrivés', it: 'Appena Arrivati', de: 'Neu Eingetroffen' },
  popular: { pt: 'Popular', en: 'Popular', es: 'Popular', fr: 'Populaire', it: 'Popolari', de: 'Beliebt' },
  tendencias: { pt: 'Em Tendência', en: 'Trending', es: 'Tendencias', fr: 'Tendances', it: 'Di tendenza', de: 'Im Trend' },
  top: { pt: 'Mais Bem Avaliados', en: 'Top Rated', es: 'Mejor Valorados', fr: 'Les Mieux Notés', it: 'Più Votati', de: 'Bestbewertet' },
  cinemas: { pt: 'Nos Cinemas', en: 'In Theaters', es: 'En Cines', fr: 'Au Cinéma', it: 'Al Cinema', de: 'Im Kino' },
  brevemente: { pt: 'Brevemente', en: 'Coming Soon', es: 'Próximamente', fr: 'Prochainement', it: 'Prossimamente', de: 'Demnächst' },
  familia: { pt: 'Para Ver em Família', en: 'Family Night', es: 'Para Ver en Familia', fr: 'À Voir en Famille', it: 'Da Vedere in Famiglia', de: 'Für die Ganze Familie' },
  comedias: { pt: 'Comédias para Rir', en: 'Comedies to Laugh', es: 'Comedias para Reír', fr: 'Comédies pour Rire', it: 'Commedie per Ridere', de: 'Komödien zum Lachen' },
  aclamados: { pt: 'Aclamados pela Crítica', en: 'Critically Acclaimed', es: 'Aclamadas por la Crítica', fr: 'Acclamés par la Critique', it: 'Acclamati dalla Critica', de: 'Von Kritikern Gefeiert' },
  maratonar: { pt: 'Séries para Maratonar', en: 'Binge-Worthy Series', es: 'Series para Maratonear', fr: 'Séries à Dévorer', it: 'Serie da Divorare', de: 'Serien zum Durchschauen' },
  minisseries: { pt: 'Minisséries', en: 'Miniseries', es: 'Miniseries', fr: 'Mini-Séries', it: 'Miniserie', de: 'Miniserien' },
  curtos: { pt: 'Filmes com Menos de 90 Minutos', en: 'Movies Under 90 Minutes', es: 'Películas de Menos de 90 Minutos', fr: 'Films de Moins de 90 Minutes', it: 'Film Sotto i 90 Minuti', de: 'Filme unter 90 Minuten' },
  ano: { pt: 'Por Ano', en: 'By Year', es: 'Por Año', fr: 'Par Année', it: 'Per Anno', de: 'Nach Jahr' },
  lingua: { pt: 'Por Língua', en: 'By Language', es: 'Por Idioma', fr: 'Par Langue', it: 'Per Lingua', de: 'Nach Sprache' },
  completo: { pt: 'Catálogo Completo', en: 'Full Catalog', es: 'Catálogo Completo', fr: 'Catalogue Complet', it: 'Catalogo Completo', de: 'Gesamtkatalog' },
};
const KINDS = Object.keys(NAMES);
// Tipos de cada catálogo (os que não estão aqui têm filmes e séries).
const KIND_TYPES = { cinemas: ['movie'], curtos: ['movie'], maratonar: ['series'], minisseries: ['series'] };
const typesOf = (kind) => KIND_TYPES[kind] || ['movie', 'series'];
// Catálogos com filtro de categorias (opcional) e catálogos que só aparecem no Descobrir.
// (Todos menos o Top 10, que é sempre os 10 mais vistos do dia.)
const WITH_CATEGORIES = ['novidades', 'popular', 'tendencias', 'top', 'cinemas', 'brevemente', 'familia', 'comedias', 'aclamados', 'maratonar', 'minisseries', 'curtos'];
const DISCOVER_ONLY = ['ano', 'lingua', 'completo'];
// Primeira opção do filtro do Catálogo Completo: todos os géneros.
const ALL = { pt: 'Todos', en: 'All', es: 'Todos', fr: 'Tous', it: 'Tutti', de: 'Alle' };
// Filas do ecrã inicial com rotação diária (10 títulos por dia). O Top 10, Nos Cinemas e Brevemente
// ficam fixos: nessas a ordem é o que interessa.
const ROTATING = ['novidades', 'popular', 'tendencias', 'top', 'familia', 'comedias', 'aclamados', 'maratonar', 'minisseries', 'curtos'];
const TOP_MARKS = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
const ID_PREFIX = 'tmdbcat-';
// Pesquisa: um catálogo de filmes e um de séries que só respondem quando se escreve no Pesquisar.
// Não aparecem no início nem no Descobrir (o "search" é obrigatório).
const SEARCH_ID = `${ID_PREFIX}pesquisa`;
const SEARCH_NAMES = { pt: 'Pesquisa', en: 'Search', es: 'Búsqueda', fr: 'Recherche', it: 'Ricerca', de: 'Suche' };
function searchCatalogs(lang) {
  return ['movie', 'series'].map((type) => ({
    type,
    id: SEARCH_ID,
    name: label(SEARCH_NAMES, lang),
    extra: [{ name: 'search', isRequired: true }, { name: 'skip', isRequired: false }],
    extraSupported: ['search', 'skip'],
    extraRequired: ['search'],
  }));
}
// Faixa etária na pesquisa (o TMDB não filtra a pesquisa por idade): até 12 anos, só animação, família e
// infantil; até 16 e sem restrição, tudo (sem conteúdo adulto).
function ageFits(r, tv, age) {
  if (!age || age > 12) return true;
  const genres = r.genre_ids || [];
  const ok = age <= 6 ? (tv ? [10762] : [10751]) : tv ? [10762, 10751, 16] : [10751, 16];
  return genres.some((g) => ok.includes(g));
}

// Línguas originais do filtro "Por Língua" (código ISO 639-1 do TMDB).
const LANGUAGES = [
  ['pt', { pt: 'Português', en: 'Portuguese', es: 'Portugués', fr: 'Portugais', it: 'Portoghese', de: 'Portugiesisch' }],
  ['en', { pt: 'Inglês', en: 'English', es: 'Inglés', fr: 'Anglais', it: 'Inglese', de: 'Englisch' }],
  ['es', { pt: 'Espanhol', en: 'Spanish', es: 'Español', fr: 'Espagnol', it: 'Spagnolo', de: 'Spanisch' }],
  ['fr', { pt: 'Francês', en: 'French', es: 'Francés', fr: 'Français', it: 'Francese', de: 'Französisch' }],
  ['it', { pt: 'Italiano', en: 'Italian', es: 'Italiano', fr: 'Italien', it: 'Italiano', de: 'Italienisch' }],
  ['de', { pt: 'Alemão', en: 'German', es: 'Alemán', fr: 'Allemand', it: 'Tedesco', de: 'Deutsch' }],
  ['ja', { pt: 'Japonês', en: 'Japanese', es: 'Japonés', fr: 'Japonais', it: 'Giapponese', de: 'Japanisch' }],
  ['ko', { pt: 'Coreano', en: 'Korean', es: 'Coreano', fr: 'Coréen', it: 'Coreano', de: 'Koreanisch' }],
  ['zh', { pt: 'Chinês', en: 'Chinese', es: 'Chino', fr: 'Chinois', it: 'Cinese', de: 'Chinesisch' }],
  ['hi', { pt: 'Hindi', en: 'Hindi', es: 'Hindi', fr: 'Hindi', it: 'Hindi', de: 'Hindi' }],
  ['tr', { pt: 'Turco', en: 'Turkish', es: 'Turco', fr: 'Turc', it: 'Turco', de: 'Türkisch' }],
  ['sv', { pt: 'Sueco', en: 'Swedish', es: 'Sueco', fr: 'Suédois', it: 'Svedese', de: 'Schwedisch' }],
  ['da', { pt: 'Dinamarquês', en: 'Danish', es: 'Danés', fr: 'Danois', it: 'Danese', de: 'Dänisch' }],
  ['no', { pt: 'Norueguês', en: 'Norwegian', es: 'Noruego', fr: 'Norvégien', it: 'Norvegese', de: 'Norwegisch' }],
  ['nl', { pt: 'Neerlandês', en: 'Dutch', es: 'Neerlandés', fr: 'Néerlandais', it: 'Olandese', de: 'Niederländisch' }],
  ['pl', { pt: 'Polaco', en: 'Polish', es: 'Polaco', fr: 'Polonais', it: 'Polacco', de: 'Polnisch' }],
  ['ru', { pt: 'Russo', en: 'Russian', es: 'Ruso', fr: 'Russe', it: 'Russo', de: 'Russisch' }],
  ['th', { pt: 'Tailandês', en: 'Thai', es: 'Tailandés', fr: 'Thaï', it: 'Thailandese', de: 'Thailändisch' }],
];

// Categorias (géneros do TMDB) dos catálogos Popular, Em Tendência e Mais Bem Avaliados.
const G = (id, pt, en, es, fr, it, de) => [id, { pt, en, es, fr, it, de }];
const CATEGORIES = {
  movie: [
    G(28, 'Ação', 'Action', 'Acción', 'Action', 'Azione', 'Action'),
    G(12, 'Aventura', 'Adventure', 'Aventura', 'Aventure', 'Avventura', 'Abenteuer'),
    G(16, 'Animação', 'Animation', 'Animación', 'Animation', 'Animazione', 'Animation'),
    G(35, 'Comédia', 'Comedy', 'Comedia', 'Comédie', 'Commedia', 'Komödie'),
    G(80, 'Crime', 'Crime', 'Crimen', 'Crime', 'Crimine', 'Krimi'),
    G(99, 'Documentário', 'Documentary', 'Documental', 'Documentaire', 'Documentario', 'Dokumentarfilm'),
    G(18, 'Drama', 'Drama', 'Drama', 'Drame', 'Dramma', 'Drama'),
    G(10751, 'Família', 'Family', 'Familia', 'Familial', 'Famiglia', 'Familie'),
    G(14, 'Fantasia', 'Fantasy', 'Fantasía', 'Fantastique', 'Fantasy', 'Fantasy'),
    G(878, 'Ficção Científica', 'Science Fiction', 'Ciencia Ficción', 'Science-Fiction', 'Fantascienza', 'Science-Fiction'),
    G(36, 'História', 'History', 'Historia', 'Histoire', 'Storia', 'Historie'),
    G(27, 'Terror', 'Horror', 'Terror', 'Horreur', 'Horror', 'Horror'),
    G(10402, 'Música', 'Music', 'Música', 'Musique', 'Musica', 'Musik'),
    G(9648, 'Mistério', 'Mystery', 'Misterio', 'Mystère', 'Mistero', 'Mystery'),
    G(10749, 'Romance', 'Romance', 'Romance', 'Romance', 'Romantico', 'Liebesfilm'),
    G(53, 'Thriller', 'Thriller', 'Suspense', 'Thriller', 'Thriller', 'Thriller'),
    G(10752, 'Guerra', 'War', 'Bélica', 'Guerre', 'Guerra', 'Kriegsfilm'),
    G(37, 'Faroeste', 'Western', 'Western', 'Western', 'Western', 'Western'),
  ],
  series: [
    G(10759, 'Ação e Aventura', 'Action & Adventure', 'Acción y Aventura', 'Action & Aventure', 'Azione e Avventura', 'Action & Abenteuer'),
    G(16, 'Animação', 'Animation', 'Animación', 'Animation', 'Animazione', 'Animation'),
    G(35, 'Comédia', 'Comedy', 'Comedia', 'Comédie', 'Commedia', 'Komödie'),
    G(80, 'Crime', 'Crime', 'Crimen', 'Crime', 'Crimine', 'Krimi'),
    G(99, 'Documentário', 'Documentary', 'Documental', 'Documentaire', 'Documentario', 'Dokumentarfilm'),
    G(18, 'Drama', 'Drama', 'Drama', 'Drame', 'Dramma', 'Drama'),
    G(10751, 'Família', 'Family', 'Familia', 'Familial', 'Famiglia', 'Familie'),
    G(10762, 'Infantil', 'Kids', 'Infantil', 'Enfants', 'Bambini', 'Kinder'),
    G(9648, 'Mistério', 'Mystery', 'Misterio', 'Mystère', 'Mistero', 'Mystery'),
    G(10764, 'Reality', 'Reality', 'Reality', 'Téléréalité', 'Reality', 'Reality-TV'),
    G(10765, 'Ficção Científica e Fantasia', 'Sci-Fi & Fantasy', 'Ciencia Ficción y Fantasía', 'Science-Fiction & Fantastique', 'Fantascienza e Fantasy', 'Science-Fiction & Fantasy'),
    G(10766, 'Novela', 'Soap', 'Telenovela', 'Feuilleton', 'Soap', 'Seifenoper'),
    G(10768, 'Guerra e Política', 'War & Politics', 'Bélica y Política', 'Guerre & Politique', 'Guerra e Politica', 'Krieg & Politik'),
    G(37, 'Faroeste', 'Western', 'Western', 'Western', 'Western', 'Western'),
  ],
};
const categoryId = (type, label) => {
  const found = CATEGORIES[type].find(([, names]) => Object.values(names).includes(label));
  return found ? found[0] : null;
};

const label = (names, lang) => names[lang] || names.en;
const years = () => {
  const now = new Date().getUTCFullYear();
  return Array.from({ length: now - 1950 + 1 }, (_, i) => String(now - i));
};

// Catálogos para o manifest, pela ordem de NAMES (filmes e depois séries de cada um). Por Ano e Por
// Língua só aparecem no Descobrir (o filtro é obrigatório); os outros também no início.
// noDocs: os documentários têm separador próprio, por isso saem dos filmes e das séries (e a categoria
// "Documentário" sai do filtro).
const DOCS_GENRE = 99;
// As séries de serviços de emergência (COPS, Live PD, 24 Hours in A&E…) ficam no tema "Serviços de
// Emergência" dos Documentários, mesmo as que o TMDB tem só como reality: também saem do separador Séries.
let EMERGENCY_TV = new Set();
try {
  EMERGENCY_TV = new Set(require('../data/emergency-series.json').map((s) => s.id));
} catch {
  // sem a lista: só o género Documentário
}
const isDoc = (r) => (r.genre_ids || []).includes(DOCS_GENRE) || (r.title === undefined && EMERGENCY_TV.has(r.id));
function catalogs(kinds, lang, noDocs = false) {
  const out = [];
  const cats = (type) => CATEGORIES[type].filter(([id]) => !(noDocs && id === DOCS_GENRE));
  for (const kind of KINDS.filter((k) => kinds.includes(k))) {
    for (const type of typesOf(kind)) {
      const base = { type, id: `${ID_PREFIX}${kind}`, name: label(NAMES[kind], lang) };
      if (kind === 'top10') {
        // Sempre 10 títulos, sem mais páginas.
        out.push({ ...base, extra: [], extraSupported: [] });
        continue;
      }
      if (!WITH_CATEGORIES.includes(kind) && !DISCOVER_ONLY.includes(kind)) {
        out.push({ ...base, extra: [{ name: 'skip', isRequired: false }], extraSupported: ['skip'] });
        continue;
      }
      if (DISCOVER_ONLY.includes(kind)) {
        const options =
          kind === 'ano'
            ? years()
            : kind === 'completo'
              ? [label(ALL, lang), ...cats(type).map(([, names]) => label(names, lang))]
              : LANGUAGES.map(([, names]) => label(names, lang));
        out.push({
          ...base,
          genres: options,
          extra: [{ name: 'genre', options, isRequired: true }, { name: 'skip', isRequired: false }],
          extraSupported: ['genre', 'skip'],
          extraRequired: ['genre'],
        });
      } else {
        // Categorias opcionais: sem nenhuma escolhida, o catálogo mostra tudo (e aparece no início).
        // Nas Séries de Família e Comédias não entram reality shows (tvExtra): sem essa categoria, que
        // estaria sempre vazia.
        const noReality = type === 'series' && (kind === 'familia' || kind === 'comedias');
        const options = cats(type).filter(([id]) => !(noReality && id === 10764)).map(([, names]) => label(names, lang));
        out.push({
          ...base,
          genres: options,
          extra: [{ name: 'genre', options, isRequired: false }, { name: 'skip', isRequired: false }],
          extraSupported: ['genre', 'skip'],
        });
      }
    }
  }
  return out;
}

const owns = (catalogId) => String(catalogId).startsWith(ID_PREFIX);

// ---- Pedidos ao TMDB ----
const LIST_CACHE = new Map();
const IMDB_CACHE = new Map(); // "movie:123" -> "tt…" ou ""

// Falhas passageiras do TMDB (demasiados pedidos, erro do servidor, rede): tenta mais 2 vezes, cada
// tentativa a contar no orçamento. Uma falha não pode passar por "a lista acabou".
// Devolve os dados; null se o TMDB recusou de vez (ex.: chave errada, título apagado); undefined se
// falhou só agora (ou sem orçamento): fica para o próximo pedido.
const RETRIES = 2;
async function tmdbGet(path, params, key, budget) {
  const auth = key.length > 40 ? { Authorization: `Bearer ${key}` } : null;
  const query = new URLSearchParams({ ...params, ...(auth ? {} : { api_key: key }) });
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT);
    let retry = false;
    try {
      const res = await fetch(`${API}${path}?${query}`, { headers: { Accept: 'application/json', ...(auth || {}) }, signal: controller.signal });
      if (res.ok) return await res.json();
      retry = res.status === 429 || res.status >= 500;
      if (!retry) return null;
    } catch {
      if (controller.signal.aborted) return undefined; // sem resposta em 8 s: não volta a esperar
      retry = true;
    } finally {
      clearTimeout(timer);
    }
    if (attempt >= RETRIES || (budget && budget.left <= 0)) return undefined;
    if (budget) budget.left--;
    await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
  }
}

// `budget` conta os pedidos ao TMDB feitos neste pedido da app: o Cloudflare Workers grátis só deixa
// 50 pedidos externos por pedido. O que está em cache não conta.
async function cachedList(path, params, key, budget) {
  const cacheKey = `${path}?${new URLSearchParams(params)}`;
  const hit = LIST_CACHE.get(cacheKey);
  if (hit && Date.now() - hit.t < LIST_TTL) return hit.data;
  if (budget) {
    if (budget.left <= 0) return undefined; // sem orçamento: fica para o próximo pedido
    budget.left--;
  }
  const data = await tmdbGet(path, params, key, budget);
  if (data) {
    if (LIST_CACHE.size > 2000) LIST_CACHE.clear();
    LIST_CACHE.set(cacheKey, { t: Date.now(), data });
  }
  return data;
}

// Títulos sem tradução na língua escolhida vêm do TMDB com o nome original, às vezes noutra escrita
// (tâmil, chinês, árabe…). Nesses, usa o nome em inglês (a mesma página da lista, em inglês: 1 pedido).
const NO_LATIN = (text) => Boolean(text) && !/[A-Za-zÀ-ɏ]/.test(text);
async function readableNames(path, params, results, ctx, budget) {
  if (!results.some((r) => NO_LATIN(r.title || r.name)) || String(ctx.language || '').startsWith('en')) return results;
  const en = await cachedList(path, { ...params, language: 'en-US' }, ctx.key, budget);
  const names = new Map(((en && en.results) || []).map((r) => [r.id, r.title || r.name]));
  return results.map((r) => {
    const name = r.title || r.name;
    const english = names.get(r.id);
    if (!NO_LATIN(name) || !english || NO_LATIN(english)) return r;
    return r.title ? { ...r, title: english } : { ...r, name: english };
  });
}

// Página de uma lista. Com dois níveis (req[2]), as páginas do 2.º nível vêm a seguir às do 1.º.
// Devolve { data, params } (params: os parâmetros do pedido feito, para os nomes em inglês).
const MAX_PAGE = 500; // o máximo de páginas que o TMDB dá por pedido
async function listPage(req, page, key, budget) {
  const pageA = { ...req[1], page: String(page) };
  if (!req[2]) return { data: await cachedList(req[0], pageA, key, budget), params: pageA };
  const first = await cachedList(req[0], { ...req[1], page: '1' }, key, budget);
  if (!first) return { data: first, params: pageA }; // null ou undefined (ver tmdbGet)
  // 1.º nível vazio (nenhum título com votos suficientes): passa logo ao 2.º.
  const pagesA = (first.results || []).length ? Math.min(first.total_pages || 0, MAX_PAGE) : 0;
  if (page <= pagesA) {
    const data = page === 1 ? first : await cachedList(req[0], pageA, key, budget);
    return { data: data && { ...data, total_pages: pagesA + MAX_PAGE }, params: pageA };
  }
  const pageB = { ...req[2], page: String(page - pagesA) };
  const data = await cachedList(req[0], pageB, key, budget);
  return { data: data && { ...data, total_pages: pagesA + Math.min(data.total_pages || 0, MAX_PAGE) }, params: pageB };
}
const listKeyOf = (req) => `${req[0]}?${new URLSearchParams(req[1])}${req[2] ? `&&${new URLSearchParams(req[2])}` : ''}`;
// Títulos sem capa não aparecem (ficavam como um cartão vazio).
const hasPoster = (r) => Boolean(r.poster_path);

// Uma lista já em cache (sem pedir ao TMDB), ou null.
function cachedOnly(path, params) {
  const hit = LIST_CACHE.get(`${path}?${new URLSearchParams(params)}`);
  return hit && Date.now() - hit.t < LIST_TTL ? hit.data : null;
}

async function imdbId(kind, id, key, budget) {
  const cacheKey = `${kind}:${id}`;
  if (IMDB_CACHE.has(cacheKey)) return IMDB_CACHE.get(cacheKey);
  if (budget) {
    if (budget.left <= 0) return undefined; // sem orçamento: fica para o próximo pedido
    budget.left--;
  }
  const data = await tmdbGet(`/${kind}/${id}/external_ids`, {}, key, budget);
  if (data === undefined) return undefined; // falhou só agora: fica para o próximo pedido
  if (!data) return ''; // o TMDB não o tem (ex.: título apagado)
  const value = data.imdb_id || '';
  if (IMDB_CACHE.size > 50000) IMDB_CACHE.clear();
  IMDB_CACHE.set(cacheKey, value);
  return value;
}

// Faixa etária: nos filmes, a classificação dos EUA (a mais completa no TMDB); nas séries, que não têm
// esse filtro, as categorias infantis e de família.
function ageParams(tv, age) {
  if (!age) return {};
  if (!tv) {
    const cert = { certification_country: 'US', 'certification.lte': age <= 6 ? 'G' : age <= 12 ? 'PG' : 'PG-13' };
    // O filtro dos EUA deixa passar filmes sem classificação nos EUA (ex.: Midsommar aparecia com "até 6
    // anos"): os géneros fecham essa porta. Até 6: só família e animação, sem terror, thriller, crime nem
    // guerra. Até 12: sem terror nem thriller.
    if (age <= 6) return { ...cert, with_genres: '10751|16', without_genres: '27|53|80|10752' };
    if (age <= 12) return { ...cert, without_genres: '27|53' };
    return cert;
  }
  // Séries: géneros e a classificação dos EUA (TV-G, TV-PG, TV-14). Só os géneros deixavam passar
  // animação para adultos (ex.: Family Guy com "até 12 anos").
  const tvCert = (c) => ({ certification_country: 'US', 'certification.lte': c });
  if (age <= 6) return { with_genres: '10762', without_genres: '80|10768', ...tvCert('TV-G') };
  if (age <= 12) return { with_genres: '10762|10751|16', without_genres: '80|10768', ...tvCert('TV-PG') };
  return tvCert('TV-14');
}

function listRequest(kind, type, genre, ctx) {
  const tv = type === 'series';
  const media = tv ? 'tv' : 'movie';
  const base = { language: ctx.language };
  // Sem mínimo de votos: a lista toda do TMDB (pela popularidade, os títulos com poucos votos ficam no fim).
  const discover = { ...base, sort_by: 'popularity.desc', include_adult: 'false', ...ageParams(tv, ctx.age) };
  if (ctx.noDocs) discover.without_genres = [discover.without_genres, String(DOCS_GENRE)].filter(Boolean).join('|');
  const category = ['popular', 'tendencias', 'top'].includes(kind) && genre ? categoryId(type, genre) : null;
  // Com categoria ou faixa etária, as listas fazem-se com a pesquisa avançada do TMDB.
  if (category || (ctx.age && ['popular', 'tendencias', 'top'].includes(kind))) {
    const genres = [category, discover.with_genres].filter(Boolean).join(',');
    const withGenre = { ...discover, ...(genres ? { with_genres: genres } : {}) };
    if (kind === 'top') return [`/discover/${media}`, { ...withGenre, sort_by: 'vote_average.desc', 'vote_count.gte': tv ? '200' : '500' }];
    if (kind === 'tendencias') {
      // Em tendência numa categoria: os mais populares que estrearam nos últimos 90 dias (filmes) ou
      // no último ano (séries, que estreiam menos e têm menos votos).
      const since = new Date(Date.now() - (tv ? 365 : 90) * 86400000).toISOString().slice(0, 10);
      return [`/discover/${media}`, { ...withGenre, [tv ? 'first_air_date.gte' : 'primary_release_date.gte']: since }];
    }
    return [`/discover/${media}`, { ...withGenre, ...(ctx.region && !tv ? { region: ctx.region } : {}) }];
  }
  if (kind === 'popular') return [`/${media}/popular`, { ...base, ...(ctx.region ? { region: ctx.region } : {}) }];
  if (kind === 'tendencias') return [`/trending/${media}/week`, base];
  if (kind === 'top') return [`/${media}/top_rated`, base];
  // Sem filtro ("Todos os géneros" no Nuvio): Por Ano mostra o ano atual e Por Língua todas as línguas.
  if (kind === 'ano') {
    const year = /^\d{4}$/.test(genre || '') ? genre : String(new Date().getUTCFullYear());
    return [`/discover/${media}`, { ...discover, [tv ? 'first_air_date_year' : 'primary_release_year']: year }];
  }
  // Catálogo Completo: toda a base, dos mais populares para os menos, sem mínimo de votos.
  if (kind === 'completo') {
    const cat = genre ? categoryId(type, genre) : null;
    const { 'vote_count.gte': _votes, ...all } = discover;
    const genres = [all.with_genres, cat ? String(cat) : null].filter(Boolean).join(',');
    return [`/discover/${media}`, { ...all, ...(genres ? { with_genres: genres } : {}) }];
  }
  if (kind === 'lingua') {
    const found = LANGUAGES.find(([, names]) => Object.values(names).includes(genre));
    return [`/discover/${media}`, found ? { ...discover, with_original_language: found[0] } : discover];
  }

  // Filas ao estilo das plataformas de streaming.
  if (kind === 'top10') return ctx.age ? [`/discover/${media}`, discover] : [`/trending/${media}/day`, base];
  const request = streamingRow(kind, tv, media, discover, ctx);
  if (!request) return null;
  // Categoria escolhida no Descobrir (opcional): junta-se às outras condições da fila.
  const cat = genre ? categoryId(type, genre) : null;
  const addCat = (params) => params && { ...params, with_genres: [params.with_genres, String(cat)].filter(Boolean).join(',') };
  if (cat) return request.map((part, i) => (i ? addCat(part) : part));
  return request;
}

function streamingRow(kind, tv, media, discover, ctx) {
  const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
  const region = ctx.region ? { region: ctx.region } : {};
  const withGenre = (id) => [discover.with_genres, String(id)].filter(Boolean).join(',');
  if (kind === 'novidades') {
    // Só o que já se pode ver em casa, saído nos últimos 30 dias. Os filmes que estão só nos cinemas
    // ficam no Nos Cinemas.
    // Filmes: a primeira saída em streaming/venda digital ou em DVD/Blu-ray (em qualquer país) foi nos
    // últimos 30 dias (confirmado depois, em DATED), e estreados há menos de um ano (sem edições novas em
    // disco de filmes antigos).
    if (!tv) {
      return ['/discover/movie', {
        ...discover,
        with_release_type: '4|5',
        'release_date.gte': day(-30),
        'release_date.lte': day(0),
        'primary_release_date.gte': day(-365),
      }];
    }
    // Séries: estreadas nos últimos 30 dias e já disponíveis em streaming, aluguer ou compra digital no
    // país escolhido (sem país: nos EUA).
    return ['/discover/tv', {
      ...discover,
      'first_air_date.gte': day(-30),
      'first_air_date.lte': day(0),
      watch_region: ctx.region || 'US',
      with_watch_monetization_types: 'flatrate|free|ads|rent|buy',
    }];
  }
  // Nos Cinemas e Brevemente: só filmes novos (estreia mundial há menos de um ano), sem reposições de
  // filmes antigos. Com país: as datas de estreia nesse país; sem país (Mundo): a estreia mundial.
  const recent = { 'primary_release_date.gte': day(-365) };
  // Os três catálogos de filmes (Acabados de Chegar, Nos Cinemas e Brevemente) usam a primeira data de cada
  // tipo de lançamento, seja em que país for, para cada filme estar só num deles: por estrear (Brevemente)
  // -> estreou nos cinemas (Nos Cinemas) -> saiu em digital ou disco (Acabados de Chegar). O TMDB filtra
  // por qualquer data no intervalo; a primeira data confirma-se depois, filme a filme (DATED).
  if (kind === 'cinemas') {
    // Em exibição nas salas: a primeira estreia nos cinemas foi nas últimas 6 semanas e ainda não saiu em
    // digital nem em disco em lado nenhum.
    const window = { with_release_type: '2|3', 'release_date.gte': day(-42), 'release_date.lte': day(0), ...recent };
    return [`/discover/movie`, { ...discover, 'vote_count.gte': '0', ...window }];
  }
  if (kind === 'brevemente' && tv) {
    // Séries novas que estreiam nos próximos 6 meses (sem programas de notícias nem talk shows).
    // Faixa etária: antes da estreia ainda não há classificação (o filtro dava a lista vazia), por isso
    // vale o género. Até 12 anos, só Infantil e Família (a animação por estrear pode ser para adultos);
    // até 16, sem Crime nem Guerra.
    const { certification_country: _country, 'certification.lte': _cert, ...rest } = discover;
    const byAge = !ctx.age ? {} : ctx.age <= 12 ? { with_genres: ctx.age <= 6 ? '10762' : '10762|10751' } : {};
    return ['/discover/tv', {
      ...rest,
      ...byAge,
      'first_air_date.gte': day(1),
      'first_air_date.lte': day(180),
      without_genres: [...new Set([rest.without_genres, ctx.age ? '80|10768' : '', '10763|10767'].filter(Boolean).join('|').split('|'))].join('|'),
    }];
  }
  if (kind === 'brevemente') {
    // Filmes que ainda não estrearam em lado nenhum (nos cinemas ou logo em streaming/digital) nos
    // próximos 6 meses. Quando estreiam, passam para o Nos Cinemas ou para o Acabados de Chegar.
    // Primeiro os que vão estrear nos cinemas, depois os restantes (ex.: os que saem logo em streaming).
    // Só os que ainda não estrearam em lado nenhum (nem nos cinemas, nem em digital, nem em disco).
    const unreleased = { ...discover, 'vote_count.gte': '0', 'primary_release_date.gte': day(1), 'primary_release_date.lte': day(180) };
    const cinema = { ...discover, 'vote_count.gte': '0', with_release_type: '2|3', 'release_date.gte': day(1), 'release_date.lte': day(180), ...recent };
    return ['/discover/movie', cinema, unreleased];
  }
  // Nas séries: sem reality shows, talk shows nem programas de notícias, e só as que já têm algum público.
  // Mínimos de votos baixos: no Descobrir aparece toda a base do TMDB que cabe na fila (o ecrã inicial
  // mostra os mais populares, por isso não muda).
  const tvExtra = tv ? { without_genres: [discover.without_genres, '10763|10764|10767'].filter(Boolean).join('|') } : {};
  if (kind === 'familia') return [`/discover/${media}`, { ...discover, with_genres: withGenre(10751), ...tvExtra }];
  if (kind === 'comedias') return [`/discover/${media}`, { ...discover, with_genres: withGenre(35), ...tvExtra }];
  if (kind === 'aclamados') return [`/discover/${media}`, { ...discover, sort_by: 'vote_average.desc', 'vote_count.gte': tv ? '500' : '2000' }];
  if (kind === 'maratonar') return ['/discover/tv', { ...discover, with_status: '3', 'vote_average.gte': '7.5', 'vote_count.gte': '300' }];
  if (kind === 'minisseries') return ['/discover/tv', { ...discover, with_type: '2' }];
  if (kind === 'curtos') return ['/discover/movie', { ...discover, 'with_runtime.gte': '60', 'with_runtime.lte': '90' }];
  return null;
}

// Títulos de um catálogo. `ctx`: { key, language ("pt-PT"), region ("PT") }.
// A app pede a página seguinte com skip = títulos já recebidos. Como alguns títulos do TMDB não têm
// ID IMDb (ficam de fora) e o TMDB às vezes repete títulos entre páginas, junta-se a lista já limpa
// página a página do TMDB (guardadas em cache) e devolve-se exatamente o bloco [skip, skip + 20).
const PAGE_SIZE = 20;
const MAX_TMDB_PAGES = 40;
const ON_WORKERS = typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';
// Escolha do dia: entre os títulos das 2 primeiras páginas do TMDB (até 40). São no máximo 42 pedidos
// ao TMDB, dentro do limite do Cloudflare, por isso a escolha é sempre a mesma em todos os servidores.
const ROTATION_PAGES = 2;
const { rotate, SIZE: ROTATION_SIZE } = require('./rotation');
const releaseDates = require('./release-dates');

function toMeta(r, tt, type) {
  const date = r.release_date || r.first_air_date || '';
  return {
    id: tt,
    type,
    name: r.title || r.name,
    poster: r.poster_path ? `${IMG}/w342${r.poster_path}` : undefined,
    background: r.backdrop_path ? `${IMG}/w1280${r.backdrop_path}` : undefined,
    posterShape: 'poster',
    description: r.overview || undefined,
    releaseInfo: date.slice(0, 4) || undefined,
    released: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date) ? `${date}T00:00:00.000Z` : undefined,
    imdbRating: r.vote_average ? r.vote_average.toFixed(1) : undefined,
  };
}

async function catalogMetas(catalogId, type, extra, ctx) {
  if (catalogId === SEARCH_ID) {
    const query = String(extra.search || '').trim();
    if (!query || !ctx.key || !['movie', 'series'].includes(type)) return [];
    const tv = type === 'series';
    const req = [`/search/${tv ? 'tv' : 'movie'}`, { query, language: ctx.language, include_adult: 'false' }];
    return fullCatalogPage(req, type, Math.max(0, parseInt(extra.skip, 10) || 0), ctx, (r) => ageFits(r, tv, ctx.age));
  }
  const kind = String(catalogId).slice(ID_PREFIX.length);
  if (!KINDS.includes(kind) || !ctx.key || !typesOf(kind).includes(type)) return [];
  const req = listRequest(kind, type, extra.genre, ctx);
  if (!req) return [];
  // Com uma categoria escolhida (Ação, Comédia…), do mais bem avaliado para o pior. Com um mínimo de
  // votos, para a nota querer dizer alguma coisa (sem isso, um título com 1 voto de 10 ia à frente).
  // Brevemente fica pela popularidade: os filmes ainda não estrearam e não têm notas.
  if (extra.genre && categoryId(type, extra.genre) && kind !== 'brevemente' && kind !== 'top10') {
    // Dois níveis, para a lista ficar toda: primeiro os que têm votos suficientes (nota fiável), da
    // melhor para a pior; depois os restantes, também pela nota. Nos catálogos que são definidos pelos
    // votos (Mais Bem Avaliados, Aclamados, Maratonar) fica só o primeiro nível.
    const min = kind === 'novidades' ? (type === 'series' ? 5 : 10) : kind === 'cinemas' ? 5 : type === 'series' ? 100 : 200;
    const votes = Math.max(Number(req[1]['vote_count.gte'] || 0), min);
    const sorted = { ...req[1], sort_by: 'vote_average.desc' };
    req[1] = { ...sorted, 'vote_count.gte': String(votes) };
    if (!['top', 'aclamados', 'maratonar'].includes(kind)) {
      const { 'vote_count.gte': _ignored, ...rest } = sorted;
      req[2] = { ...rest, 'vote_count.lte': String(votes - 1) };
    }
  }
  const skip = Math.max(0, parseInt(extra.skip, 10) || 0);
  if (kind === 'top10' && skip > 0) return [];
  const noDoc = (r) => !(ctx.noDocs && isDoc(r));
  if (kind === 'completo') return fullCatalogPage(req, type, skip, ctx, noDoc);
  // Descobrir (com categoria, ou a seguir aos primeiros títulos da rotação): a base toda do TMDB que
  // coincide com a fila, uma página do TMDB por pedido da app. Assim não há limite de páginas nem se
  // passa o limite de pedidos do Cloudflare (antes, as listas paravam ao fim de algumas páginas).
  if (kind === 'brevemente' && type === 'series') return (await fullCatalogPage(req, type, skip, ctx, noDoc)).map((m) => withPremiere(m, ctx.language));
  const dated = type === 'movie' && DATED[kind] ? DATED[kind](ctx.language) : null;
  if ((kind === 'cinemas' || kind === 'brevemente') && dated) return fullCatalogPage(req, type, skip, ctx, noDoc, undefined, dated);
  const fixed = kind === 'top10';
  if (!fixed && extra.genre) return fullCatalogPage(req, type, skip, ctx, noDoc, undefined, dated);
  // A seguir à escolha do dia (a app já tem as 2 primeiras páginas): da 3.ª página em diante. Noutro
  // servidor, sem saber onde começa cada página, estima-se a partir daí (~19 títulos por página).
  if (ROTATING.includes(kind) && skip > ROTATION_SIZE) {
    const estimate = (s) => (s <= 40 ? ROTATION_PAGES + 1 : ROTATION_PAGES + 1 + Math.round((s - 40) / 19));
    return fullCatalogPage(req, type, skip, ctx, noDoc, estimate, dated);
  }
  const media = type === 'series' ? 'tv' : 'movie';
  const out = [];
  const seen = new Set();
  // No Cloudflare Workers (grátis: 50 pedidos externos por pedido) há um orçamento de 45 pedidos ao TMDB.
  // As páginas já pedidas ficam em cache, por isso a app vai buscando as seguintes sem passar o limite.
  const budget = ON_WORKERS ? { left: 45 } : null;
  // Filas do ecrã inicial com rotação (sem categoria escolhida): 10 títulos do dia, escolhidos entre os
  // títulos das ROTATION_PAGES primeiras páginas.
  const rotating = ROTATING.includes(kind) && !extra.genre;
  const need = rotating ? Infinity : kind === 'top10' ? 10 : skip + PAGE_SIZE;
  const lastPage = rotating ? ROTATION_PAGES : MAX_TMDB_PAGES;
  const listKey = listKeyOf(req);
  const starts = [0];
  for (let page = 1; page <= lastPage && out.length < need; page++) {
    const { data, params } = await listPage(req, page, ctx.key, budget);
    if (!data) break;
    const results = await readableNames(req[0], params, (data.results || []).filter((r) => !seen.has(r.id) && hasPoster(r) && !(ctx.noDocs && isDoc(r)) && (kind !== 'top10' || premiered(r))), ctx, budget);
    results.forEach((r) => seen.add(r.id));
    const infos = dated ? await Promise.all(results.map((r) => movieInfo(r.id, ctx.key, budget))) : null;
    const ids = dated ? infos.map((info) => (info === undefined ? undefined : (info && info.external_ids && info.external_ids.imdb_id) || '')) : await Promise.all(results.map((r) => imdbId(media, r.id, ctx.key, budget)));
    // Página incompleta por falta de orçamento: para aqui (fica para o próximo pedido, já com cache).
    if (ids.some((id) => id === undefined)) break;
    results.forEach((r, i) => {
      if (!ids[i] || out.some((m) => m.id === ids[i])) return;
      const meta = dated ? dated(toMeta(r, ids[i], type), infos[i], params) : toMeta(r, ids[i], type);
      if (meta) out.push(meta);
    });
    starts[page] = out.length;
    if (rotating) BOUNDS.set(listKey, starts);
    if (page >= (data.total_pages || 1)) break;
  }
  if (rotating) {
    const name = `tmdb|${kind}|${type}|${ctx.language}|${ctx.age || 0}`;
    return rotate(out, { name, day: ctx.day || new Date().toISOString().slice(0, 10), skip, pool: out.length, pageSize: PAGE_SIZE });
  }
  // Top 10: os 10 mais vistos do dia já lançados, numerados.
  if (kind === 'top10') return out.slice(0, 10).map((m, i) => ({ ...m, name: `${TOP_MARKS[i]} ${m.name}` }));
  return out.slice(skip, skip + PAGE_SIZE);
}

// ---- Catálogo Completo ----
// A base toda (até 500 páginas do TMDB, o máximo que ele dá): cada pedido da app devolve uma página do
// TMDB inteira (sem os títulos sem ID IMDb). Para saber que página corresponde a cada "skip", guarda-se
// onde começa cada página já servida; sem essa informação (outro servidor), estima-se pela conta.
const BOUNDS = new Map(); // lista -> [início da página 1, início da página 2, …]
const TMDB_MAX_PAGE = 500;

// No Cloudflare, cada pedido da app pode cair noutro servidor, que não tem o BOUNDS em memória. Sem ele,
// a conta "skip / 20" apontava para uma página já servida (as páginas têm menos de 20 títulos): a app
// recebia só títulos repetidos e parava a meio da lista. Por isso o BOUNDS também fica guardado na cache
// do Cloudflare (partilhada pelos servidores do mesmo centro de dados).
const BOUNDS_TTL = 6 * 3600; // segundos
const edgeCache = () => (ON_WORKERS && typeof caches !== 'undefined' && caches.default) || null;
async function boundsRequest(listKey) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(listKey));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return new Request(`https://bounds.mix-de-catalogos.internal/${hex}`);
}
async function loadBounds(listKey) {
  const cache = edgeCache();
  if (!cache) return null;
  try {
    const hit = await cache.match(await boundsRequest(listKey));
    if (!hit) return null;
    const saved = await hit.json();
    const starts = [];
    (Array.isArray(saved) ? saved : []).forEach((v, i) => {
      if (typeof v === 'number') starts[i] = v;
    });
    return starts;
  } catch {
    return null;
  }
}
async function saveBounds(listKey, starts) {
  const cache = edgeCache();
  if (!cache) return;
  try {
    const body = JSON.stringify(Array.from(starts, (v) => (typeof v === 'number' ? v : null)));
    await cache.put(await boundsRequest(listKey), new Response(body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${BOUNDS_TTL}` } }));
  } catch {
    // sem cache: fica só a memória deste servidor
  }
}
// Junta dois mapas de inícios de página (o da memória tem prioridade).
function mergeStarts(mine, other) {
  const out = [];
  const n = Math.max(mine.length, other.length);
  for (let i = 0; i < n; i++) {
    const v = typeof mine[i] === 'number' ? mine[i] : other[i];
    if (typeof v === 'number') out[i] = v;
  }
  return out;
}
// Onde começar para um "skip": { page, offset }, ou null se não se sabe.
function locate(starts, skip) {
  // A última página que começa neste "skip" (as anteriores com o mesmo início não tinham títulos).
  const exact = starts.lastIndexOf(skip);
  if (exact >= 0) return { page: exact + 1, offset: 0 };
  // "skip" a meio de uma página já conhecida (a rotação do ecrã inicial acaba aos 40 títulos): começa
  // nessa página, sem os títulos que a app já tem.
  const k = starts.findIndex((s, i) => typeof s === 'number' && s < skip && starts[i + 1] > skip);
  return k >= 0 ? { page: k + 1, offset: skip - starts[k] } : null;
}

// `dated` (opcional, só filmes): pede o ID IMDb e as datas de lançamento de cada filme no mesmo pedido, e
// devolve o cartão com as datas, ou null para o tirar da lista.
async function fullCatalogPage(req, type, skip, ctx, keep = () => true, estimate = (s) => Math.floor(s / PAGE_SIZE) + 1, dated = null) {
  const media = type === 'series' ? 'tv' : 'movie';
  const listKey = listKeyOf(req);
  let starts = BOUNDS.get(listKey) || [0];
  let spot = locate(starts, skip);
  // Outro servidor: vai buscar o mapa guardado na cache do Cloudflare.
  if (!spot && skip > 0) {
    const saved = await loadBounds(listKey);
    if (saved) {
      starts = mergeStarts(starts, saved);
      spot = locate(starts, skip);
    }
  }
  // Ainda sem saber: estima pela proporção títulos/página já conhecida (ou pela conta de ~20 por página).
  if (!spot) {
    const known = starts.reduce((best, s, i) => (typeof s === 'number' && s < skip ? i : best), 0);
    spot = { page: known > 0 ? Math.floor(skip / Math.max(1, starts[known] / known)) + 1 : estimate(skip), offset: 0 };
  }
  let page = spot.page;
  let offset = spot.offset;
  const startsBefore = JSON.stringify(starts);
  // 47 pedidos ao TMDB (dos 50 do Cloudflare), mais 2 para ler e guardar o mapa na cache: chega para
  // 2 páginas do TMDB (~21 pedidos cada), mesmo que a primeira não tenha nenhum título válido.
  const budget = ON_WORKERS ? { left: 47 } : null;
  const lastPage = req[2] ? 2 * TMDB_MAX_PAGE : TMDB_MAX_PAGE;
  // Títulos de uma página do TMDB (com capa e ID IMDb), null se a lista acabou, ou { failed } se o
  // TMDB falhou (a página fica para o próximo pedido, inteira).
  async function pageMetas(p) {
    const { data, params } = await listPage(req, p, ctx.key, budget);
    if (data === undefined) return { failed: true };
    if (!data) return null;
    if (!(data.results || []).length) return null;
    // O TMDB às vezes muda a ordem entre páginas e repete títulos: tira os que já vieram na página
    // anterior (se estiver em cache; não gasta pedidos).
    const prevParams = { ...params, page: String(Number(params.page) - 1) };
    const previous = Number(params.page) > 1 ? cachedOnly(req[0], prevParams) : null;
    const before = new Set(((previous && previous.results) || []).map((r) => r.id));
    const results = await readableNames(req[0], params, data.results.filter((r) => !before.has(r.id) && hasPoster(r)).filter(keep), ctx, budget);
    const infos = dated ? await Promise.all(results.map((r) => movieInfo(r.id, ctx.key, budget))) : null;
    const ids = dated ? infos.map((info) => (info === undefined ? undefined : (info && info.external_ids && info.external_ids.imdb_id) || '')) : await Promise.all(results.map((r) => imdbId(media, r.id, ctx.key, budget)));
    if (ids.some((id) => id === undefined)) return { failed: true };
    const metas = [];
    results.forEach((r, i) => {
      if (!ids[i] || metas.some((m) => m.id === ids[i])) return;
      const meta = dated ? dated(toMeta(r, ids[i], type), infos[i], params) : toMeta(r, ids[i], type);
      if (meta) metas.push(meta);
    });
    return { metas, last: p >= Math.min(data.total_pages || 1, lastPage) };
  }
  // Junta páginas do TMDB até ter pelo menos MIN_PAGE títulos (uma página curta ou vazia podia fazer a
  // app parar a meio da lista), sem passar o limite de pedidos do Cloudflare (~21 por página).
  const MIN_PAGE = 10;
  const out = [];
  const seen = new Set();
  let ended = page > lastPage;
  for (let tries = 0; tries < 6 && page <= lastPage; tries++, page++) {
    if (tries > 0 && budget && budget.left < 23) break;
    const got = await pageMetas(page);
    if (!got) {
      ended = true;
      break;
    }
    if (got.failed) {
      // Sem nada para mostrar por causa de uma falha: erro (não "lista vazia", que faria a app parar a
      // lista e guardar a resposta em cache). A app volta a pedir.
      if (!out.length) throw Object.assign(new Error('TMDB indisponível'), { tmdbUnavailable: true });
      break;
    }
    let metas = got.metas;
    const whole = !offset; // a página toda (não a meio de uma página já conhecida)
    if (offset) {
      metas = metas.slice(offset);
      offset = 0;
    }
    if (whole) starts[page - 1] = skip + out.length;
    for (const m of metas) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      out.push(m);
    }
    if (whole) starts[page] = skip + out.length;
    if (got.last) ended = true;
    if (out.length >= MIN_PAGE || got.last) break;
  }
  if (BOUNDS.size > 500) BOUNDS.clear();
  BOUNDS.set(listKey, starts);
  if (JSON.stringify(starts) !== startsBefore) await saveBounds(listKey, starts);
  // Páginas do TMDB sem nenhum título com ID IMDb gastaram os pedidos todos: nada para mostrar, mas a
  // lista não acabou. Erro temporário (uma resposta vazia faria a app parar); o pedido seguinte já
  // começa depois dessas páginas (ficaram no mapa).
  if (!out.length && !ended) throw Object.assign(new Error('TMDB: páginas sem títulos, tenta de novo'), { tmdbUnavailable: true });
  return out;
}

// Séries em Brevemente: a data de estreia por baixo do título e na descrição.
const withPremiere = (m, language) => {
  const date = m.released && m.released.slice(0, 10);
  if (!date) return m;
  return { ...m, releaseInfo: releaseDates.shortDay(date, language), description: [releaseDates.premiere(date, language), m.description].filter(Boolean).join('\n\n') };
};

// ID IMDb e datas de lançamento de um filme num só pedido ao TMDB (undefined: falhou só agora).
async function movieInfo(id, key, budget) {
  const data = await cachedList(`/movie/${id}`, { append_to_response: 'external_ids,release_dates' }, key, budget);
  if (data && data.external_ids) IMDB_CACHE.set(`movie:${id}`, data.external_ids.imdb_id || '');
  return data;
}
// Primeira data (AAAA-MM-DD) de um tipo de lançamento, em qualquer país (2-3 cinemas, 4 digital, 5 disco).
const firstDate = (info, types) => releaseDates.first(info && info.release_dates, types);
// Cartão com as primeiras datas: por baixo do título e no início da descrição (com o país de cada uma).
function withDates(m, info, language) {
  const dates = releaseDates.earliest(info && info.release_dates);
  if (!dates) return m;
  const lines = releaseDates.lines(dates, language);
  return { ...m, releaseInfo: releaseDates.short(dates, language) || m.releaseInfo, description: [lines.join('\n'), m.description].filter(Boolean).join('\n\n') };
}
const today = () => new Date().toISOString().slice(0, 10);
const dayOffset = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
// Já estreou (filme ou série), pela data que vem na própria lista do TMDB.
const premiered = (r) => {
  const date = r.release_date || r.first_air_date;
  return Boolean(date) && date <= today();
};
const DATED = {
  // Top 10: só filmes que já se podem ver em casa (saíram em digital, disco ou TV em algum país). Os que
  // estão só nas salas ficam no Nos Cinemas. Nos filmes com mais de um ano o TMDB muitas vezes não tem a
  // data digital: contam como lançados.
  top10: () => (m, info) => {
    const home = firstDate(info, [4, 5, 6]);
    if (home && home <= today()) return m;
    const date = m.released && m.released.slice(0, 10);
    return date && date <= dayOffset(-365) ? m : null;
  },
  // Acabados de Chegar: a primeira saída em digital ou disco foi nos últimos 30 dias.
  novidades: (language) => (m, info) => {
    const digital = firstDate(info, [4, 5]);
    return digital && digital >= dayOffset(-30) && digital <= today() ? withDates(m, info, language) : null;
  },
  // Nos Cinemas: a primeira estreia nas salas foi nas últimas 6 semanas e ainda não saiu em digital nem em
  // disco (se já saiu, está no Acabados de Chegar).
  cinemas: (language) => (m, info) => {
    const cinema = firstDate(info, [2, 3]);
    const digital = firstDate(info, [4, 5]);
    if (!cinema || cinema < dayOffset(-42) || cinema > today() || (digital && digital <= today())) return null;
    return withDates(m, info, language);
  },
  // Brevemente: ainda não estreou em lado nenhum. Na 2.ª parte (os restantes por estrear) tiram-se os que
  // vão estrear nos cinemas nos próximos 6 meses: já vieram na 1.ª parte (sem isto, repetiam-se).
  brevemente: (language) => (m, info, params) => {
    const released = firstDate(info, [2, 3, 4, 5]);
    if (released && released <= today()) return null;
    const cinema = firstDate(info, [2, 3]);
    if (params && !params.with_release_type && cinema && cinema <= dayOffset(180)) return null;
    return withDates(m, info, language);
  },
};

module.exports = { KINDS, NAMES, catalogs, catalogMetas, owns, ID_PREFIX, WITH_CATEGORIES, DISCOVER_ONLY, typesOf, searchCatalogs, SEARCH_ID, fullCatalogPage, cachedList, imdbId, hasPoster, toMeta, ON_WORKERS };
