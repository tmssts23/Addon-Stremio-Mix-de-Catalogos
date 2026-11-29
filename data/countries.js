// Países da página de configuração. Cada um escolhe as épocas (por ordem do ano) e pode mudar:
//   rules   as datas de uma época nesse país (ver lib/dates.js)
//   seasonNames  o nome de uma época nessa língua (ex.: "Dia das Mães" no Brasil)
//   tz      fuso horário (a época muda à meia-noite do país)
//   lang    língua por defeito (pt, en, es, fr, it, de)
//   region  variante da língua para os títulos traduzidos (só com chave do TMDB, ver tools/update.js)

module.exports = {
  mundo: {
    flag: '🌍',
    names: { pt: 'Mundo', en: 'World', es: 'Mundo', fr: 'Monde', it: 'Mondo', de: 'Welt' },
    tz: 'UTC',
    lang: 'en',
    seasons: ['ano-novo', 'premios', 'namorados', 'pascoa', 'star-wars', 'verao', 'halloween', 'natal', 'sexta-13'],
  },
  pt: {
    flag: '🇵🇹',
    names: { pt: 'Portugal', en: 'Portugal', es: 'Portugal', fr: 'Portugal', it: 'Portogallo', de: 'Portugal' },
    tz: 'Europe/Lisbon',
    lang: 'pt',
    region: 'pt-PT',
    seasons: ['ano-novo', 'premios', 'namorados', 'carnaval', 'dia-pai', 'pascoa', 'dia-mae', 'star-wars',
      'verao', 'regresso-aulas', 'halloween', 'natal', 'sexta-13'],
  },
  br: {
    flag: '🇧🇷',
    names: { pt: 'Brasil', en: 'Brazil', es: 'Brasil', fr: 'Brésil', it: 'Brasile', de: 'Brasilien' },
    tz: 'America/Sao_Paulo',
    lang: 'pt',
    region: 'pt-BR',
    seasons: ['ano-novo', 'verao', 'premios', 'regresso-aulas', 'carnaval', 'pascoa', 'dia-mae', 'star-wars', 'namorados',
      'festa-junina', 'dia-pai', 'halloween', 'natal', 'sexta-13'],
    rules: {
      'ano-novo': { fixed: ['12-26', '01-02'] },
      // Hemisfério sul: o verão e as férias grandes são em janeiro.
      verao: { fixed: ['01-03', '01-31'] },
      'regresso-aulas': { fixed: ['02-01', '02-20'] },
      namorados: { fixed: ['06-01', '06-12'] },
      'dia-mae': { nth: [5, 0, 2], before: 7 },
      'dia-pai': { nth: [8, 0, 2], before: 7 },
    },
    seasonNames: {
      pt: { 'dia-mae': 'Dia das Mães', 'dia-pai': 'Dia dos Pais', 'regresso-aulas': 'Volta às Aulas', verao: 'Férias de Verão', 'premios': 'Temporada de Prêmios' },
    },
  },
  es: {
    flag: '🇪🇸',
    names: { pt: 'Espanha', en: 'Spain', es: 'España', fr: 'Espagne', it: 'Spagna', de: 'Spanien' },
    tz: 'Europe/Madrid',
    lang: 'es',
    region: 'es-ES',
    seasons: ['ano-novo', 'premios', 'namorados', 'carnaval', 'dia-pai', 'pascoa', 'dia-mae', 'star-wars', 'verao',
      'regresso-aulas', 'halloween', 'natal', 'sexta-13'],
    seasonNames: { es: { 'ano-novo': 'Año Nuevo y Reyes' } },
  },
  fr: {
    flag: '🇫🇷',
    names: { pt: 'França', en: 'France', es: 'Francia', fr: 'France', it: 'Francia', de: 'Frankreich' },
    tz: 'Europe/Paris',
    lang: 'fr',
    region: 'fr-FR',
    seasons: ['ano-novo', 'premios', 'namorados', 'carnaval', 'pascoa', 'star-wars', 'dia-mae', 'dia-pai', 'verao',
      'regresso-aulas', 'halloween', 'natal', 'sexta-13'],
    rules: {
      'ano-novo': { fixed: ['12-26', '01-02'] },
      'dia-mae': { custom: 'fete-meres' },
      'dia-pai': { nth: [6, 0, 3], before: 7 },
    },
  },
  it: {
    flag: '🇮🇹',
    names: { pt: 'Itália', en: 'Italy', es: 'Italia', fr: 'Italie', it: 'Italia', de: 'Italien' },
    tz: 'Europe/Rome',
    lang: 'it',
    region: 'it-IT',
    seasons: ['ano-novo', 'befana', 'premios', 'namorados', 'carnaval', 'dia-pai', 'pascoa', 'dia-mae', 'star-wars', 'verao',
      'ferragosto', 'regresso-aulas', 'halloween', 'natal', 'sexta-13'],
    rules: {
      'ano-novo': { fixed: ['12-26', '01-01'] },
      'dia-mae': { nth: [5, 0, 2], before: 7 },
    },
  },
  de: {
    flag: '🇩🇪',
    names: { pt: 'Alemanha', en: 'Germany', es: 'Alemania', fr: 'Allemagne', it: 'Germania', de: 'Deutschland' },
    tz: 'Europe/Berlin',
    lang: 'de',
    region: 'de-DE',
    seasons: ['ano-novo', 'premios', 'namorados', 'carnaval', 'pascoa', 'star-wars', 'dia-mae', 'dia-pai', 'verao',
      'regresso-aulas', 'oktoberfest', 'halloween', 'natal', 'nikolaus', 'sexta-13'],
    rules: {
      // Karneval: da Weiberfastnacht à Quarta-feira de Cinzas.
      carnaval: { easter: [-52, -46] },
      'dia-mae': { nth: [5, 0, 2], before: 7 },
      // Vatertag: no dia da Ascensão (Páscoa + 39 dias).
      'dia-pai': { easterDay: 39, before: 7 },
      // Natal: começa com o Advento.
      natal: { custom: 'advent' },
    },
  },
  gb: {
    flag: '🇬🇧',
    names: { pt: 'Reino Unido', en: 'United Kingdom', es: 'Reino Unido', fr: 'Royaume-Uni', it: 'Regno Unito', de: 'Vereinigtes Königreich' },
    tz: 'Europe/London',
    lang: 'en',
    region: 'en-GB',
    seasons: ['ano-novo', 'premios', 'namorados', 'dia-mae', 'pascoa', 'star-wars', 'dia-pai', 'verao', 'regresso-aulas',
      'halloween', 'bonfire', 'natal', 'sexta-13'],
    rules: {
      'ano-novo': { fixed: ['12-26', '01-02'] },
      // Mothering Sunday: 3 semanas antes da Páscoa.
      'dia-mae': { easterDay: -21, before: 7 },
      'dia-pai': { nth: [6, 0, 3], before: 7 },
    },
    seasonNames: { en: { 'dia-mae': 'Mothering Sunday', verao: 'Summer Holidays' } },
  },
  us: {
    flag: '🇺🇸',
    names: { pt: 'Estados Unidos', en: 'United States', es: 'Estados Unidos', fr: 'États-Unis', it: 'Stati Uniti', de: 'Vereinigte Staaten' },
    tz: 'America/New_York',
    lang: 'en',
    region: 'en-US',
    seasons: ['ano-novo', 'premios', 'namorados', 'pascoa', 'star-wars', 'dia-mae', 'dia-pai', 'quatro-julho', 'verao',
      'regresso-aulas', 'halloween', 'thanksgiving', 'natal', 'sexta-13'],
    rules: {
      'ano-novo': { fixed: ['12-26', '01-02'] },
      'dia-mae': { nth: [5, 0, 2], before: 7 },
      'dia-pai': { nth: [6, 0, 3], before: 7 },
    },
  },
  mx: {
    flag: '🇲🇽',
    names: { pt: 'México', en: 'Mexico', es: 'México', fr: 'Mexique', it: 'Messico', de: 'Mexiko' },
    tz: 'America/Mexico_City',
    lang: 'es',
    region: 'es-MX',
    seasons: ['ano-novo', 'premios', 'namorados', 'carnaval', 'pascoa', 'dia-nino', 'star-wars', 'dia-mae', 'dia-pai', 'verao',
      'regresso-aulas', 'mes-patrio', 'halloween', 'dia-muertos', 'natal', 'sexta-13'],
    rules: {
      'dia-mae': { fixed: ['05-03', '05-10'] },
      'dia-pai': { nth: [6, 0, 3], before: 7 },
      // O Día de Muertos começa a 28 de outubro e fica à frente do Halloween.
      halloween: { fixed: ['10-01', '10-27'] },
    },
    seasonNames: { es: { 'ano-novo': 'Año Nuevo y Reyes', namorados: 'Día del Amor y la Amistad', 'dia-mae': 'Día de las Madres' } },
  },
};
