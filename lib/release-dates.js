// Datas de lançamento de um filme num país (TMDB): estreia nos cinemas, streaming e venda digital, e
// DVD/Blu-ray. Para cada tipo usa a data do país escolhido; se o TMDB não a tiver (é comum nas datas de
// streaming e DVD fora dos EUA), usa a dos EUA e assinala-o.
// Tipos do TMDB: 1 antestreia, 2 cinemas (limitada), 3 cinemas, 4 digital, 5 físico (DVD/Blu-ray), 6 TV.
const LABELS = {
  pt: { cinema: '🎬 Cinemas', digital: '📺 Streaming e venda digital', physical: '💿 DVD e Blu-ray', us: 'EUA' },
  en: { cinema: '🎬 In theaters', digital: '📺 Streaming & digital', physical: '💿 DVD & Blu-ray', us: 'US' },
  es: { cinema: '🎬 Cines', digital: '📺 Streaming y venta digital', physical: '💿 DVD y Blu-ray', us: 'EE. UU.' },
  fr: { cinema: '🎬 Au cinéma', digital: '📺 Streaming et achat numérique', physical: '💿 DVD et Blu-ray', us: 'États-Unis' },
  it: { cinema: '🎬 Al cinema', digital: '📺 Streaming e vendita digitale', physical: '💿 DVD e Blu-ray', us: 'USA' },
  de: { cinema: '🎬 Im Kino', digital: '📺 Streaming & digital', physical: '💿 DVD & Blu-ray', us: 'USA' },
};
const TYPES = { cinema: [3, 2], digital: [4], physical: [5] };

// Datas (AAAA-MM-DD) de cada tipo, a partir da resposta de /movie/{id}/release_dates. Para cada tipo:
// a do país escolhido; senão a dos EUA; senão a primeira de qualquer país (ex.: um filme turco só com
// datas na Turquia). Devolve { cinema, digital, physical, from: { digital: 'US'… } } ou null.
function pick(releaseDates, region) {
  const results = (releaseDates && releaseDates.results) || [];
  const datesOf = (entry, types) => {
    for (const type of types) {
      const found = ((entry && entry.release_dates) || []).filter((d) => d.type === type && d.release_date).map((d) => d.release_date.slice(0, 10)).sort()[0];
      if (found) return found;
    }
    return null;
  };
  const byCode = (code) => results.find((r) => r.iso_3166_1 === code);
  const out = { from: {} };
  for (const [kind, types] of Object.entries(TYPES)) {
    const local = region ? datesOf(byCode(region), types) : null;
    if (local) {
      out[kind] = local;
      continue;
    }
    // Outros países: primeiro os EUA, depois o que tiver a data mais cedo.
    const others = [byCode('US'), ...results.filter((r) => r.iso_3166_1 !== 'US')]
      .filter(Boolean)
      .map((r) => ({ code: r.iso_3166_1, date: datesOf(r, types) }))
      .filter((x) => x.date);
    const chosen = others.find((x) => x.code === 'US') || others.sort((a, b) => a.date.localeCompare(b.date))[0];
    if (chosen) {
      out[kind] = chosen.date;
      if (chosen.code !== region) out.from[kind] = chosen.code;
    }
  }
  return out.cinema || out.digital || out.physical ? out : null;
}

// Primeira data (AAAA-MM-DD) dos tipos indicados em qualquer país, ou null.
function first(releaseDates, types) {
  const all = ((releaseDates && releaseDates.results) || []).flatMap((r) => (r.release_dates || []).filter((d) => types.includes(d.type) && d.release_date).map((d) => d.release_date.slice(0, 10)));
  return all.sort()[0] || null;
}

// Primeira data de cada tipo (cinemas, digital, disco), seja em que país for, com o país de cada uma.
// Mesmo formato que pick().
function earliest(releaseDates) {
  const out = { from: {} };
  for (const [kind, types] of Object.entries(TYPES)) {
    let best = null;
    for (const r of (releaseDates && releaseDates.results) || []) {
      for (const d of r.release_dates || []) {
        if (!types.includes(d.type) || !d.release_date) continue;
        const date = d.release_date.slice(0, 10);
        if (!best || date < best.date || (date === best.date && r.iso_3166_1 === 'US')) best = { date, code: r.iso_3166_1 };
      }
    }
    if (best) {
      out[kind] = best.date;
      out.from[kind] = best.code;
    }
  }
  return out.cinema || out.digital || out.physical ? out : null;
}

// Nome do país na língua escolhida ("EUA", "Turquia"…).
function countryName(code, language) {
  const t = LABELS[language.slice(0, 2)] || LABELS.en;
  if (code === 'US') return t.us;
  try {
    return new Intl.DisplayNames([language], { type: 'region' }).of(code) || code;
  } catch {
    return code;
  }
}

const FORMATS = new Map();
function format(date, language, short = false) {
  const key = `${language}|${short}`;
  if (!FORMATS.has(key)) {
    FORMATS.set(key, new Intl.DateTimeFormat(language, short ? { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' } : { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }));
  }
  return FORMATS.get(key).format(new Date(`${date}T12:00:00Z`));
}

// Linhas para a descrição ("🎬 Cinemas: 17 de dezembro de 2026", "📺 …: 3 de março de 2027 (EUA)"…).
function lines(dates, language) {
  if (!dates) return [];
  const t = LABELS[language.slice(0, 2)] || LABELS.en;
  const out = [];
  for (const kind of Object.keys(TYPES)) {
    if (dates[kind]) out.push(`${t[kind]}: ${format(dates[kind], language)}${dates.from && dates.from[kind] ? ` (${countryName(dates.from[kind], language)})` : ''}`);
  }
  return out;
}

// Texto curto para debaixo do título: a data de estreia nos cinemas (ou a primeira que houver).
function short(dates, language) {
  if (!dates) return undefined;
  const date = dates.cinema || dates.digital || dates.physical;
  return date ? format(date, language, true) : undefined;
}

// Estreia de uma série: a data curta e a linha para a descrição ("📺 Estreia: 13 de janeiro de 2027").
const PREMIERE = { pt: 'Estreia', en: 'Premieres', es: 'Estreno', fr: 'Première', it: 'Debutto', de: 'Start' };
const shortDay = (date, language) => format(date, language, true);
const premiere = (date, language) => `📺 ${PREMIERE[language.slice(0, 2)] || PREMIERE.en}: ${format(date, language)}`;

module.exports = { pick, earliest, first, lines, short, shortDay, premiere };
