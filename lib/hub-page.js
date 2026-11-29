// Página de configuração do Mix de Catálogos (hub.js): "Geral" em cima, um separador por secção
// (cada uma liga e desliga) e o link do addon em baixo. Toda a página muda de
// língua na hora quando se escolhe outra (textos em lib/hub-page-i18n.js). Ao fundo, um mosaico de
// posters com o símbolo do addon pelo meio.
const { STYLE, escapeHtml, countryData, guessCountry, LANG_NAMES } = require('./pages');
const { ORDERS, LANGS } = require('./i18n');
const T = require('./hub-page-i18n');
const tmdbCatalogs = require('./tmdb-catalogs');
const SAGAS = require('../modules/sagas/lib/sagas');
const { sagaName, strings: sagaStrings } = require('../modules/sagas/lib/i18n');
const wrestlingCatalogs = require('../modules/wrestling/lib/catalogs');

const POSTER = 'https://images.metahub.space/poster/small/{id}/img';
const MOSAIC_TILES = 96;
const LOGO_EVERY = 9;

const EXTRA_STYLE = `
  body { background:#070b14; }
  .mosaic { position:fixed; inset:-12vh -12vw; z-index:-2; display:grid; grid-template-columns:repeat(auto-fill, minmax(96px, 1fr)); gap:10px; transform:rotate(-8deg); opacity:.42; pointer-events:none; }
  .mosaic div { aspect-ratio:2/3; border-radius:10px; background:#141c2e center/cover no-repeat; box-shadow:0 4px 14px rgba(0,0,0,.45); }
  .mosaic .logo { display:flex; align-items:center; justify-content:center; background:linear-gradient(145deg, #fca311, #e63946); }
  .mosaic .logo img { width:62%; height:auto; filter:drop-shadow(0 3px 6px rgba(0,0,0,.35)); }
  .shade { position:fixed; inset:0; z-index:-1; pointer-events:none; background:radial-gradient(ellipse at 50% 18%, rgba(13,19,33,.55) 0%, rgba(7,11,20,.9) 60%, rgba(7,11,20,.97) 100%); }
  section, .tabs button { background:rgba(22,31,51,.9); backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px); }
  header h1 { text-shadow:0 2px 12px rgba(0,0,0,.6); }
  p.intro { color:#c3cbe0; text-shadow:0 1px 8px rgba(0,0,0,.7); }
  label.field { display:block; margin:14px 0 6px; font-weight:600; }
  code.locked { color:var(--muted); font-style:italic; }
  .actions a.disabled, .actions button:disabled { opacity:.4; cursor:not-allowed; pointer-events:none; }
  input[type=text] { width:100%; padding:10px; border-radius:10px; border:1px solid var(--line); background:var(--bg); color:var(--text); font:inherit; }
  .row { display:flex; gap:8px; }
  .row input { flex:1; }
  .row button { background:var(--line); color:var(--text); border:0; border-radius:10px; padding:0 14px; cursor:pointer; font:inherit; }
  .status { font-size:13px; margin-top:6px; }
  .ok { color:#5fd38d; } .bad { color:#ff7b7b; }
  .warn { font-size:13px; color:var(--muted); background:var(--bg); padding:8px 10px; border-radius:10px; margin-top:10px; }
  h3 { margin:16px 0 8px; font-size:14px; color:var(--accent); }
  .tabs { display:flex; gap:6px; margin-top:22px; overflow-x:auto; scrollbar-width:none; }
  /* Uma cor por separador: verde (Épocas), laranja (Popular e mais), roxo (Sagas), vermelho (Desporto de Luta). */
  [data-tab=epocas], [data-panel=epocas] { --c:#2ecc71; }
  [data-tab=tmdb], [data-panel=tmdb] { --c:#ff8c32; }
  [data-tab=sagas], [data-panel=sagas] { --c:#9b7bff; }
  [data-tab=wrestling], [data-panel=wrestling] { --c:#ff4d5e; }
  .tabs button { flex:1 0 auto; color:var(--c); border:1px solid var(--line); border-top:3px solid var(--c); border-bottom:0; border-radius:12px 12px 0 0; padding:10px 14px; cursor:pointer; font:600 14px system-ui, sans-serif; white-space:nowrap; }
  .tabs button.active { background:color-mix(in srgb, var(--c) 28%, rgba(22,31,51,.95)); color:#fff; border-color:var(--c); }
  .tabs button .dot { display:inline-block; width:8px; height:8px; border-radius:50%; background:#5fd38d; margin-left:6px; vertical-align:middle; box-shadow:0 0 0 2px rgba(0,0,0,.35); }
  .tabs button.off .dot { background:#ff7b7b; }
  .panel { display:none; margin-top:0; border:1px solid var(--c); border-top:3px solid var(--c); border-top-left-radius:0; background:linear-gradient(180deg, color-mix(in srgb, var(--c) 14%, rgba(22,31,51,.92)) 0, rgba(22,31,51,.92) 140px); }
  .panel.active { display:block; }
  .panel.off .body { opacity:.5; }
  .panel input[type=checkbox] { accent-color:var(--c); }
  .panel h3, .panel .tools button { color:var(--c); }
  .panel .tools button { border-color:color-mix(in srgb, var(--c) 45%, transparent); }
  .panel .season { border-left:3px solid color-mix(in srgb, var(--c) 55%, transparent); }
  .enable { display:flex; gap:10px; align-items:center; padding-bottom:12px; border-bottom:1px solid color-mix(in srgb, var(--c) 40%, transparent); margin-bottom:6px; cursor:pointer; color:var(--c); }
  .enable b { color:var(--text); }
  .enable input { width:22px; height:22px; accent-color:var(--c); }
  footer { color:#8f9ab3; font-size:12px; text-align:center; margin-top:18px; text-shadow:0 1px 6px rgba(0,0,0,.8); }
`;

// Posters do mosaico: os mais populares do momento, com o símbolo do addon a cada LOGO_EVERY.
function mosaic(engine, origin) {
  const pools = engine.POOLS();
  const ids = [];
  const movies = pools.highlights.movie || [];
  const series = pools.highlights.series || [];
  for (let i = 0; ids.length < 60 && (i < movies.length || i < series.length); i++) {
    if (movies[i]) ids.push(movies[i]);
    if (series[i]) ids.push(series[i]);
  }
  if (!ids.length) return '';
  const tiles = [];
  for (let i = 0, p = 0; i < MOSAIC_TILES; i++) {
    if (i % LOGO_EVERY === 4) tiles.push(`<div class="logo"><img src="${origin}/logo.svg" alt=""></div>`);
    else tiles.push(`<div style="background-image:url('${POSTER.replace('{id}', ids[p++ % ids.length])}')"></div>`);
  }
  return `<div class="mosaic" aria-hidden="true">${tiles.join('')}</div><div class="shade"></div>`;
}

// Os dados da página (países, épocas e datas nas 6 línguas, listas de catálogos) e o mosaico só
// mudam com a data: guardam-se em memória durante uma hora (no Cloudflare Workers cada pedido tem pouco processador).
const DAILY = { day: '', data: '', mosaic: new Map() };
function dailyData(engine, formatDate, fightName) {
  const day = new Date().toISOString().slice(0, 13); // renova-se de hora a hora (cada país muda de dia à sua meia-noite)
  if (DAILY.day !== day) {
    DAILY.day = day;
    DAILY.data = JSON.stringify(buildData(engine, formatDate, fightName));
    DAILY.mosaic.clear();
  }
  return DAILY;
}

function renderHubPage({ origin, config, hasConfig, acceptLanguage, formatDate, engine, fightName }) {
  const daily = dailyData(engine, formatDate, fightName);
  if (!daily.mosaic.has(origin)) daily.mosaic.set(origin, mosaic(engine, origin));
  return page({ origin, config, hasConfig, acceptLanguage, fightName, dataJson: daily.data, mosaicHtml: daily.mosaic.get(origin) });
}

function buildData(engine, formatDate, fightName) {
  return {
    T,
    langs: LANGS,
    langNames: LANG_NAMES,
    fight: Object.fromEntries(LANGS.map((l) => [l, fightName(l)])),
    countries: Object.fromEntries(LANGS.map((l) => [l, countryData(engine, l, formatDate)])),
    orders: Object.entries(ORDERS).map(([key, names]) => ({ key, names })),
    tmdb: tmdbCatalogs.KINDS.map((k) => ({ key: k, names: tmdbCatalogs.NAMES[k], discover: k === 'ano' || k === 'lingua' })),
    sagaTypes: { pt: sagaStrings('pt').types, en: sagaStrings('en').types },
    sagas: SAGAS.map((s) => ({ key: s.key, tab: s.tab, pt: sagaName(s, 'pt'), en: sagaName(s, 'en'), n: s.items.length })),
    wrestling: wrestlingCatalogs.CATALOGS.map((c) => ({
      token: c.token,
      pt: c.label,
      en: (wrestlingCatalogs.EN_TEXT[c.token] || [])[1] || c.label,
      name: { pt: c.name, en: (wrestlingCatalogs.EN_TEXT[c.token] || [])[0] || c.name },
    })),
  };
}

function page({ origin, config, hasConfig, acceptLanguage, fightName, dataJson, mosaicHtml }) {
  const initial = { ...config, e: { ...config.e, p: hasConfig ? config.e.p : guessCountry(acceptLanguage) } };
  const t = T[config.l] || T.pt;
  const enable = (mod, key) =>
    `<label class="enable"><input type="checkbox" class="toggle" data-module="${mod}"${config.m.includes(mod) ? ' checked' : ''}><b data-t="${key}">${escapeHtml(t[key])}</b></label>`;
  const tx = (key, tag = 'span', attrs = '') => `<${tag} data-t="${key}"${attrs}>${escapeHtml(String(t[key]).replace('{fight}', fightName(config.l)))}</${tag}>`;

  return `<!doctype html>
<html lang="${config.l}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mix de Catálogos</title>
<link rel="icon" href="${origin}/logo.svg">
<style>${STYLE}${EXTRA_STYLE}</style>
</head>
<body>
${mosaicHtml}
<main>
  <header><img src="${origin}/logo.svg" alt=""><h1>Mix de Catálogos</h1></header>
  ${tx('intro', 'p', ' class="intro"')}

  <section>
    ${tx('general', 'h2')}
    ${tx('lang', 'label', ' class="field" for="lang"')}
    <select id="lang"></select>
    ${tx('age', 'label', ' class="field" for="age"')}
    <select id="age"></select>
    ${tx('ageHint', 'p', ' class="hint" style="margin-top:6px"')}
    ${tx('key', 'label', ' class="field" for="key"')}
    <div class="row"><input type="text" id="key" data-tp="keyPlaceholder" autocomplete="off" spellcheck="false">${tx('validate', 'button', ' type="button" id="check"')}</div>
    <div class="status" id="keyStatus"></div>
    ${tx('keyHint', 'p', ' class="hint" style="margin-top:8px"')}
  </section>

  <nav class="tabs" role="tablist">
    <button type="button" data-tab="epocas" class="active"><span data-t="tabEpocas"></span><span class="dot"></span></button>
    <button type="button" data-tab="tmdb"><span data-t="tabTmdb"></span><span class="dot"></span></button>
    <button type="button" data-tab="sagas"><span data-t="tabSagas"></span><span class="dot"></span></button>
    <button type="button" data-tab="wrestling">🤼 <span class="fight-label"></span><span class="dot"></span></button>
  </nav>

  <section class="panel active" data-panel="epocas">
    ${enable('epocas', 'enableEpocas')}
    <div class="body">
      ${tx('country', 'label', ' class="field" for="country"')}
      <select id="country"></select>
      <div class="today"><span data-t="today"></span>: <b id="today"></b> · <a class="small" id="calendar" href="#" target="_blank" data-t="calendar"></a></div>
      ${tx('order', 'label', ' class="field" for="order"')}
      <select id="order"></select>
      ${tx('seasons', 'label', ' class="field"')}
      <div class="tools"><button type="button" data-set="seasons:all" data-t="allF"></button><button type="button" data-set="seasons:none" data-t="noneF"></button></div>
      <div class="grid" id="seasons"></div>
    </div>
  </section>

  <section class="panel" data-panel="tmdb">
    ${enable('tmdb', 'enableTmdb')}
    <div class="body">
      <div class="grid" id="tmdb"></div>
      ${tx('tmdbWarn', 'p', ' class="warn"')}
    </div>
  </section>

  <section class="panel" data-panel="sagas">
    ${enable('sagas', 'enableSagas')}
    <div class="body">
      ${tx('sagasHint', 'p', ' class="hint"')}
      <div class="tools"><button type="button" data-set="sagas:all" data-t="allF"></button><button type="button" data-set="sagas:none" data-t="noneF"></button></div>
      <div id="sagas"></div>
    </div>
  </section>

  <section class="panel" data-panel="wrestling">
    ${enable('wrestling', 'enableWrestling')}
    <div class="body">
      ${tx('layout', 'label', ' class="field" for="layout"')}
      <select id="layout"><option value="fight"></option><option value="classic"></option></select>
      ${tx('catalogs', 'label', ' class="field"')}
      <div class="tools"><button type="button" data-set="wrestling:all" data-t="allM"></button><button type="button" data-set="wrestling:none" data-t="noneM"></button></div>
      <div class="grid" id="wrestling"></div>
      ${tx('wrestlingHome', 'label', ' class="field"')}
      ${tx('wrestlingHomeHint', 'p', ' class="hint"')}
      <div class="tools"><button type="button" data-set="wrestlingHome:all" data-t="allM"></button><button type="button" data-set="wrestlingHome:none" data-t="noneM"></button></div>
      <div class="grid" id="wrestlingHome"></div>
    </div>
  </section>

  <section>
    ${tx('link', 'h2')}
    <code id="url"></code>
    ${tx('linkWarn', 'p', ' class="warn"')}
    <div class="actions">
      <a id="install" class="primary" href="#" data-t="install"></a>
      <button id="copy" type="button" class="secondary" data-t="copy"></button>
    </div>
  </section>

  ${tx('footer', 'footer')}
</main>


<script>
  const origin = ${JSON.stringify(origin)};
  const D = ${dataJson};
  const initial = ${JSON.stringify(initial)};
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // Estado da configuração (fica igual quando se muda de língua).
  const state = {
    lang: initial.l,
    off: new Set(initial.e.s || []),
    tmdb: new Set(initial.t.c),
    sagas: new Set(initial.s.h),
    wrestling: new Set(initial.w.c),
    wrestlingHome: new Set(initial.w.h || []),
  };
  const t = () => D.T[state.lang] || D.T.pt;
  const fight = () => D.fight[state.lang] || D.fight.pt;
  const tr = (key) => String(t()[key]).split('{fight}').join(fight());
  const countries = () => D.countries[state.lang] || D.countries.pt;
  const current = () => countries().find((c) => c.code === $('country').value) || countries()[0];

  function options(select, list, value) {
    select.innerHTML = list.map(([v, text]) => '<option value="' + esc(v) + '">' + esc(text) + '</option>').join('');
    if (value !== undefined) select.value = String(value);
  }
  function checkboxes(container, items, set) {
    container.innerHTML = items.map((it) =>
      '<label class="season"><input type="checkbox" value="' + esc(it.value) + '"' + (set.has(it.value) ? ' checked' : '') + '><span>' + esc(it.label) + '</span>' + (it.small ? '<small>' + esc(it.small) + '</small>' : '') + '</label>'
    ).join('');
    container.querySelectorAll('input').forEach((b) => b.addEventListener('change', () => { if (b.checked) set.add(b.value); else set.delete(b.value); update(); }));
  }

  // ---- Desenha a página na língua escolhida ----
  function render() {
    const L = state.lang;
    document.documentElement.lang = L;
    document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = tr(el.dataset.t); });
    document.querySelectorAll('[data-tp]').forEach((el) => { el.placeholder = tr(el.dataset.tp); });
    document.querySelectorAll('.fight-label').forEach((el) => { el.textContent = fight(); });
    $('layout').options[0].textContent = tr('layoutFight');
    $('layout').options[1].textContent = tr('layoutClassic');
    options($('age'), t().ages.map((text, i) => [[0, 6, 12, 16][i], text]), $('age').value || initial.a || 0);
    options($('order'), D.orders.map((o) => [o.key, o.names[L] || o.names.en]), $('order').value || initial.e.o || 'rec');
    options($('country'), countries().map((c) => [c.code, c.flag + ' ' + c.name]), $('country').value || initial.e.p);
    renderSeasons();
    checkboxes($('tmdb'), D.tmdb.map((k) => ({ value: k.key, label: k.names[L] || k.names.en, small: k.discover ? tr('discoverOnly') : tr('withCategories') })), state.tmdb);
    const sagaLang = L === 'pt' ? 'pt' : 'en';
    $('sagas').innerHTML = Object.entries(D.sagaTypes[sagaLang]).map(([tab, name]) => '<h3>' + esc(name) + '</h3><div class="grid" data-saga-tab="' + tab + '"></div>').join('');
    Object.keys(D.sagaTypes[sagaLang]).forEach((tab) => {
      checkboxes(document.querySelector('[data-saga-tab="' + tab + '"]'), D.sagas.filter((s) => s.tab === tab).map((s) => ({ value: s.key, label: s[sagaLang], small: String(s.n) })), state.sagas);
    });
    checkboxes($('wrestling'), D.wrestling.map((w) => ({ value: w.token, label: L === 'pt' ? w.pt : w.en })), state.wrestling);
    checkboxes($('wrestlingHome'), D.wrestling.map((w) => ({ value: w.token, label: L === 'pt' ? w.name.pt : w.name.en })), state.wrestlingHome);
    update();
  }
  function renderSeasons() {
    const c = current();
    checkboxes($('seasons'), c.seasons.map((s) => ({ value: s.id, label: s.emoji + ' ' + s.name, small: s.dates })), { has: (id) => !state.off.has(id), add: (id) => state.off.delete(id), delete: (id) => state.off.add(id) });
    $('today').textContent = c.today || tr('noSeason');
  }

  // ---- Link do addon ----
  function modules() { return [...document.querySelectorAll('.toggle')].filter((b) => b.checked).map((b) => b.dataset.module); }
  function configObject() {
    const c = current();
    return {
      l: state.lang,
      k: $('key').value.trim(),
      a: Number($('age').value),
      m: modules(),
      e: { p: c.code, o: $('order').value, s: c.seasons.map((s) => s.id).filter((id) => state.off.has(id)) },
      t: { c: D.tmdb.map((k) => k.key).filter((k) => state.tmdb.has(k)) },
      s: { h: [...state.sagas] },
      w: {
        c: D.wrestling.map((w) => w.token).filter((k) => state.wrestling.has(k)),
        l: $('layout').value,
        h: D.wrestling.map((w) => w.token).filter((k) => state.wrestling.has(k) && state.wrestlingHome.has(k)),
      },
    };
  }
  function encode(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = ''; bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
  }
  // A chave do TMDB é obrigatória: o link só aparece depois de ela ser validada.
  let keyValid = false;
  function update() {
    const cfg = encode(configObject());
    const url = origin + '/' + cfg + '/manifest.json';
    $('url').textContent = keyValid ? url : tr('keyNeeded');
    $('url').classList.toggle('locked', !keyValid);
    $('install').href = keyValid ? url.replace(/^https?:/, 'stremio:') : '#';
    $('install').classList.toggle('disabled', !keyValid);
    $('install').setAttribute('aria-disabled', String(!keyValid));
    $('copy').disabled = !keyValid;
    $('calendar').href = origin + '/' + cfg + '/calendario';
    const on = modules();
    document.querySelectorAll('[data-panel]').forEach((p) => p.classList.toggle('off', !on.includes(p.dataset.panel)));
    document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('off', !on.includes(b.dataset.tab)));
  }

  // ---- Separadores ----
  function showTab(name) {
    document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('[data-panel]').forEach((p) => p.classList.toggle('active', p.dataset.panel === name));
  }
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

  // ---- Eventos ----
  options($('lang'), D.langs.map((l) => [l, D.langNames[l]]), state.lang);
  $('lang').addEventListener('change', () => { state.lang = $('lang').value; $('keyStatus').textContent = ''; render(); });
  $('key').value = initial.k || '';
  $('layout').value = initial.w.l === 'classic' ? 'classic' : 'fight';
  $('country').addEventListener('change', () => { renderSeasons(); update(); });
  ['age', 'order', 'layout'].forEach((id) => $(id).addEventListener('change', update));
  // A chave valida-se sozinha um instante depois de a escreveres ou colares.
  let keyTimer = null;
  $('key').addEventListener('input', () => {
    keyValid = false;
    $('keyStatus').textContent = '';
    update();
    clearTimeout(keyTimer);
    if ($('key').value.trim()) keyTimer = setTimeout(checkKey, 700);
  });
  $('install').addEventListener('click', (e) => { if (!keyValid) e.preventDefault(); });
  document.querySelectorAll('.toggle').forEach((b) => b.addEventListener('change', update));
  document.querySelectorAll('[data-set]').forEach((btn) => btn.addEventListener('click', () => {
    const [group, value] = btn.dataset.set.split(':');
    if (group === 'seasons') { state.off = value === 'all' ? new Set() : new Set(current().seasons.map((s) => s.id)); renderSeasons(); }
    else {
      const all = group === 'tmdb' ? D.tmdb.map((k) => k.key) : group === 'sagas' ? D.sagas.map((s) => s.key) : D.wrestling.map((w) => w.token); // wrestling e wrestlingHome
      state[group].clear();
      if (value === 'all') all.forEach((k) => state[group].add(k));
      document.querySelectorAll((group === 'sagas' ? '#sagas' : '#' + group) + ' input').forEach((b) => { b.checked = value === 'all'; });
    }
    update();
  }));
  async function checkKey() {
    const key = $('key').value.trim();
    const status = $('keyStatus');
    if (!key) { keyValid = false; status.textContent = tr('keyEmpty'); status.className = 'status bad'; update(); return; }
    status.textContent = tr('keyChecking'); status.className = 'status';
    try {
      const r = await fetch(origin + '/validar-chave?k=' + encodeURIComponent(key)).then((x) => x.json());
      if (key !== $('key').value.trim()) return; // a chave mudou entretanto
      keyValid = Boolean(r.ok);
      status.textContent = r.ok ? tr('keyOk') : tr('keyBad');
      status.className = 'status ' + (r.ok ? 'ok' : 'bad');
    } catch { keyValid = false; status.textContent = tr('keyError'); status.className = 'status bad'; }
    update();
  }
  $('check').addEventListener('click', checkKey);
  $('copy').addEventListener('click', async (e) => {
    const url = $('url').textContent;
    try { await navigator.clipboard.writeText(url); } catch {
      const area = document.createElement('textarea'); area.value = url; document.body.appendChild(area); area.select(); document.execCommand('copy'); area.remove();
    }
    e.target.textContent = tr('copied');
    setTimeout(() => { e.target.textContent = tr('copy'); }, 2000);
  });

  render();
  if ($('key').value.trim()) checkKey();
</script>
</body>
</html>`;
}

module.exports = { renderHubPage };
