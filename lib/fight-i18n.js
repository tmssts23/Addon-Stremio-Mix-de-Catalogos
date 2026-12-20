// Desporto de Luta nas 6 línguas do Mix (pt, en, es, fr, it, de).
//
// O módulo do Wrestling (modules/wrestling) só fala português: é uma cópia do addon de Wrestling, que
// continua só em português. O Mix traduz à saída o que a app mostra (nomes dos catálogos, filtros,
// géneros, rótulos das fichas, datas por extenso e textos dos streams) e, ao pedir ao módulo, volta a
// pôr os filtros em português. Em português não muda nada.
const LANGS = ['pt', 'en', 'es', 'fr', 'it', 'de'];
const langOf = (language) => {
  const l = String(language || 'pt').slice(0, 2);
  return LANGS.includes(l) ? l : 'en';
};

// ---- Nomes dos catálogos ----
const PROMOS = { wwe: 'WWE', aew: 'AEW', tna: 'TNA', ufc: 'UFC' };
const SHOWS = { wwe: 'Raw, SmackDown, NXT…', aew: 'Dynamite, Collision…', tna: 'iMPACT!, Xplosion…' };
const PPV = { wwe: 'PPV/PLE', aew: 'PPV', tna: 'PPV' };
const BOXING = { pt: 'Boxe', en: 'Boxing', es: 'Boxeo', fr: 'Boxe', it: 'Pugilato', de: 'Boxen' };

// [nome curto (separador próprio), nome longo (Filmes e Séries, e página de configuração), descrição]
// por língua. `{P}`: a promoção; `{S}`: os programas semanais dela; `{E}`: o nome dos eventos; `{B}`: "Boxe" na língua.
const KINDS = {
  events: {
    pt: ['{P}', '{P} — Eventos e Programas', '{P} — todos os eventos (temporadas e episódios)'],
    en: ['{P}', '{P} — Events & Shows', '{P} — every event (seasons and episodes)'],
    es: ['{P}', '{P} — Eventos y Programas', '{P} — todos los eventos (temporadas y episodios)'],
    fr: ['{P}', '{P} — Événements et Émissions', '{P} — tous les événements (saisons et épisodes)'],
    it: ['{P}', '{P} — Eventi e Programmi', '{P} — tutti gli eventi (stagioni ed episodi)'],
    de: ['{P}', '{P} — Events & Shows', '{P} — alle Events (Staffeln und Episoden)'],
  },
  last7: {
    pt: ['{P} · Últimos 7 dias', '{P} — Últimos 7 Dias', '{P} — episódio mais recente da última semana'],
    en: ['{P} · Last 7 days', '{P} — Last 7 Days', '{P} — latest episode from the past week'],
    es: ['{P} · Últimos 7 días', '{P} — Últimos 7 Días', '{P} — episodio más reciente de la última semana'],
    fr: ['{P} · 7 derniers jours', '{P} — 7 Derniers Jours', '{P} — épisode le plus récent de la dernière semaine'],
    it: ['{P} · Ultimi 7 giorni', '{P} — Ultimi 7 Giorni', "{P} — episodio più recente dell'ultima settimana"],
    de: ['{P} · Letzte 7 Tage', '{P} — Letzte 7 Tage', '{P} — neueste Episode der letzten Woche'],
  },
  years: {
    pt: ['{P} · Por ano', '{P} — Eventos por Ano', '{P} — {S} e eventos ({E}), uma pasta por ano (só no Explorar)'],
    en: ['{P} · By year', '{P} — Events by Year', '{P} — {S} and events ({E}), one folder per year (Discover only)'],
    es: ['{P} · Por año', '{P} — Eventos por Año', '{P} — {S} y eventos ({E}), una carpeta por año (solo en Descubrir)'],
    fr: ['{P} · Par année', '{P} — Événements par Année', '{P} — {S} et événements ({E}), un dossier par année (seulement dans Découvrir)'],
    it: ['{P} · Per anno', '{P} — Eventi per Anno', '{P} — {S} ed eventi ({E}), una cartella per anno (solo in Esplora)'],
    de: ['{P} · Nach Jahr', '{P} — Events nach Jahr', '{P} — {S} und Events ({E}), ein Ordner pro Jahr (nur in Entdecken)'],
  },
  top: {
    pt: ['{P} · Top 10', '{P} — Top 10 Eventos', '{P} — os 10 eventos em destaque (só no Explorar)'],
    en: ['{P} · Top 10', '{P} — Top 10 Events', '{P} — the 10 featured events (Discover only)'],
    es: ['{P} · Top 10', '{P} — Top 10 Eventos', '{P} — los 10 eventos destacados (solo en Descubrir)'],
    fr: ['{P} · Top 10', '{P} — Top 10 des Événements', '{P} — les 10 événements à la une (seulement dans Découvrir)'],
    it: ['{P} · Top 10', '{P} — Top 10 Eventi', '{P} — i 10 eventi in evidenza (solo in Esplora)'],
    de: ['{P} · Top 10', '{P} — Top 10 Events', '{P} — die 10 Top-Events (nur in Entdecken)'],
  },
};

const UFC_TEXT = {
  ufc: {
    pt: ['UFC', 'UFC — Eventos Numerados (mais recentes primeiro)', 'UFC 330, UFC 329…: eventos numerados (PPV), do mais recente para o mais antigo'],
    en: ['UFC', 'UFC — Numbered Events (newest first)', 'UFC 330, UFC 329…: numbered events (PPV), newest to oldest'],
    es: ['UFC', 'UFC — Eventos Numerados (más recientes primero)', 'UFC 330, UFC 329…: eventos numerados (PPV), del más reciente al más antiguo'],
    fr: ['UFC', 'UFC — Événements Numérotés (plus récents d’abord)', 'UFC 330, UFC 329… : événements numérotés (PPV), du plus récent au plus ancien'],
    it: ['UFC', 'UFC — Eventi Numerati (più recenti prima)', 'UFC 330, UFC 329…: eventi numerati (PPV), dal più recente al più vecchio'],
    de: ['UFC', 'UFC — Nummerierte Events (neueste zuerst)', 'UFC 330, UFC 329…: nummerierte Events (PPV), von neu nach alt'],
  },
  ufc7: {
    pt: ['UFC · Últimos 7 eventos', 'UFC — Últimos 7 Eventos', 'UFC — os 7 eventos mais recentes já realizados (numerados e Fight Night)'],
    en: ['UFC · Last 7 events', 'UFC — Last 7 Events', 'UFC — the 7 most recent events already held (numbered and Fight Night)'],
    es: ['UFC · Últimos 7 eventos', 'UFC — Últimos 7 Eventos', 'UFC — los 7 eventos más recientes ya celebrados (numerados y Fight Night)'],
    fr: ['UFC · 7 derniers événements', 'UFC — 7 Derniers Événements', 'UFC — les 7 événements les plus récents déjà disputés (numérotés et Fight Night)'],
    it: ['UFC · Ultimi 7 eventi', 'UFC — Ultimi 7 Eventi', 'UFC — i 7 eventi più recenti già disputati (numerati e Fight Night)'],
    de: ['UFC · Letzte 7 Events', 'UFC — Letzte 7 Events', 'UFC — die 7 letzten bereits ausgetragenen Events (nummeriert und Fight Night)'],
  },
  ufcano: {
    pt: ['UFC · Por ano', 'UFC — Eventos por Ano', 'UFC — todos os eventos (numerados e Fight Night) numa pasta por ano (só no Explorar)'],
    en: ['UFC · By year', 'UFC — Events by Year', 'UFC — every event (numbered and Fight Night) in one folder per year (Discover only)'],
    es: ['UFC · Por año', 'UFC — Eventos por Año', 'UFC — todos los eventos (numerados y Fight Night) en una carpeta por año (solo en Descubrir)'],
    fr: ['UFC · Par année', 'UFC — Événements par Année', 'UFC — tous les événements (numérotés et Fight Night), un dossier par année (seulement dans Découvrir)'],
    it: ['UFC · Per anno', 'UFC — Eventi per Anno', 'UFC — tutti gli eventi (numerati e Fight Night), una cartella per anno (solo in Esplora)'],
    de: ['UFC · Nach Jahr', 'UFC — Events nach Jahr', 'UFC — alle Events (nummeriert und Fight Night), ein Ordner pro Jahr (nur in Entdecken)'],
  },
  ufcfn: {
    pt: ['UFC · Fight Night', 'UFC — Fight Night e Outros Eventos', 'UFC Fight Night, UFC on ESPN/ABC e afins (poucos têm streams disponíveis)'],
    en: ['UFC · Fight Night', 'UFC — Fight Night & Other Events', 'UFC Fight Night, UFC on ESPN/ABC and more (few have streams available)'],
    es: ['UFC · Fight Night', 'UFC — Fight Night y Otros Eventos', 'UFC Fight Night, UFC on ESPN/ABC y similares (pocos tienen streams disponibles)'],
    fr: ['UFC · Fight Night', 'UFC — Fight Night et Autres Événements', 'UFC Fight Night, UFC on ESPN/ABC et autres (peu ont des streams disponibles)'],
    it: ['UFC · Fight Night', 'UFC — Fight Night e Altri Eventi', 'UFC Fight Night, UFC on ESPN/ABC e simili (pochi hanno stream disponibili)'],
    de: ['UFC · Fight Night', 'UFC — Fight Night & Weitere Events', 'UFC Fight Night, UFC on ESPN/ABC und Ähnliches (wenige haben Streams)'],
  },
  ufctop: {
    pt: ['UFC · Top 10', 'UFC — Top 10 Eventos', 'UFC — os 10 eventos numerados em destaque (só no Explorar)'],
    en: ['UFC · Top 10', 'UFC — Top 10 Events', 'UFC — the 10 featured numbered events (Discover only)'],
    es: ['UFC · Top 10', 'UFC — Top 10 Eventos', 'UFC — los 10 eventos numerados destacados (solo en Descubrir)'],
    fr: ['UFC · Top 10', 'UFC — Top 10 des Événements', 'UFC — les 10 événements numérotés à la une (seulement dans Découvrir)'],
    it: ['UFC · Top 10', 'UFC — Top 10 Eventi', 'UFC — i 10 eventi numerati in evidenza (solo in Esplora)'],
    de: ['UFC · Top 10', 'UFC — Top 10 Events', 'UFC — die 10 nummerierten Top-Events (nur in Entdecken)'],
  },
  ufcshows: {
    pt: ['UFC · Programas', 'UFC — Programas e Documentários', 'UFC — séries e programas (Fight Night, TUF, documentários)'],
    en: ['UFC · Shows', 'UFC — Shows & Documentaries', 'UFC — series and shows (Fight Night, TUF, documentaries)'],
    es: ['UFC · Programas', 'UFC — Programas y Documentales', 'UFC — series y programas (Fight Night, TUF, documentales)'],
    fr: ['UFC · Émissions', 'UFC — Émissions et Documentaires', 'UFC — séries et émissions (Fight Night, TUF, documentaires)'],
    it: ['UFC · Programmi', 'UFC — Programmi e Documentari', 'UFC — serie e programmi (Fight Night, TUF, documentari)'],
    de: ['UFC · Shows', 'UFC — Shows & Dokumentationen', 'UFC — Serien und Shows (Fight Night, TUF, Dokumentationen)'],
  },
  boxesoon: {
    pt: ['{B} · Brevemente', '{B} — Brevemente', '{B} — combates agendados para os próximos 12 meses, do mais próximo para o mais distante'],
    en: ['{B} · Coming soon', '{B} — Coming Soon', '{B} — fights scheduled for the next 12 months, soonest first'],
    es: ['{B} · Próximamente', '{B} — Próximamente', '{B} — combates programados para los próximos 12 meses, del más cercano al más lejano'],
    fr: ['{B} · Prochainement', '{B} — Prochainement', '{B} — combats programmés dans les 12 prochains mois, du plus proche au plus lointain'],
    it: ['{B} · Prossimamente', '{B} — Prossimamente', '{B} — incontri in programma nei prossimi 12 mesi, dal più vicino al più lontano'],
    de: ['{B} · Demnächst', '{B} — Demnächst', '{B} — geplante Kämpfe der nächsten 12 Monate, die nächsten zuerst'],
  },
  boxeano: {
    pt: ['{B} · Por ano', '{B} — Combates por Ano', '{B} — combates (Canelo, Fury, Usyk…) numa pasta por ano (só no Explorar)'],
    en: ['{B} · By year', '{B} — Fights by Year', '{B} — fights (Canelo, Fury, Usyk…) in one folder per year (Discover only)'],
    es: ['{B} · Por año', '{B} — Combates por Año', '{B} — combates (Canelo, Fury, Usyk…) en una carpeta por año (solo en Descubrir)'],
    fr: ['{B} · Par année', '{B} — Combats par Année', '{B} — combats (Canelo, Fury, Usyk…), un dossier par année (seulement dans Découvrir)'],
    it: ['{B} · Per anno', '{B} — Incontri per Anno', '{B} — incontri (Canelo, Fury, Usyk…), una cartella per anno (solo in Esplora)'],
    de: ['{B} · Nach Jahr', '{B} — Kämpfe nach Jahr', '{B} — Kämpfe (Canelo, Fury, Usyk…), ein Ordner pro Jahr (nur in Entdecken)'],
  },
  boxetop: {
    pt: ['{B} · Top 10 de sempre', '{B} — Top 10 Combates de Sempre', '{B} — os 10 combates mais lendários da história (Ali vs. Frazier, Hagler vs. Hearns…) (só no Explorar)'],
    en: ['{B} · All-time Top 10', '{B} — All-Time Top 10 Fights', '{B} — the 10 most legendary fights in history (Ali vs. Frazier, Hagler vs. Hearns…) (Discover only)'],
    es: ['{B} · Top 10 histórico', '{B} — Top 10 Combates de la Historia', '{B} — los 10 combates más legendarios de la historia (Ali vs. Frazier, Hagler vs. Hearns…) (solo en Descubrir)'],
    fr: ['{B} · Top 10 de tous les temps', '{B} — Top 10 des Combats de Tous les Temps', '{B} — les 10 combats les plus légendaires de l’histoire (Ali vs. Frazier, Hagler vs. Hearns…) (seulement dans Découvrir)'],
    it: ['{B} · Top 10 di sempre', '{B} — Top 10 Incontri di Sempre', '{B} — i 10 incontri più leggendari della storia (Ali vs. Frazier, Hagler vs. Hearns…) (solo in Esplora)'],
    de: ['{B} · Top 10 aller Zeiten', '{B} — Top 10 Kämpfe aller Zeiten', '{B} — die 10 legendärsten Kämpfe der Geschichte (Ali vs. Frazier, Hagler vs. Hearns…) (nur in Entdecken)'],
  },
};

// Textos de um catálogo (pelo token): [curto, longo, descrição], ou null se não for conhecido.
function catalogText(token, language) {
  const l = langOf(language);
  let set = UFC_TEXT[token];
  let promo = '';
  if (!set) {
    const m = String(token || '').match(/^(wwe|aew|tna)(7|ano|top)?$/);
    if (!m) return null;
    promo = m[1];
    set = KINDS[{ 7: 'last7', ano: 'years', top: 'top' }[m[2]] || 'events'];
  }
  const fill = (s) => s.replace(/\{P\}/g, PROMOS[promo] || '').replace(/\{S\}/g, SHOWS[promo] || '').replace(/\{E\}/g, PPV[promo] || 'PPV').replace(/\{B\}/g, BOXING[l]);
  return (set[l] || set.en).map(fill);
}

// ---- Filtros e géneros ----
const WORDS = {
  Todos: { en: 'All', es: 'Todos', fr: 'Tous', it: 'Tutti', de: 'Alle' },
  'Eventos PPV / PLE': { en: 'PPV / PLE Events', es: 'Eventos PPV / PLE', fr: 'Événements PPV / PLE', it: 'Eventi PPV / PLE', de: 'PPV- / PLE-Events' },
  'Programas semanais': { en: 'Weekly Shows', es: 'Programas semanales', fr: 'Émissions hebdomadaires', it: 'Programmi settimanali', de: 'Wöchentliche Shows' },
  'Coleções por evento': { en: 'Collections by Event', es: 'Colecciones por evento', fr: 'Collections par événement', it: 'Collezioni per evento', de: 'Sammlungen nach Event' },
  'Eventos individuais': { en: 'Individual Events', es: 'Eventos individuales', fr: 'Événements individuels', it: 'Eventi singoli', de: 'Einzelne Events' },
  'Em exibição': { en: 'Currently Airing', es: 'En emisión', fr: 'En cours', it: 'In onda', de: 'Laufend' },
  Arquivo: { en: 'Archive', es: 'Archivo', fr: 'Archives', it: 'Archivio', de: 'Archiv' },
  'Numerados (PPV)': { en: 'Numbered (PPV)', es: 'Numerados (PPV)', fr: 'Numérotés (PPV)', it: 'Numerati (PPV)', de: 'Nummeriert (PPV)' },
  Agendados: { en: 'Scheduled', es: 'Programados', fr: 'Programmés', it: 'In programma', de: 'Geplant' },
  'Documentários': { en: 'Documentaries', es: 'Documentales', fr: 'Documentaires', it: 'Documentari', de: 'Dokumentationen' },
  Boxe: { en: 'Boxing', es: 'Boxeo', fr: 'Boxe', it: 'Pugilato', de: 'Boxen' },
  // Géneros do TMDB (vêm em português nos dados guardados).
  'Ação': { en: 'Action', es: 'Acción', fr: 'Action', it: 'Azione', de: 'Action' },
  Aventura: { en: 'Adventure', es: 'Aventura', fr: 'Aventure', it: 'Avventura', de: 'Abenteuer' },
  'Animação': { en: 'Animation', es: 'Animación', fr: 'Animation', it: 'Animazione', de: 'Animation' },
  'Comédia': { en: 'Comedy', es: 'Comedia', fr: 'Comédie', it: 'Commedia', de: 'Komödie' },
  Crime: { en: 'Crime', es: 'Crimen', fr: 'Crime', it: 'Crimine', de: 'Krimi' },
  'Documentário': { en: 'Documentary', es: 'Documental', fr: 'Documentaire', it: 'Documentario', de: 'Dokumentarfilm' },
  Drama: { en: 'Drama', es: 'Drama', fr: 'Drame', it: 'Dramma', de: 'Drama' },
  'Família': { en: 'Family', es: 'Familia', fr: 'Familial', it: 'Famiglia', de: 'Familie' },
  'História': { en: 'History', es: 'Historia', fr: 'Histoire', it: 'Storia', de: 'Historie' },
  'Música': { en: 'Music', es: 'Música', fr: 'Musique', it: 'Musica', de: 'Musik' },
  'Cinema TV': { en: 'TV Movie', es: 'Película de TV', fr: 'Téléfilm', it: 'Film TV', de: 'TV-Film' },
  'Reality': { en: 'Reality', es: 'Reality', fr: 'Téléréalité', it: 'Reality', de: 'Reality-TV' },
  Desporto: { en: 'Sport', es: 'Deporte', fr: 'Sport', it: 'Sport', de: 'Sport' },
};

function word(text, language) {
  const l = langOf(language);
  if (l === 'pt' || typeof text !== 'string') return text;
  const t = WORDS[text];
  return (t && t[l]) || text;
}

// O filtro escolhido na app, de volta em português (o que o módulo conhece).
function wordToPt(text, language) {
  const l = langOf(language);
  if (l === 'pt' || typeof text !== 'string') return text;
  const found = Object.entries(WORDS).find(([, t]) => t[l] === text);
  return found ? found[0] : text;
}

// ---- Textos das fichas ----
const MONTHS_PT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const LOCALES = { pt: 'pt-PT', en: 'en-GB', es: 'es-ES', fr: 'fr-FR', it: 'it-IT', de: 'de-DE' };

const LABELS = {
  'Data:': { en: 'Date:', es: 'Fecha:', fr: 'Date :', it: 'Data:', de: 'Datum:' },
  '(agendado)': { en: '(scheduled)', es: '(programado)', fr: '(programmé)', it: '(in programma)', de: '(geplant)' },
  'Promoção:': { en: 'Promotion:', es: 'Promoción:', fr: 'Promotion :', it: 'Promozione:', de: 'Promotion:' },
  'Desporto: Boxe': { en: 'Sport: Boxing', es: 'Deporte: Boxeo', fr: 'Sport : Boxe', it: 'Sport: Pugilato', de: 'Sport: Boxen' },
  'Duração:': { en: 'Runtime:', es: 'Duración:', fr: 'Durée :', it: 'Durata:', de: 'Dauer:' },
  'Canal:': { en: 'Network:', es: 'Canal:', fr: 'Chaîne :', it: 'Canale:', de: 'Sender:' },
  'Estreia:': { en: 'Premiere:', es: 'Estreno:', fr: 'Première :', it: 'Debutto:', de: 'Premiere:' },
  'Estado:': { en: 'Status:', es: 'Estado:', fr: 'Statut :', it: 'Stato:', de: 'Status:' },
  'Temporadas:': { en: 'Seasons:', es: 'Temporadas:', fr: 'Saisons :', it: 'Stagioni:', de: 'Staffeln:' },
  'Episódios:': { en: 'Episodes:', es: 'Episodios:', fr: 'Épisodes :', it: 'Episodi:', de: 'Episoden:' },
  'Último:': { en: 'Latest:', es: 'Último:', fr: 'Dernier :', it: 'Ultimo:', de: 'Neueste:' },
  'Última:': { en: 'Latest:', es: 'Última:', fr: 'Dernière :', it: 'Ultima:', de: 'Neueste:' },
  'Edições:': { en: 'Editions:', es: 'Ediciones:', fr: 'Éditions :', it: 'Edizioni:', de: 'Ausgaben:' },
  'Período:': { en: 'Period:', es: 'Período:', fr: 'Période :', it: 'Periodo:', de: 'Zeitraum:' },
  // Streams
  '📺 Onde ver em PT': { en: '📺 Where to watch (PT)', es: '📺 Dónde ver (PT)', fr: '📺 Où regarder (PT)', it: '📺 Dove guardare (PT)', de: '📺 Wo ansehen (PT)' },
  'Disponível em:': { en: 'Available on:', es: 'Disponible en:', fr: 'Disponible sur :', it: 'Disponibile su:', de: 'Verfügbar bei:' },
  '(lista TMDB / JustWatch)': { en: '(TMDB / JustWatch list)', es: '(lista de TMDB / JustWatch)', fr: '(liste TMDB / JustWatch)', it: '(elenco TMDB / JustWatch)', de: '(TMDB- / JustWatch-Liste)' },
  'Procurar "': { en: 'Search "', es: 'Buscar "', fr: 'Rechercher "', it: 'Cerca "', de: 'Suchen: "' },
  ' ✔ oficial': { en: ' ✔ official', es: ' ✔ oficial', fr: ' ✔ officiel', it: ' ✔ ufficiale', de: ' ✔ offiziell' },
  'Canais oficiais, combates e resumos publicados': {
    en: 'Official channels, fights and highlights',
    es: 'Canales oficiales, combates y resúmenes',
    fr: 'Chaînes officielles, combats et résumés',
    it: 'Canali ufficiali, incontri e riassunti',
    de: 'Offizielle Kanäle, Kämpfe und Zusammenfassungen',
  },
  'Raw e Premium Live Events da WWE (precisa de conta Netflix)': {
    en: 'WWE Raw and Premium Live Events (needs a Netflix account)',
    es: 'Raw y Premium Live Events de la WWE (necesita cuenta de Netflix)',
    fr: 'Raw et Premium Live Events de la WWE (compte Netflix requis)',
    it: 'Raw e Premium Live Event della WWE (serve un account Netflix)',
    de: 'WWE Raw und Premium Live Events (Netflix-Konto nötig)',
  },
  'PPVs e eventos em direto e a pedido': {
    en: 'PPVs and events, live and on demand',
    es: 'PPV y eventos en directo y a la carta',
    fr: 'PPV et événements en direct et à la demande',
    it: 'PPV ed eventi in diretta e on demand',
    de: 'PPVs und Events live und auf Abruf',
  },
  'Serviço oficial da AEW': { en: 'Official AEW service', es: 'Servicio oficial de la AEW', fr: 'Service officiel de la AEW', it: 'Servizio ufficiale della AEW', de: 'Offizieller AEW-Dienst' },
  'Serviço oficial da TNA, com o arquivo de eventos': {
    en: 'Official TNA service, with the event archive',
    es: 'Servicio oficial de la TNA, con el archivo de eventos',
    fr: 'Service officiel de la TNA, avec les archives des événements',
    it: "Servizio ufficiale della TNA, con l'archivio degli eventi",
    de: 'Offizieller TNA-Dienst mit dem Event-Archiv',
  },
  'Arquivo oficial de eventos UFC': { en: 'Official UFC event archive', es: 'Archivo oficial de eventos UFC', fr: 'Archives officielles des événements UFC', it: 'Archivio ufficiale degli eventi UFC', de: 'Offizielles UFC-Event-Archiv' },
  'Combates de boxe em direto e a pedido (Matchroom, Queensberry, Riyadh Season…)': {
    en: 'Boxing fights live and on demand (Matchroom, Queensberry, Riyadh Season…)',
    es: 'Combates de boxeo en directo y a la carta (Matchroom, Queensberry, Riyadh Season…)',
    fr: 'Combats de boxe en direct et à la demande (Matchroom, Queensberry, Riyadh Season…)',
    it: 'Incontri di pugilato in diretta e on demand (Matchroom, Queensberry, Riyadh Season…)',
    de: 'Boxkämpfe live und auf Abruf (Matchroom, Queensberry, Riyadh Season…)',
  },
};

const STATUS = {
  'em exibição': { en: 'returning', es: 'en emisión', fr: 'en cours', it: 'in onda', de: 'laufend' },
  'em produção': { en: 'in production', es: 'en producción', fr: 'en production', it: 'in produzione', de: 'in Produktion' },
  planeado: { en: 'planned', es: 'planeado', fr: 'prévu', it: 'pianificato', de: 'geplant' },
  'em pós-produção': { en: 'in post-production', es: 'en posproducción', fr: 'en post-production', it: 'in post-produzione', de: 'in Postproduktion' },
  terminado: { en: 'ended', es: 'finalizado', fr: 'terminé', it: 'terminato', de: 'beendet' },
  cancelado: { en: 'canceled', es: 'cancelado', fr: 'annulé', it: 'cancellato', de: 'abgesetzt' },
  piloto: { en: 'pilot', es: 'piloto', fr: 'pilote', it: 'pilota', de: 'Pilot' },
  'lançado': { en: 'released', es: 'estrenado', fr: 'sorti', it: 'uscito', de: 'erschienen' },
};

// Frases com partes variáveis.
const PATTERNS = {
  episodesIn: { en: 'Episodes in $1:', es: 'Episodios en $1:', fr: 'Épisodes en $1 :', it: 'Episodi nel $1:', de: 'Episoden $1:' },
  allEpisodes: { en: ' — all episodes from $1.', es: ' — todos los episodios de $1.', fr: ' — tous les épisodes de $1.', it: ' — tutti gli episodi del $1.', de: ' — alle Episoden aus $1.' },
  bySeason: { en: ' — episodes by season.', es: ' — episodios por temporada.', fr: ' — épisodes par saison.', it: ' — episodi per stagione.', de: ' — Episoden nach Staffel.' },
  editions: {
    en: 'Every edition of $1, one season per year.',
    es: 'Todas las ediciones de $1, una temporada por año.',
    fr: 'Toutes les éditions de $1, une saison par année.',
    it: 'Tutte le edizioni di $1, una stagione per anno.',
    de: 'Alle Ausgaben von $1, eine Staffel pro Jahr.',
  },
  aired: { en: ' · aired ', es: ' · emitido el ', fr: ' · diffusé le ', it: ' · trasmesso il ', de: ' · ausgestrahlt am ' },
  latest: { en: 'Latest episode:', es: 'Episodio más reciente:', fr: 'Épisode le plus récent :', it: 'Episodio più recente:', de: 'Neueste Episode:' },
  episode: { en: 'Episode $1', es: 'Episodio $1', fr: 'Épisode $1', it: 'Episodio $1', de: 'Episode $1' },
  season: { en: 'S', es: 'T', fr: 'S', it: 'S', de: 'S' },
};

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LABEL_RE = new RegExp(Object.keys(LABELS).map(escape).sort((a, b) => b.length - a.length).join('|'), 'g');
const LONG_DATE_RE = new RegExp(`(\\d{1,2}) de (${MONTHS_PT.join('|')}) de (\\d{4})`, 'g');

const DATE_FORMATS = new Map();
function longDate(day, month, year, l) {
  if (!DATE_FORMATS.has(l)) DATE_FORMATS.set(l, new Intl.DateTimeFormat(LOCALES[l], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }));
  return DATE_FORMATS.get(l).format(new Date(Date.UTC(Number(year), month, Number(day), 12)));
}

// Traduz um texto do módulo (descrição, título de stream…). Em português fica igual.
function text(value, language) {
  const l = langOf(language);
  if (l === 'pt' || typeof value !== 'string' || !value) return value;
  return value
    .replace(LABEL_RE, (m) => (LABELS[m] && LABELS[m][l]) || m)
    .replace(new RegExp(`(${(LABELS['Estado:'][l] || 'Estado:').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} )(${Object.keys(STATUS).map(escape).join('|')})`, 'g'), (m, label, s) => label + ((STATUS[s] && STATUS[s][l]) || s))
    .replace(/Episódios em (\d{4}):/g, PATTERNS.episodesIn[l])
    .replace(/ — todos os episódios de (\d{4})\./g, PATTERNS.allEpisodes[l])
    .replace(/ — episódios por temporada\./g, PATTERNS.bySeason[l])
    .replace(/Todas as edições de (.+?), uma temporada por ano\./g, PATTERNS.editions[l])
    .replace(/ · emitido em /g, PATTERNS.aired[l])
    .replace(/\bT(\d+) E(\d+)\b/g, `${PATTERNS.season[l]}$1 E$2`)
    .replace(/Episódio mais recente:/g, PATTERNS.latest[l])
    .replace(/\bEpisódio (\d+)\b/g, PATTERNS.episode[l])
    .replace(LONG_DATE_RE, (m, d, month, y) => longDate(d, MONTHS_PT.indexOf(month), y, l));
}

// ---- Respostas inteiras ----
function meta(m, language) {
  if (!m || langOf(language) === 'pt') return m;
  const out = { ...m };
  if (out.name) out.name = text(out.name, language);
  if (Array.isArray(out.genres)) out.genres = out.genres.map((g) => word(g, language));
  if (out.description) out.description = text(out.description, language);
  if (Array.isArray(out.videos)) {
    out.videos = out.videos.map((v) => ({
      ...v,
      ...(v.title ? { title: text(v.title, language) } : {}),
      ...(v.overview ? { overview: text(v.overview, language) } : {}),
      ...(v.description ? { description: text(v.description, language) } : {}),
    }));
  }
  return out;
}

const metas = (list, language) => (Array.isArray(list) ? list.map((m) => meta(m, language)) : list);

function stream(s, language) {
  if (!s || langOf(language) === 'pt') return s;
  return { ...s, ...(s.name ? { name: text(s.name, language) } : {}), ...(s.title ? { title: text(s.title, language) } : {}) };
}

// Catálogo do manifest: nome (pelo token), filtro e géneros na língua escolhida.
// O módulo usa o nome curto (separador próprio) ou o longo (Filmes e Séries): fica o mesmo, traduzido.
function catalog(c, token, language) {
  const l = langOf(language);
  if (l === 'pt') return c;
  const pt = catalogText(token, 'pt');
  const names = catalogText(token, l);
  const at = pt ? pt.indexOf(c.name) : -1;
  const tr = (o) => word(o, l);
  return {
    ...c,
    ...(names && at >= 0 ? { name: names[at] } : {}),
    ...(Array.isArray(c.genres) ? { genres: c.genres.map(tr) } : {}),
    extra: (c.extra || []).map((e) => (Array.isArray(e.options) ? { ...e, options: e.options.map(tr) } : e)),
  };
}

module.exports = { LANGS, catalogText, word, wordToPt, text, meta, metas, stream, catalog };
