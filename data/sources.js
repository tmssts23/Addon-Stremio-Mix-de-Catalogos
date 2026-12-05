// Fontes automáticas de cada época, além das listas escritas à mão em data/seasons.js.
// O `npm run update` junta-as todas, fica com os títulos de nota IMDb >= 5,5 e ordena-os por popularidade.
//
//   tmdb      palavras-chave do TMDB (precisa de TMDB_API_KEY). São as fontes mais certeiras: os títulos
//             que as têm vêm logo a seguir aos escritos à mão, antes dos das outras fontes.
//   wikidata  "Propriedade:Entidade" — P136 género, P921 tema principal, P495 país de origem,
//             P8345 franquia, P166/P1411 prémio ganho/nomeação. Vêm os mais conhecidos primeiro.
//   cinemeta  géneros do Cinemeta (filmes e séries mais populares de cada género)
//
// Palavras-chave do TMDB: 207317 christmas, 260365 christmas eve, 613 new year's eve, 160404 valentine's day,
// 376604 happy valentine's day, 3473 carnival, 195439 father's day, 9921 easter, 9923 easter bunny,
// 173983 mother's day, 379196 star wars, 14714 summer vacation, 187282 back to school, 10873 school,
// 3335 halloween, 232795 halloween night, 4543 thanksgiving, 374738 thanksgiving dinner,
// 235503 independence day, 230426 guy fawkes night, 268905 guy fawkes, 8971 oktoberfest,
// 288770 saint nicholas day, 236951 saint nicholas, 344879 befana, 364296 la befana, 209789 day of the dead.
//
// IDs do Wikidata: Q28026639 filme de Natal, Q19809 Natal, Q11269 véspera de Ano Novo, Q102427 Óscar de melhor
// filme, Q179808 Palma de Ouro, Q37587 Dia dos Namorados, Q860626 comédia romântica, Q1054574 romance,
// Q4618 Carnaval, Q842256 musical, Q7565 pai, Q7560 mãe, Q8436 família, Q1361932 filme de família,
// Q21196 Páscoa, Q302 Jesus Cristo, Q9077 Moisés, Q462 Star Wars, Q40080 praia, Q319221 aventura,
// Q3914 escola, Q9826 escola secundária, Q1146335 filme juvenil, Q116918819 filme de Halloween,
// Q251868 Halloween, Q200092 terror, Q46721 vampiro, Q853630 slasher, Q13959 Ação de Graças,
// Q40949 Guerra da Independência dos EUA, Q369747 guerra, Q844844 Noite de Guy Fawkes, Q145 Reino Unido,
// Q102400 Oktoberfest, Q183 Alemanha, Q760225 São Nicolau, Q814168 Befana, Q1262719 Ferragosto,
// Q38 Itália, Q4 morte, Q96 México, Q155 Brasil, Q202866 animação, Q2143665 filme infantil.
module.exports = {
  natal: { tmdb: [207317, 260365], wikidata: ['P136:Q28026639', 'P921:Q19809'], cinemeta: [] },
  'ano-novo': { tmdb: [613], wikidata: ['P921:Q11269'] },
  premios: { wikidata: ['P166:Q102427', 'P1411:Q102427', 'P166:Q179808'] },
  namorados: { tmdb: [160404, 376604], wikidata: ['P921:Q37587', 'P136:Q860626', 'P136:Q1054574'], cinemeta: ['Romance'] },
  carnaval: { tmdb: [3473], wikidata: ['P921:Q4618', 'P136:Q842256'] },
  'dia-pai': { tmdb: [195439], wikidata: ['P921:Q7565'], cinemeta: ['Family'] },
  pascoa: { tmdb: [9921, 9923], wikidata: ['P921:Q21196', 'P921:Q302', 'P921:Q9077'], cinemeta: ['Family'] },
  'dia-mae': { tmdb: [173983], wikidata: ['P921:Q7560'], cinemeta: ['Family'] },
  'star-wars': { tmdb: [379196], wikidata: ['P8345:Q462'], cinemeta: ['Sci-Fi'] },
  verao: { tmdb: [14714], wikidata: ['P921:Q40080', 'P136:Q319221'], cinemeta: ['Adventure'] },
  'regresso-aulas': { tmdb: [187282, 10873], wikidata: ['P921:Q3914', 'P921:Q9826', 'P136:Q1146335'] },
  halloween: { tmdb: [3335, 232795], wikidata: ['P136:Q116918819', 'P921:Q251868', 'P136:Q200092', 'P921:Q46721'], cinemeta: ['Horror'] },
  'sexta-13': { wikidata: ['P136:Q853630'], cinemeta: ['Horror'] },
  'festa-junina': { wikidata: ['P495:Q155'] },
  thanksgiving: { tmdb: [4543, 374738], wikidata: ['P921:Q13959', 'P921:Q8436'], cinemeta: ['Family'] },
  'quatro-julho': { tmdb: [235503], wikidata: ['P921:Q40949', 'P136:Q369747'], cinemeta: ['History', 'War'] },
  bonfire: { tmdb: [230426, 268905], wikidata: ['P921:Q844844', 'P495:Q145'] },
  oktoberfest: { tmdb: [8971], wikidata: ['P921:Q102400', 'P495:Q183'] },
  nikolaus: { tmdb: [288770, 236951], wikidata: ['P921:Q760225'] },
  befana: { tmdb: [344879, 364296], wikidata: ['P921:Q814168'] },
  ferragosto: { wikidata: ['P921:Q1262719', 'P495:Q38'] },
  'dia-muertos': { tmdb: [209789], wikidata: ['P921:Q4'], cinemeta: [] },
  'mes-patrio': { wikidata: ['P495:Q96'] },
  'dia-nino': { wikidata: ['P136:Q1361932', 'P136:Q202866', 'P136:Q2143665'], cinemeta: ['Animation', 'Family'] },
};
