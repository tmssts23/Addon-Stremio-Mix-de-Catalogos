// Páginas HTML (configuração e calendário) e o logótipo.
const { GENRES, ORDERS, LANGS } = require('./i18n');

const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
<rect width="256" height="256" rx="48" fill="#14213d"/>
<rect x="40" y="62" width="176" height="152" rx="18" fill="#fca311"/>
<rect x="40" y="62" width="176" height="44" rx="18" fill="#e63946"/>
<rect x="40" y="88" width="176" height="18" fill="#e63946"/>
<rect x="76" y="40" width="16" height="40" rx="8" fill="#f1faee"/>
<rect x="164" y="40" width="16" height="40" rx="8" fill="#f1faee"/>
<path d="M128 124l11 23 25 3-18 17 5 25-23-12-23 12 5-25-18-17 25-3z" fill="#14213d"/>
</svg>`;

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// ---- Página de configuração ----
const PAGE = {
  pt: {
    title: 'Especial da Época',
    intro: 'Filmes e séries da época do ano, que mudam sozinhos conforme a data. No início aparece a linha "Especial da Época"; no Descobrir tens a época atual com filtros por género e "Épocas Sazonais" para ver qualquer época.',
    country: 'País',
    countryHint: 'Escolhe o país para as épocas e as datas certas. "Mundo" só tem as épocas mais conhecidas em todo o mundo.',
    today: 'Hoje',
    none: 'nenhuma época especial',
    lang: 'Língua',
    family: 'Modo Família',
    familyHint: 'Mostra só títulos para toda a família (animação e família, sem terror).',
    order: 'Ordem dos títulos',
    seasons: 'Épocas',
    seasonsHint: 'Desmarca as épocas que não queres ver.',
    all: 'Todas',
    noneBtn: 'Nenhuma',
    install: 'Instalar no Stremio',
    copy: 'Copiar link (Nuvio)',
    copied: 'Copiado!',
    link: 'Link do addon',
    calendar: 'Ver calendário',
  },
  en: {
    title: 'Seasonal Specials',
    intro: 'Movies and series for the time of year, switching on their own by date. The home screen gets a "Seasonal Specials" row; in Discover you get the current season with genre filters and "Seasons" to browse any season.',
    country: 'Country',
    countryHint: 'Pick your country for the right seasons and dates. "World" only has the best-known seasons worldwide.',
    today: 'Today',
    none: 'no special season',
    lang: 'Language',
    family: 'Family Mode',
    familyHint: 'Only titles for the whole family (animation and family, no horror).',
    order: 'Order',
    seasons: 'Seasons',
    seasonsHint: 'Untick the seasons you don\'t want.',
    all: 'All',
    noneBtn: 'None',
    install: 'Install in Stremio',
    copy: 'Copy link (Nuvio)',
    copied: 'Copied!',
    link: 'Addon link',
    calendar: 'See calendar',
  },
};

const LANG_NAMES = { pt: 'Português', en: 'English', es: 'Español', fr: 'Français', it: 'Italiano', de: 'Deutsch' };

const STYLE = `
  :root { --bg:#0d1321; --card:#161f33; --line:#26324d; --text:#eef2f8; --muted:#9aa6bf; --accent:#fca311; --red:#e63946; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--text); font:15px/1.5 system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
  main { max-width:760px; margin:0 auto; padding:32px 16px 48px; }
  header { display:flex; gap:16px; align-items:center; }
  header img { width:64px; height:64px; }
  h1 { margin:0; font-size:28px; }
  p.intro { color:var(--muted); }
  section { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:18px; margin-top:18px; }
  h2 { margin:0 0 6px; font-size:17px; }
  .hint { color:var(--muted); margin:0 0 12px; font-size:13px; }
  select { width:100%; padding:10px; border-radius:10px; border:1px solid var(--line); background:var(--bg); color:var(--text); font:inherit; }
  .today { margin-top:10px; padding:10px 12px; border-radius:10px; background:var(--bg); }
  .today b { color:var(--accent); }
  .switch { display:flex; gap:10px; align-items:center; cursor:pointer; }
  .switch input { width:20px; height:20px; accent-color:var(--accent); }
  .tools { display:flex; gap:8px; margin-bottom:10px; }
  .tools button { background:transparent; color:var(--accent); border:1px solid var(--line); border-radius:8px; padding:4px 12px; cursor:pointer; font:inherit; }
  .grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(220px, 1fr)); gap:6px; }
  .season { display:flex; align-items:center; gap:8px; padding:8px 10px; border-radius:10px; background:var(--bg); cursor:pointer; }
  .season span { flex:1; }
  .season small { color:var(--muted); white-space:nowrap; }
  .season input { accent-color:var(--accent); }
  code { display:block; word-break:break-all; background:var(--bg); padding:10px; border-radius:10px; color:var(--accent); font-size:13px; }
  .actions { display:flex; flex-wrap:wrap; gap:10px; margin-top:12px; }
  .actions a, .actions button { flex:1 1 200px; text-align:center; padding:12px; border-radius:10px; font:600 15px system-ui, sans-serif; text-decoration:none; cursor:pointer; border:0; }
  .primary { background:var(--accent); color:#14213d; }
  .secondary { background:var(--line); color:var(--text); }
  a.small { color:var(--accent); font-size:13px; }
  table { width:100%; border-collapse:collapse; }
  td { padding:10px 8px; border-bottom:1px solid var(--line); }
  td.emoji { font-size:22px; width:40px; text-align:center; }
  td.dates { color:var(--muted); text-align:right; white-space:nowrap; }
  tr.now td { background:#1e2b46; }
  .badge { background:var(--red); color:#fff; border-radius:999px; padding:1px 8px; font-size:12px; margin-left:6px; }
`;

function countryData(engine, pageLang, formatDate) {
  return Object.entries(engine.COUNTRIES).map(([code, c]) => {
    const config = { country: code, off: [] };
    const occurrences = new Map(engine.upcoming(config).map((o) => [o.id, o]));
    const dates = (o) => (o ? (o.start.getTime() === o.end.getTime() ? formatDate(o.start, pageLang) : `${formatDate(o.start, pageLang)} – ${formatDate(o.end, pageLang)}`) : '');
    const active = engine.activeSeasons(config)[0];
    return {
      code,
      flag: c.flag,
      name: c.names[pageLang] || c.names.en,
      lang: c.lang,
      today: active ? `${engine.SEASON_BY_ID.get(active).emoji} ${engine.seasonName(active, code, pageLang)} (${dates(occurrences.get(active))})` : null,
      seasons: c.seasons.map((id) => ({
        id,
        emoji: engine.SEASON_BY_ID.get(id).emoji,
        name: engine.seasonName(id, code, pageLang),
        dates: id === 'sexta-13' ? '' : dates(occurrences.get(id)),
      })),
    };
  });
}

function guessCountry(acceptLanguage) {
  const map = { 'pt-pt': 'pt', 'pt-br': 'br', 'es-es': 'es', 'es-mx': 'mx', 'fr': 'fr', 'it': 'it', 'de': 'de', 'en-gb': 'gb', 'en-us': 'us', pt: 'pt', es: 'es' };
  const first = String(acceptLanguage || '').split(',')[0].trim().toLowerCase();
  return map[first] || map[first.slice(0, 2)] || 'mundo';
}

function renderConfigurePage({ origin, config, lang, engine, rawConfig, acceptLanguage, formatDate }) {
  const pageLang = lang === 'pt' ? 'pt' : 'en';
  const t = PAGE[pageLang];
  const countries = countryData(engine, pageLang, formatDate);
  const initial = {
    country: rawConfig ? config.country : guessCountry(acceptLanguage),
    lang: LANGS.includes(config.lang) ? config.lang : null,
    family: config.family,
    order: config.order,
    off: config.off,
  };
  const orderOptions = Object.entries(ORDERS).map(([key, names]) => `<option value="${key}">${escapeHtml(names[pageLang])}</option>`).join('');
  const langOptions = LANGS.map((l) => `<option value="${l}">${LANG_NAMES[l]}</option>`).join('');
  const countryOptions = countries.map((c) => `<option value="${c.code}">${c.flag} ${escapeHtml(c.name)}</option>`).join('');

  return `<!doctype html>
<html lang="${pageLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(t.title)}</title>
<link rel="icon" href="${origin}/logo.svg">
<style>${STYLE}</style>
</head>
<body>
<main>
  <header><img src="${origin}/logo.svg" alt=""><h1>${escapeHtml(t.title)}</h1></header>
  <p class="intro">${escapeHtml(t.intro)}</p>

  <section>
    <h2>${escapeHtml(t.country)}</h2>
    <p class="hint">${escapeHtml(t.countryHint)}</p>
    <select id="country">${countryOptions}</select>
    <div class="today">${escapeHtml(t.today)}: <b id="today"></b> · <a class="small" id="calendar" href="#" target="_blank">${escapeHtml(t.calendar)}</a></div>
  </section>

  <section>
    <h2>${escapeHtml(t.lang)}</h2>
    <select id="lang">${langOptions}</select>
  </section>

  <section>
    <label class="switch"><input type="checkbox" id="family"><h2 style="margin:0">👨‍👩‍👧 ${escapeHtml(t.family)}</h2></label>
    <p class="hint" style="margin:8px 0 0">${escapeHtml(t.familyHint)}</p>
  </section>

  <section>
    <h2>${escapeHtml(t.order)}</h2>
    <select id="order">${orderOptions}</select>
  </section>

  <section>
    <h2>${escapeHtml(t.seasons)}</h2>
    <p class="hint">${escapeHtml(t.seasonsHint)}</p>
    <div class="tools"><button type="button" data-set="all">${escapeHtml(t.all)}</button><button type="button" data-set="none">${escapeHtml(t.noneBtn)}</button></div>
    <div class="grid" id="seasons"></div>
  </section>

  <section>
    <h2>${escapeHtml(t.link)}</h2>
    <code id="url"></code>
    <div class="actions">
      <a id="install" class="primary" href="#">${escapeHtml(t.install)}</a>
      <button id="copy" type="button" class="secondary">${escapeHtml(t.copy)}</button>
    </div>
  </section>
</main>
<script>
  const origin = ${JSON.stringify(origin)};
  const COUNTRIES = ${JSON.stringify(countries)};
  const initial = ${JSON.stringify(initial)};
  const NONE = ${JSON.stringify(t.none)};
  const $ = (id) => document.getElementById(id);
  let langTouched = Boolean(initial.lang);
  let off = new Set(initial.off);

  function current() { return COUNTRIES.find((c) => c.code === $('country').value) || COUNTRIES[0]; }
  function renderSeasons() {
    const c = current();
    $('seasons').innerHTML = c.seasons.map((s) =>
      '<label class="season"><input type="checkbox" value="' + s.id + '"' + (off.has(s.id) ? '' : ' checked') + '><span>' + s.emoji + ' ' + s.name + '</span><small>' + s.dates + '</small></label>'
    ).join('');
    $('seasons').querySelectorAll('input').forEach((b) => b.addEventListener('change', () => {
      if (b.checked) off.delete(b.value); else off.add(b.value);
      update();
    }));
    $('today').textContent = c.today || NONE;
  }
  function configString() {
    const c = current();
    const parts = ['pais=' + c.code, 'lingua=' + $('lang').value];
    if ($('family').checked) parts.push('familia=1');
    if ($('order').value !== 'rec') parts.push('ordem=' + $('order').value);
    const disabled = c.seasons.map((s) => s.id).filter((id) => off.has(id));
    if (disabled.length) parts.push('sem=' + disabled.join(','));
    return encodeURIComponent(parts.join('|'));
  }
  function update() {
    const url = origin + '/' + configString() + '/manifest.json';
    $('url').textContent = url;
    $('install').href = url.replace(/^https?:/, 'stremio:');
    $('calendar').href = origin + '/' + configString() + '/calendario';
  }
  $('country').value = initial.country;
  $('lang').value = initial.lang || current().lang;
  $('family').checked = initial.family;
  $('order').value = initial.order;
  $('country').addEventListener('change', () => {
    if (!langTouched) $('lang').value = current().lang;
    renderSeasons();
    update();
  });
  $('lang').addEventListener('change', () => { langTouched = true; update(); });
  $('family').addEventListener('change', update);
  $('order').addEventListener('change', update);
  document.querySelectorAll('[data-set]').forEach((btn) => btn.addEventListener('click', () => {
    off = btn.dataset.set === 'all' ? new Set() : new Set(current().seasons.map((s) => s.id));
    renderSeasons();
    update();
  }));
  $('copy').addEventListener('click', async (e) => {
    const url = $('url').textContent;
    try { await navigator.clipboard.writeText(url); } catch {
      const area = document.createElement('textarea'); area.value = url; document.body.appendChild(area); area.select(); document.execCommand('copy'); area.remove();
    }
    e.target.textContent = ${JSON.stringify(t.copied)};
  });
  renderSeasons();
  update();
</script>
</body>
</html>`;
}

// ---- Calendário ----
function renderCalendarPage({ config, lang, engine, formatDate, text }) {
  const country = engine.getCountry(config.country);
  const year = engine.localToday(config).getUTCFullYear();
  const rows = engine
    .upcoming(config)
    .map((o) => {
      const season = engine.SEASON_BY_ID.get(o.id);
      const single = o.start.getTime() === o.end.getTime();
      const dates = single ? formatDate(o.start, lang, true) : `${formatDate(o.start, lang)} – ${formatDate(o.end, lang, true)}`;
      const badge = o.active ? `<span class="badge">${escapeHtml(text.nowBadge)}</span>` : '';
      return `<tr class="${o.active ? 'now' : ''}"><td class="emoji">${season.emoji}</td><td>${escapeHtml(engine.seasonName(o.id, config.country, lang))}${badge}</td><td class="dates">${escapeHtml(dates)}</td></tr>`;
    })
    .join('');
  const title = text.calendarTitle(`${country.flag} ${country.names[lang] || country.names.en}`, year);
  return `<!doctype html>
<html lang="${lang}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title><style>${STYLE}</style></head>
<body><main><h1>${escapeHtml(title)}</h1><section><table>${rows}</table></section></main></body>
</html>`;
}

module.exports = { renderConfigurePage, renderCalendarPage, LOGO_SVG, STYLE, escapeHtml, countryData, guessCountry, LANG_NAMES };
