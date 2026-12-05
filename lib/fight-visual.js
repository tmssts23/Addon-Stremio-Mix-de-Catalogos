// Aspeto das filas e fichas do Desporto de Luta no Mix de Catálogos:
//   - posters mais leves nas filas (342 px chega para o tamanho dos cartões);
//   - nos "Últimos 7 dias", o dia do episódio no nome ("Raw · 30 nov"), na língua escolhida;
//   - "🔴 Hoje" nos eventos e episódios desse dia;
//   - logótipo oficial no topo da ficha (do evento/programa ou, senão, da promoção).
const IMG = 'https://image.tmdb.org/t/p';
const TODAY = { pt: 'Hoje', en: 'Today', es: 'Hoy', fr: "Aujourd'hui", it: 'Oggi', de: 'Heute' };
const LIVE = '🔴';

// Posters do TMDB das filas: w342 em vez de w500/w780/original.
function lightPoster(url) {
  return typeof url === 'string' ? url.replace(/(image\.tmdb\.org\/t\/p\/)(?:w500|w780|original)\//, '$1w342/') : url;
}

// "dd/mm/aaaa" (como vem do módulo) para "aaaa-mm-dd".
function isoFromRelease(text) {
  const m = String(text || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

function shortDate(iso, language) {
  try {
    const text = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
    return text.replace(/\.$/, '').replace(/\s+de\s+/, ' ');
  } catch {
    return iso.slice(8, 10) + '/' + iso.slice(5, 7);
  }
}

// catalogId: id interno do catálogo de luta (ex.: "wwe_recent"); today: "aaaa-mm-dd" no país escolhido.
function decorateCatalog(metas, { catalogId, language = 'pt', today }) {
  const lang = String(language || 'pt').slice(0, 2);
  const weekly = /_recent$/.test(String(catalogId || '')) && !/^ufc_/.test(String(catalogId || ''));
  return (metas || []).map((m) => {
    if (!m || typeof m !== 'object') return m;
    const out = { ...m, poster: lightPoster(m.poster) };
    const iso = isoFromRelease(m.releaseInfo);
    const isToday = Boolean(iso && today && iso === today);
    const episode = weekly && String(m.id || '').startsWith('wwrs-ep-');
    if (episode && iso) out.name = `${m.name} · ${isToday ? TODAY[lang] || TODAY.en : shortDate(iso, lang)}`;
    if (isToday) {
      out.name = `${LIVE} ${out.name}`;
      out.releaseInfo = TODAY[lang] || TODAY.en;
    }
    return out;
  });
}

// ------------------------------- logótipos -------------------------------

const LOGO_CACHE = new Map();
const LOGO_TTL = 24 * 3600 * 1000;

// Onde está o evento/programa no TMDB, a partir da ficha do módulo de luta.
function tmdbTarget(meta) {
  if (!meta) return null;
  if (meta.moviedb_id) return { kind: 'movie', id: Number(meta.moviedb_id) };
  const m = String(meta.id || '').match(/^wwrs-(?:tv|ep|yr)-(\d+)/);
  if (m) return { kind: 'tv', id: Number(m[1]) };
  const t = String(meta.id || '').match(/^tmdb:(\d+)$/i);
  if (t) return { kind: 'movie', id: Number(t[1]) };
  return null;
}

function logoUrl(path) {
  return `${IMG}/w500${String(path).replace(/\.svg$/i, '.png')}`;
}

// Melhor logótipo: na língua escolhida, senão em inglês, senão sem texto; o mais votado.
function bestLogo(logos, lang) {
  const rank = (l) => (l.iso_639_1 === lang ? 0 : l.iso_639_1 === 'en' ? 1 : l.iso_639_1 == null ? 2 : 3);
  const sorted = (logos || []).filter((l) => l && l.file_path).sort((a, b) => rank(a) - rank(b) || (b.vote_average || 0) - (a.vote_average || 0));
  return sorted.length && rank(sorted[0]) < 3 ? sorted[0].file_path : null;
}

async function findLogo(target, language, key, fetchImpl = fetch) {
  const lang = String(language || 'pt').slice(0, 2);
  const cacheKey = `${target.kind}:${target.id}:${lang}`;
  const hit = LOGO_CACHE.get(cacheKey);
  if (hit && hit.expires > Date.now()) return hit.value;
  let value = null;
  try {
    const auth = String(key || '');
    const v4 = auth.length > 40;
    const params = new URLSearchParams({ append_to_response: 'images', include_image_language: `${lang},en,null` });
    if (!v4) params.set('api_key', auth);
    const res = await fetchImpl(`https://api.themoviedb.org/3/${target.kind}/${target.id}?${params}`, {
      headers: v4 ? { Authorization: `Bearer ${auth}` } : {},
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const json = await res.json();
      const own = bestLogo(json.images && json.images.logos, lang);
      // Sem logótipo próprio: o da promoção (WWE, AEW, UFC…), que é a produtora no TMDB.
      const company = (json.production_companies || []).find((c) => c && c.logo_path);
      value = own ? logoUrl(own) : company ? logoUrl(company.logo_path) : null;
    }
  } catch {
    value = null;
  }
  if (LOGO_CACHE.size > 3000) LOGO_CACHE.clear();
  LOGO_CACHE.set(cacheKey, { value, expires: Date.now() + LOGO_TTL });
  return value;
}

// Junta o logótipo à ficha (se ainda não tiver) e devolve o corpo JSON.
async function withLogo(body, { language, key, fetchImpl } = {}) {
  if (!key) return body;
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    return body;
  }
  const meta = data && data.meta;
  if (!meta || meta.logo) return body;
  const target = tmdbTarget(meta);
  if (!target) return body;
  const logo = await findLogo(target, language, key, fetchImpl);
  if (!logo) return body;
  data.meta = { ...meta, logo };
  return JSON.stringify(data);
}

module.exports = { decorateCatalog, withLogo, lightPoster, tmdbTarget, bestLogo, shortDate, TODAY };
