// Testes do addon central (hub.js). Uso: npm test (corre também tools/test.js)
process.env.QUIET = '1';
const assert = require('assert');
const hub = require('../hub');

let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log(`  ok  ${name}`);
  } catch (err) {
    failed++;
    console.log(`  ERRO ${name}\n       ${err.message}`);
  }
}

function get(url) {
  return new Promise((resolve) => {
    let out = {};
    const res = {
      writeHead(status, headers) {
        out = { status, headers };
        this.headersSent = true;
      },
      end(body) {
        out.body = body === undefined ? '' : String(body);
        resolve(out);
      },
    };
    hub.requestHandler({ method: 'GET', url, headers: { host: 'localhost:7020' }, socket: {} }, res);
  });
}
async function json(url) {
  const r = await get(url);
  assert.strictEqual(r.status, 200, `${url} -> ${r.status} ${String(r.body).slice(0, 120)}`);
  return JSON.parse(r.body);
}
// A chave do TMDB é obrigatória: os testes usam uma chave de teste (os catálogos do TMDB vêm vazios).
const raw = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enc = (obj) => raw({ k: 'chave-de-teste', ...obj });
// Filas do ecrã inicial (catálogos sem filtro obrigatório), pela ordem do manifest.
const homeRows = (m) => m.catalogs.filter((c) => !(c.extra || []).some((e) => e.isRequired));
const catUrl = (cfg, c, extra) =>
  `/${cfg}/catalog/${encodeURIComponent(c.type)}/${encodeURIComponent(c.id)}${extra ? `/${extra}` : ''}.json`;

(async () => {
  console.log('Addon central');
  const ALL = enc({ l: 'pt', e: { p: 'pt' } });
  let manifest;

  await test('manifest com todos os módulos', async () => {
    manifest = await json(`/${ALL}/manifest.json`);
    const ids = manifest.catalogs.map((c) => c.id);
    assert.ok(ids.includes('especial-epoca'));
    assert.ok(ids.some((id) => id.startsWith('saga_')));
    assert.ok(ids.some((id) => id.startsWith('fight_')));
    assert.ok(ids.some((id) => id.startsWith('tmdbcat-')));
    assert.strictEqual(manifest.behaviorHints.configurationRequired, false);
    assert.ok(manifest.resources.some((r) => r.name === 'meta'));
    assert.strictEqual(homeRows(manifest)[0].id, 'especial-epoca');
    // No Descobrir, o Catálogo Completo é o primeiro dos filmes e das séries.
    for (const type of ['movie', 'series']) assert.strictEqual(manifest.catalogs.find((c) => c.type === type).id, 'tmdbcat-completo', type);
  });

  await test('Catálogo Completo nos filmes e nas séries, só no Descobrir, com "Todos" em primeiro', async () => {
    const full = manifest.catalogs.filter((c) => c.id === 'tmdbcat-completo');
    assert.deepStrictEqual(full.map((c) => c.type).sort(), ['movie', 'series']);
    for (const c of full) {
      const g = c.extra.find((e) => e.name === 'genre');
      assert.ok(g.isRequired && g.options[0] === 'Todos' && g.options.includes('Animação'), c.type);
    }
    // Links antigos (sem o Catálogo Completo na lista dos que existiam) passam a tê-lo.
    const old = await json(`/${enc({ l: 'pt', t: { c: ['popular'], k: ['popular', 'top'] } })}/manifest.json`);
    assert.ok(old.catalogs.some((c) => c.id === 'tmdbcat-completo'));
  });

  await test('pesquisa de filmes e séries (só no Pesquisar, nunca no início)', async () => {
    const search = manifest.catalogs.filter((c) => c.id === 'tmdbcat-pesquisa');
    assert.deepStrictEqual(search.map((c) => c.type).sort(), ['movie', 'series']);
    for (const c of search) assert.deepStrictEqual(c.extraRequired, ['search']);
    assert.ok(!homeRows(manifest).some((c) => c.id === 'tmdbcat-pesquisa'));
  });

  await test('versão do manifest = version.json (sobe sozinha quando o código muda)', async () => {
    assert.strictEqual(manifest.version, require('../version.json').version);
    const { bump } = require('./version');
    assert.strictEqual(bump('2.2.0', 'patch'), '2.2.1');
    assert.strictEqual(bump('2.2.9', 'minor'), '2.3.0');
  });

  await test('fila de Destaques do Desporto de Luta (ligada por defeito, 12 no máximo, com UFC e boxe)', async () => {
    const row = manifest.catalogs.find((c) => c.id === 'fight-destaques');
    assert.ok(row, 'sem a fila de Destaques');
    assert.strictEqual(row.name, 'Desporto de Luta · Destaques');
    assert.ok(!(row.extra || []).some((e) => e.isRequired));
    const off = await json(`/${enc({ l: 'pt', e: { p: 'pt' }, w: { d: 0 } })}/manifest.json`);
    assert.ok(!off.catalogs.some((c) => c.id === 'fight-destaques'));
    const { metas } = await json(catUrl(ALL, row));
    assert.ok(Array.isArray(metas) && metas.length <= 12);
    // O boxe tem lugar marcado: os 3 combates mais recentes já realizados. Até aos 12 anos não aparece.
    const held = require('../modules/wrestling/lib/store').boxingHeld().sort((a, b) => b.date.localeCompare(a.date));
    const boxing = new Set(held.map((e) => e.imdb));
    const shown = metas.filter((m) => boxing.has(m.id));
    assert.ok(shown.length >= 3 && held.filter((e) => e.date > held[2].date).every((e) => shown.some((m) => m.id === e.imdb)), metas.map((m) => m.name).join());
    const days = metas.map((m) => m.releaseInfo.split('/').reverse().join('-'));
    assert.deepStrictEqual(days, [...days].sort().reverse(), 'por data');
    const kids = enc({ l: 'pt', e: { p: 'pt' }, a: 12 });
    assert.ok(!(await json(catUrl(kids, row))).metas.some((m) => boxing.has(m.id)));
    const page2 = await json(catUrl(ALL, row, 'skip=12'));
    assert.strictEqual(page2.metas.length, 0);
    // A ordem escolhida também vale para esta fila.
    const first = await json(`/${enc({ l: 'pt', e: { p: 'pt' }, r: ['luta:destaques'] })}/manifest.json`);
    assert.strictEqual(homeRows(first)[0].id, 'fight-destaques');
  });

  await test('Desporto de Luta: posters leves, dia no nome e Hoje', async () => {
    const fv = require('../lib/fight-visual');
    const metas = [
      { id: 'wwrs-ep-1-28-49', name: 'WWE SmackDown', releaseInfo: '04/12/2026', poster: 'https://image.tmdb.org/t/p/w780/a.jpg' },
      { id: 'wwrs-ep-2-1-60', name: 'Raw', releaseInfo: '30/11/2026', poster: 'https://image.tmdb.org/t/p/original/b.jpg' },
      { id: 'tt123', name: 'UFC 335', releaseInfo: '05/12/2026' },
    ];
    const pt = fv.decorateCatalog(metas, { catalogId: 'wwe_recent', language: 'pt', today: '2026-12-05' });
    assert.strictEqual(pt[0].name, 'WWE SmackDown · 4 dez');
    assert.strictEqual(pt[0].poster, 'https://image.tmdb.org/t/p/w342/a.jpg');
    assert.strictEqual(pt[1].poster, 'https://image.tmdb.org/t/p/w342/b.jpg');
    assert.strictEqual(pt[2].name, '🔴 UFC 335');
    assert.strictEqual(pt[2].releaseInfo, 'Hoje');
    const today = fv.decorateCatalog([metas[0]], { catalogId: 'wwe_recent', language: 'en', today: '2026-12-04' });
    assert.strictEqual(today[0].name, '🔴 WWE SmackDown · Today');
    // Fora dos "Últimos 7 dias" o nome não leva a data.
    assert.strictEqual(fv.decorateCatalog([metas[0]], { catalogId: 'wwe', language: 'pt', today: '2026-12-05' })[0].name, 'WWE SmackDown');
    assert.deepStrictEqual(fv.tmdbTarget({ id: 'wwrs-ep-1549-28-49' }), { kind: 'tv', id: 1549 });
    assert.deepStrictEqual(fv.tmdbTarget({ id: 'tt1', moviedb_id: 99 }), { kind: 'movie', id: 99 });
    assert.strictEqual(fv.bestLogo([{ file_path: '/x.png', iso_639_1: 'de' }, { file_path: '/en.png', iso_639_1: 'en' }], 'pt'), '/en.png');
    const withLogo = await fv.withLogo(JSON.stringify({ meta: { id: 'wwrs-tv-5' } }), {
      language: 'pt-PT',
      key: 'k',
      fetchImpl: async () => ({ ok: true, json: async () => ({ images: { logos: [] }, production_companies: [{ logo_path: '/wwe.svg' }] }) }),
    });
    assert.strictEqual(JSON.parse(withLogo).meta.logo, 'https://image.tmdb.org/t/p/w500/wwe.png');
  });

  await test('a ordem das filas escolhida muda o ecrã inicial', async () => {
    // Um catálogo de luta marcado para o início, para ter fila no ecrã inicial.
    const token = require('../modules/wrestling/lib/catalogs').defaultTokens()[0];
    const m = await json(`/${enc({ l: 'pt', e: { p: 'pt' }, w: { h: [token] }, r: ['tmdb:top10', 'wrestling', 'epocas'] })}/manifest.json`);
    const ids = homeRows(m).map((c) => c.id);
    // O Top 10 tem duas filas (filmes e séries); logo a seguir vem o Desporto de Luta.
    const afterTop = ids.findIndex((id) => !id.startsWith('tmdbcat-top10'));
    assert.ok(afterTop > 0 && ids.slice(0, afterTop).every((id) => id.startsWith('tmdbcat-top10')), ids.join());
    assert.ok(ids[afterTop].startsWith('fight_'), ids[afterTop]);
    assert.ok(ids.indexOf('especial-epoca') < ids.findIndex((id) => id.startsWith('tmdbcat-novidades')));
    // Uma chave desconhecida é ignorada sem estragar nada.
    const bad = await json(`/${enc({ l: 'pt', e: { p: 'pt' }, r: ['xpto'] })}/manifest.json`);
    assert.strictEqual(homeRows(bad)[0].id, 'especial-epoca');
  });

  await test('ordem do início: cada saga e cada catálogo de luta em separado', async () => {
    const w = { h: ['ufc', 'boxesoon'] };
    const s = { h: ['harry-potter', 'marvel'] };
    const order = async (r) => homeRows(await json(`/${enc({ l: 'pt', e: { p: 'pt' }, w, s, r })}/manifest.json`)).map((c) => c.id);
    const ids = await order(['wrestling:boxesoon', 'sagas:harry-potter', 'epocas', 'wrestling:ufc', 'sagas:marvel']);
    const at = (id) => ids.findIndex((x) => x === id);
    assert.strictEqual(ids[0], 'fight_boxe_soon');
    assert.strictEqual(ids[1], 'saga_harry-potter');
    assert.ok(ids[2] === 'especial-epoca' && at('fight_ufc_events') > 2 && at('saga_marvel') === at('fight_ufc_events') + 1, ids.join());
    // Links antigos: "wrestling" e "sagas" valem pelo grupo todo.
    const old = await order(['wrestling', 'sagas', 'epocas']);
    assert.deepStrictEqual(old.slice(0, 2).sort(), ['fight_boxe_soon', 'fight_ufc_events']);
    assert.deepStrictEqual(old.slice(2, 4).sort(), ['saga_harry-potter', 'saga_marvel']);
    // A ordem por defeito da página é a do manifest (com tudo marcado).
    const keys = hub.allRowKeys();
    const tokens = keys.filter((k) => k.startsWith('wrestling:')).map((k) => k.slice(10));
    const sagaKeys = keys.filter((k) => k.startsWith('sagas:')).map((k) => k.slice(6));
    const all = homeRows(await json(`/${enc({ l: 'pt', w: { c: tokens, h: tokens }, s: { h: sagaKeys } })}/manifest.json`)).map((c) => c.id);
    const { CATALOGS } = require('../modules/wrestling/lib/catalogs');
    assert.deepStrictEqual(all.filter((id) => id.startsWith('saga_')), sagaKeys.map((k) => `saga_${k}`));
    assert.deepStrictEqual(all.filter((id) => id.startsWith('fight_')), tokens.map((t) => `fight_${CATALOGS.find((c) => c.token === t).id}`));
  });

  await test('ordem do início: filmes e séries de cada fila em separado', async () => {
    const rows = async (r) => homeRows(await json(`/${enc({ l: 'pt', e: { p: 'pt' }, r })}/manifest.json`)).map((c) => `${c.id}:${c.type}`);
    const top = await rows(['tmdb:top10:series', 'tmdb:popular:movie', 'tmdb:top10:movie', 'epocas:series']);
    assert.deepStrictEqual(top.slice(0, 4), ['tmdbcat-top10:series', 'tmdbcat-popular:movie', 'tmdbcat-top10:movie', 'especial-epoca:series']);
    // Link antigo, sem o tipo: filmes e séries juntos, nesse lugar.
    assert.deepStrictEqual((await rows(['tmdb:popular'])).slice(0, 2), ['tmdbcat-popular:movie', 'tmdbcat-popular:series']);
    // A ordem por defeito da página é a do addon.
    const page = hub.allRowKeys().filter((k) => /^(tmdb|epocas):/.test(k));
    const byDefault = (await rows([])).filter((x) => !/^(fight|docs)-/.test(x)).map((x) => x.replace(/^tmdbcat-/, 'tmdb:').replace(/^especial-epoca/, 'epocas'));
    assert.deepStrictEqual(byDefault, page);
  });

  await test('ordem por defeito: época, filmes, séries, sagas, documentários e luta', async () => {
    const group = (c) => (c.id === 'especial-epoca' ? 0 : /^tmdbcat-/.test(c.id) ? (c.type === 'movie' ? 1 : 2) : /^saga_/.test(c.id) ? 3 : c.id === 'docs-destaques' ? 4 : c.id === 'fight-destaques' ? 5 : 6);
    const groups = homeRows(await json(`/${enc({ l: 'pt', s: { h: ['marvel'] }, w: { h: ['ufc', 'boxesoon'] } })}/manifest.json`)).map(group);
    assert.deepStrictEqual(groups, [...groups].sort());
    assert.deepStrictEqual([...new Set(groups)], [0, 1, 2, 3, 4, 5, 6]);
    // Link com ordem própria, de antes dos Documentários · Destaques: entra antes da luta.
    const old = homeRows(await json(`/${enc({ l: 'pt', r: ['tmdb:popular', 'epocas', 'luta:destaques'] })}/manifest.json`)).map((c) => c.id);
    assert.deepStrictEqual(old.slice(0, 6), ['tmdbcat-popular', 'tmdbcat-popular', 'especial-epoca', 'especial-epoca', 'docs-destaques', 'fight-destaques']);
  });

  await test('Documentários · Destaques: 10 por dia, filmes e séries, e erro sem cache se o TMDB falhar', async () => {
    const docs = require('../lib/docs-catalogs');
    const realFetch = globalThis.fetch;
    const reply = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
    let calls = 0;
    globalThis.fetch = async (url) => {
      calls++;
      const { pathname, searchParams } = new URL(String(url));
      const tv = /\/tv/.test(pathname);
      if (pathname.includes('/discover/')) {
        assert.strictEqual(searchParams.get('with_genres'), '99');
        return reply({ total_pages: 1, results: Array.from({ length: 20 }, (_, i) => ({ id: (tv ? 980100 : 980000) + i, [tv ? 'name' : 'title']: `Doc ${i}`, [tv ? 'first_air_date' : 'release_date']: '2026-01-02', poster_path: '/p.jpg' })) });
      }
      return reply({ imdb_id: `tt${/(\d+)\/external_ids/.exec(pathname)[1]}` });
    };
    try {
      const ctx = { key: 'teste-docs', language: 'pt-PT', day: '2026-12-20' };
      const a = await docs.highlightMetas(ctx);
      assert.strictEqual(a.length, 10);
      assert.deepStrictEqual([...new Set(a.map((m) => m.type))].sort(), ['movie', 'series']);
      assert.ok(calls <= 45, `${calls} pedidos`);
      const b = await docs.highlightMetas({ ...ctx, day: '2026-12-21' });
      assert.ok(!b.some((m) => a.some((x) => x.id === m.id)), 'muda todos os dias');
      globalThis.fetch = async () => reply({}, 503);
      await assert.rejects(docs.highlightMetas({ ...ctx, language: 'it-IT' }), (e) => e.tmdbUnavailable === true);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  await test('nenhum nome de catálogo diz de onde vêm os dados', async () => {
    const withKey = await json(`/${enc({ l: 'pt', k: 'chave-de-teste' })}/manifest.json`);
    const names = withKey.catalogs.map((c) => c.name).join(' | ');
    assert.ok(/Popular/.test(names) && /Em Tendência/.test(names) && /Por Ano/.test(names));
    assert.ok(!/tmdb|cinemeta|wikidata|imdb/i.test(names), names);
  });

  await test('só a Especial da Época ligada', async () => {
    const m = await json(`/${enc({ l: 'pt', m: ['epocas'], mk: hub.MODULES, e: { p: 'pt' } })}/manifest.json`);
    assert.ok(m.catalogs.every((c) => ['especial-epoca', 'epocas'].includes(c.id)));
    // Catálogos e fichas de filmes e séries, sem streams (só o Desporto de Luta os tem).
    assert.deepStrictEqual(m.resources.map((r) => (typeof r === 'string' ? r : r.name)), ['catalog', 'meta']);
    assert.deepStrictEqual(m.resources[1].idPrefixes, ['tt']);
  });

  await test('catálogo da Especial da Época', async () => {
    const c = manifest.catalogs.find((x) => x.id === 'especial-epoca');
    // Fila do início: 10 títulos do dia; a página seguinte traz o resto.
    const { metas } = await json(catUrl(ALL, c));
    assert.ok(metas.length === 10 && metas.every((m) => m.id.startsWith('tt')));
    const next = await json(catUrl(ALL, c, 'skip=10'));
    assert.ok(next.metas.length > 50 && !next.metas.some((m) => metas.some((x) => x.id === m.id)));
  });

  await test('catálogo de uma saga', async () => {
    const c = manifest.catalogs.find((x) => x.id === 'saga_marvel');
    const genre = c.extra.find((e) => e.name === 'genre').options[0];
    const { metas } = await json(catUrl(ALL, c, `genre=${encodeURIComponent(genre)}`));
    assert.ok(metas.length > 10, `só ${metas.length}`);
  });

  await test('catálogo de wrestling e ficha de um evento', async () => {
    const c = manifest.catalogs.find((x) => x.id === 'fight_wwe_events');
    const genre = (c.extra.find((e) => e.name === 'genre') || { options: [] }).options[0];
    const { metas } = await json(catUrl(ALL, c, genre ? `genre=${encodeURIComponent(genre)}` : ''));
    assert.ok(metas.length > 0);
    const { meta } = await json(`/${ALL}/meta/${metas[0].type}/${encodeURIComponent(metas[0].id)}.json`);
    assert.ok(meta && meta.name);
  });

  await test('boxe: só combates com ID IMDb, numa pasta por ano, com ficha e fontes oficiais', async () => {
    const c = manifest.catalogs.find((x) => x.id === 'fight_boxe_years');
    assert.ok(c, 'catálogo de boxe por ano ligado por defeito');
    const years = c.extra.find((e) => e.name === 'genre').options;
    assert.ok(years.includes('2025') && years.includes('1990'), years.join(','));
    const { metas } = await json(catUrl(ALL, c, 'genre=2025'));
    assert.ok(metas.length >= 3, `só ${metas.length} combates em 2025`);
    assert.ok(metas.every((m) => /^tt\d+$/.test(m.id)), 'todos com ID IMDb');
    assert.ok(metas.every((m) => / vs?\.? | v /i.test(m.name) && !/UFC|BKFC/.test(m.name)));
    assert.ok(metas.every((m) => (m.genres || []).includes('Boxe')));
    const { meta } = await json(`/${ALL}/meta/${metas[0].type}/${encodeURIComponent(metas[0].id)}.json`);
    assert.ok(meta && meta.name === metas[0].name && /Boxe/.test(meta.description));
    const { streams } = await json(`/${ALL}/stream/${metas[0].type}/${encodeURIComponent(metas[0].id)}.json`);
    assert.ok(streams.some((x) => /DAZN/.test(x.name)));
  });

  await test('boxe: Por ano só com combates já realizados, os outros só no Brevemente', async () => {
    const { boxingHeld, boxingSoon } = require('../modules/wrestling/lib/store');
    const now = Date.now();
    const today = new Date(now).toISOString().slice(0, 10);
    const held = boxingHeld(now);
    assert.ok(held.length > 100 && held.every((e) => e.imdb && e.date < today));
    const soon = new Set(boxingSoon(now).map((e) => e.id));
    assert.ok(!held.some((e) => soon.has(e.id)), 'nenhum nos dois');
    // No dia do combate está no Brevemente; no dia seguinte passa para o Por ano.
    const fight = held[0];
    const onDay = Date.parse(`${fight.date}T12:00:00Z`);
    assert.ok(boxingSoon(onDay).some((e) => e.id === fight.id) && !boxingHeld(onDay).some((e) => e.id === fight.id));
    assert.ok(!boxingSoon(onDay + 86400000).some((e) => e.id === fight.id) && boxingHeld(onDay + 86400000).some((e) => e.id === fight.id));
    const c = manifest.catalogs.find((x) => x.id === 'fight_boxe_years');
    const { metas } = await json(catUrl(ALL, c, `genre=${today.slice(0, 4)}`));
    const dates = metas.map((m) => String(m.releaseInfo).split('/').reverse().join('-')).filter((d) => /^\d{4}-/.test(d));
    assert.ok(dates.every((d) => d < today), dates.join());
  });

  await test('boxe: IDs da lista do IMDb só quando é mesmo o combate', async () => {
    const { matchRows } = require('../modules/wrestling/lib/imdbdataset');
    const ev = (id, date, name) => ({ id, date, name });
    const row = (id, title, year, type = 'tvEpisode', genres = 'Sport') => [id, type, title, title, '0', String(year), '\\N', '\\N', genres];
    const { found } = matchRows(
      [ev(1, '2024-05-18', 'Tyson Fury vs. Oleksandr Usyk'), ev(2, '2024-12-21', 'Oleksandr Usyk vs. Tyson Fury II'), ev(3, '1972-11-22', 'Muhammad Ali vs. Bob Foster'), ev(4, '2023-01-28', 'Artur Beterbiev vs. Anthony Yarde'), ev(5, '2020-12-05', 'Errol Spence Jr. vs. Danny Garcia')],
      [
        row('tt1', 'Ring of Fire: Usyk v Fury', 2024, 'tvSpecial'),
        row('tt2', 'Reignited: Usyk v Fury II', 2024, 'tvSpecial'),
        row('tt3', 'Muhammad Ali vs. Mac Foster', 1972),
        row('tt4', 'Artur Beterbiev vs. Anthony Yarde: Final Press Conference', 2023),
        row('tt5', 'Errol Spence Jr. vs. Mikey Garcia', 2019),
      ],
    );
    assert.deepStrictEqual([...found], [[1, 'tt1'], [2, 'tt2']]);
  });

  await test('boxe: Brevemente com os combates do próximo ano, por data', async () => {
    const find = (m) => m.catalogs.find((x) => x.id === 'fight_boxe_soon');
    const c = find(manifest);
    assert.ok(c, 'Brevemente do boxe ligado por defeito');
    const { metas } = await json(catUrl(ALL, c, 'genre=Todos'));
    // Datas da lista guardada: o teste não depende do dia em que corre.
    const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
    const want = require('../modules/wrestling/data/boxing-events.json').filter((e) => e.date >= day(0) && e.date <= day(365));
    const iso = metas.map((m) => m.releaseInfo.split('/').reverse().join('-'));
    assert.ok(want.length > 20 ? metas.length >= 20 : metas.length === want.length, `${metas.length} de ${want.length}`);
    const dated = iso.filter((d) => /^\d{4}-/.test(d));
    assert.deepStrictEqual(dated, [...dated].sort());
    if (metas.length) {
      const last = metas[metas.length - 1];
      const { meta } = await json(`/${ALL}/meta/${last.type}/${encodeURIComponent(last.id)}.json`);
      assert.ok(meta && /Boxe/.test(meta.description), 'ficha também sem ID IMDb');
    }
    // No ecrã inicial mantém a ordem (não roda como as outras filas).
    const home = enc({ l: 'pt', e: { p: 'pt' }, w: { c: ['boxesoon'], h: ['boxesoon'], k: ['boxesoon'] } });
    const row = find(await json(`/${home}/manifest.json`));
    assert.deepStrictEqual((await json(catUrl(home, row))).metas.map((m) => m.id), metas.map((m) => m.id));
  });

  await test('boxe: Top 10 de sempre, pela ordem escolhida', async () => {
    const c = manifest.catalogs.find((x) => x.id === 'fight_top_boxe');
    assert.ok(c, 'Top 10 do boxe ligado por defeito');
    const { metas } = await json(catUrl(ALL, c, 'genre=Todos'));
    assert.strictEqual(metas.length, 10);
    assert.ok(/Ali vs\. Joe Frazier I\b/.test(metas[0].name) && metas[0].name.startsWith('🥇'), metas[0].name);
    assert.ok(metas.every((m) => m.poster && /^tt\d+$/.test(m.id)));
    assert.strictEqual((await json(catUrl(ALL, c, 'genre=Todos&skip=10'))).metas.length, 0);
  });

  await test('Desporto de Luta nas 6 línguas (nomes, filtros, fichas e streams)', async () => {
    const names = { en: 'Boxing · All-time Top 10', es: 'Boxeo · Top 10 histórico', fr: 'Boxe · Top 10 de tous les temps', it: 'Pugilato · Top 10 di sempre', de: 'Boxen · Top 10 aller Zeiten' };
    for (const [l, name] of Object.entries(names)) {
      const cfg = enc({ l, e: { p: 'pt' } });
      const m = await json(`/${cfg}/manifest.json`);
      const top = m.catalogs.find((x) => x.id === 'fight_top_boxe');
      assert.strictEqual(top.name, name, l);
      // O filtro traduzido volta ao módulo em português e devolve os mesmos combates.
      const all = (top.extra || []).find((e) => e.name === 'genre').options[0];
      const { metas } = await json(catUrl(cfg, top, `genre=${encodeURIComponent(all)}`));
      assert.strictEqual(metas.length, 10, l);
      const meta = (await json(`/${cfg}/meta/${encodeURIComponent(top.type)}/${encodeURIComponent(metas[0].id)}.json`)).meta;
      assert.ok(!/Desporto|Boxe\b|de (janeiro|março|dezembro) de/.test(JSON.stringify(meta.genres) + meta.description) || l === 'fr', `${l}: ${meta.description}`);
      const { streams } = await json(`/${cfg}/stream/${encodeURIComponent(top.type)}/${encodeURIComponent(metas[0].id)}.json`);
      assert.ok(streams.length && !streams.some((s) => /Procurar/.test(s.title)), l);
    }
    const en = await json(`/${enc({ l: 'en', e: { p: 'pt' } })}/manifest.json`);
    const wwe = en.catalogs.find((x) => x.id === 'fight_wwe_events');
    assert.ok(wwe.extra[0].options.includes('Weekly Shows'), wwe.extra[0].options.join());
    assert.ok((await json(catUrl(enc({ l: 'en', e: { p: 'pt' } }), wwe, 'genre=Weekly%20Shows'))).metas.length > 0);
  });

  await test('catálogo TMDB com chave errada responde vazio (sem erro)', async () => {
    const cfg = enc({ l: 'pt', k: 'chave-de-teste' });
    const { metas } = await json(`/${cfg}/catalog/movie/tmdbcat-popular.json`);
    assert.ok(Array.isArray(metas));
  });

  await test('catálogo desconhecido dá 404', async () => {
    assert.strictEqual((await get(`/${ALL}/catalog/movie/nao-existe.json`)).status, 404);
  });

  await test('páginas: configurar, calendário, logótipo e validar chave', async () => {
    for (const url of ['/', '/configure', `/${ALL}/configure`, `/${ALL}/calendario`, '/logo.svg']) {
      assert.strictEqual((await get(url)).status, 200, url);
    }
    const v = await json('/validar-chave?k=abc');
    assert.strictEqual(v.ok, false);
  });

  await test('catálogos TMDB com categorias (opcionais) e Por Ano obrigatório', async () => {
    const m = await json(`/${enc({ l: 'pt', k: 'chave-de-teste', m: ['tmdb'] })}/manifest.json`);
    const popular = m.catalogs.find((c) => c.type === 'movie' && c.id === 'tmdbcat-popular');
    const genre = popular.extra.find((e) => e.name === 'genre');
    assert.ok(!genre.isRequired && genre.options.includes('Comédia') && genre.options.includes('Terror'));
    const series = m.catalogs.find((c) => c.type === 'series' && c.id === 'tmdbcat-popular');
    assert.ok(series.extra[0].options.includes('Novela'));
    assert.ok(m.catalogs.find((c) => c.id === 'tmdbcat-ano').extra[0].isRequired);
  });

  await test('separador de luta com o nome na língua escolhida', async () => {
    const pt = await json(`/${enc({ l: 'pt' })}/manifest.json`);
    const en = await json(`/${enc({ l: 'en' })}/manifest.json`);
    assert.ok(pt.types.includes('Desporto de Luta') && !pt.types.includes('Fight'));
    assert.ok(en.types.includes('Combat Sports'));
    const c = en.catalogs.find((x) => x.type === 'Combat Sports');
    const genre = (c.extra.find((e) => e.name === 'genre') || { options: [] }).options[0];
    const { metas } = await json(`/${enc({ l: 'en' })}/catalog/${encodeURIComponent(c.type)}/${c.id}${genre ? `/genre=${encodeURIComponent(genre)}` : ''}.json`);
    assert.ok(metas.length > 0);
  });

  await test('sem configuração, a página abre na língua da app', async () => {
    const html = await new Promise((resolve) => {
      const res = { writeHead(s) { this.s = s; }, end(b) { resolve(String(b)); } };
      hub.requestHandler({ method: 'GET', url: '/configure', headers: { host: 'x', 'accept-language': 'es-ES,es;q=0.9' }, socket: {} }, res);
    });
    assert.ok(html.includes('<html lang="es">'));
  });

  await test('faixa etária: até 6 anos só deixa títulos para essa idade', async () => {
    const pools = require('../data/pools.json');
    const m = await json(`/${enc({ l: 'pt', a: 6, m: ['epocas'], e: { p: 'pt' } })}/manifest.json`);
    const c = m.catalogs.find((x) => x.id === 'especial-epoca' && x.type === 'movie');
    const { metas } = await json(`/${enc({ l: 'pt', a: 6, m: ['epocas'], e: { p: 'pt' } })}/catalog/movie/${c.id}.json`);
    assert.ok(metas.length > 0);
    for (const x of metas) {
      const ages = pools.items[x.id].ag || {};
      const age = ages.PT ?? ages.US;
      // Com classificação: a do país (ou dos EUA). Sem ela: só família/animação, sem terror nem crime.
      if (age !== undefined) assert.ok(age <= 6, `${x.name}: ${age}`);
      else assert.ok(!x.genres.includes('Horror') && !x.genres.includes('Crime'), x.name);
    }
  });

  await test('sem chave do TMDB: sem catálogos e a app pede para configurar', async () => {
    for (const url of ['/manifest.json', `/${raw({ l: 'pt', e: { p: 'pt' } })}/manifest.json`]) {
      const m = await json(url);
      assert.strictEqual(m.catalogs.length, 0, url);
      assert.strictEqual(m.behaviorHints.configurationRequired, true, url);
    }
    assert.strictEqual((await get(`/${raw({ l: 'pt' })}/catalog/movie/especial-epoca.json`)).status, 404);
  });

  await test('fichas: o manifest dá fichas de filmes e séries "tt…"', async () => {
    for (const m of [['epocas'], ['wrestling']]) {
      const man = await json(`/${enc({ l: 'pt', m })}/manifest.json`);
      const meta = man.resources.find((r) => r.name === 'meta');
      assert.ok(meta && meta.idPrefixes.includes('tt') && meta.types.includes('movie') && meta.types.includes('series'), m.join());
    }
  });

  await test('fichas: sem TMDB (chave de teste) usa o Cinemeta; eventos de luta continuam do Wrestling', async () => {
    const cfg = enc({ l: 'pt' });
    const movie = await json(`/${cfg}/meta/movie/tt0099785.json`);
    assert.strictEqual(movie.meta.name, 'Home Alone');
    const series = await json(`/${cfg}/meta/series/tt0903747.json`);
    assert.ok(series.meta.videos.length > 50 && series.meta.videos.some((v) => v.id === 'tt0903747:1:1'));
    const fight = await json(`/${cfg}/meta/movie/tt0417248.json`);
    assert.ok(/WWE/.test(fight.meta.name));
    assert.strictEqual((await get(`/${cfg}/meta/movie/tt0000000999999.json`)).status, 404);
  });

  if (process.env.TMDB_TEST_KEY) {
    await test('fichas do TMDB na língua escolhida (com TMDB_TEST_KEY)', async () => {
      const cfg = enc({ l: 'pt', k: process.env.TMDB_TEST_KEY, e: { p: 'pt' } });
      assert.strictEqual((await json(`/${cfg}/meta/movie/tt0099785.json`)).meta.name, 'Sozinho em Casa');
      const s = (await json(`/${cfg}/meta/series/tt0096697.json`)).meta;
      assert.strictEqual(s.name, 'Os Simpsons');
      assert.ok(s.videos.length > 700);
    });
  }

  await test('catálogos novos: ligados sozinhos em links antigos, respeitados em links novos', async () => {
    const old = await json(`/${enc({ l: 'pt', t: { c: ['popular'] } })}/manifest.json`);
    const ids = old.catalogs.map((c) => c.id);
    assert.ok(ids.includes('tmdbcat-top10') && ids.includes('tmdbcat-novidades') && ids.includes('tmdbcat-popular'));
    assert.ok(!ids.includes('tmdbcat-tendencias'), 'os antigos desmarcados continuam desligados');
    const kinds = require('../lib/tmdb-catalogs').KINDS;
    const fresh = await json(`/${enc({ l: 'pt', t: { c: ['top10'], k: kinds } })}/manifest.json`);
    // A pesquisa está sempre ligada (não é um catálogo que se escolhe).
    assert.deepStrictEqual([...new Set(fresh.catalogs.filter((c) => c.id.startsWith('tmdbcat-') && c.id !== 'tmdbcat-pesquisa').map((c) => c.id))], ['tmdbcat-top10']);
  });

  await test('Sagas com nomes e posters do TMDB', async () => {
    const cfg = enc({ l: 'pt' });
    const { metas } = await json(`/${cfg}/catalog/${encodeURIComponent('Sagas e Coleções')}/saga_harry-potter.json`);
    assert.strictEqual(metas[0].name, 'Harry Potter e a Pedra Filosofal');
    assert.ok(metas[0].poster.startsWith('https://image.tmdb.org/'));
  });

  await test('"Todos os géneros": catálogos de filtro obrigatório não vêm vazios', async () => {
    const cfg = enc({ l: 'pt', e: { p: 'pt' } });
    const count = async (type, id, extra) =>
      (await json(`/${cfg}/catalog/${encodeURIComponent(type)}/${id}${extra ? `/${extra}` : ''}.json`)).metas.length;
    assert.strictEqual(await count('movie', 'epocas'), 100, 'Épocas Sazonais (filmes)');
    assert.ok((await count('series', 'epocas')) > 10, 'Épocas Sazonais (séries)');
    assert.ok((await count('movie', 'epocas', 'skip=100')) > 0, 'Épocas Sazonais, 2.ª página');
    assert.strictEqual(await count('Animações – Sagas e Coleções', 'saga_anim-dc'), 16, 'DC animação: a saga inteira');
    assert.strictEqual(await count('Sagas e Coleções', 'saga_marvel'), 100, 'Marvel: 1.ª página');
    assert.ok((await count('Sagas e Coleções', 'saga_marvel', 'skip=100')) > 0, 'Marvel: 2.ª página');
  });

  await test('Top 10 do Desporto de Luta não se repete nas páginas seguintes', async () => {
    const cfg = enc({ l: 'pt' });
    const page = async (skip) =>
      (await json(`/${cfg}/catalog/${encodeURIComponent('Desporto de Luta')}/fight_top_wwe/genre=Todos${skip ? `&skip=${skip}` : ''}.json`)).metas.length;
    assert.strictEqual(await page(0), 10);
    assert.strictEqual(await page(10), 0);
  });

  await test('"Todos" em primeiro lugar no filtro das Sagas e do Desporto de Luta', async () => {
    for (const l of ['pt', 'en']) {
      const m = await json(`/${enc({ l })}/manifest.json`);
      const late = m.catalogs.filter((c) => {
        const g = (c.extra || []).find((e) => e.name === 'genre');
        return g && g.options.some((o) => /^(Todos|All)$/.test(o)) && !/^(Todos|All)$/.test(g.options[0]);
      });
      assert.deepStrictEqual(late.map((c) => c.name), [], l);
    }
  });

  await test('Desporto de Luta: só os marcados vão para o ecrã inicial (nos dois modos)', async () => {
    for (const layout of ['fight', 'classic']) {
      const none = await json(`/${enc({ l: 'pt', m: ['wrestling'], w: { l: layout } })}/manifest.json`);
      // Só a fila de Destaques (que se liga à parte).
      assert.deepStrictEqual(none.catalogs.filter((c) => !c.extra.some((e) => e.isRequired)).map((c) => c.id), ['docs-destaques', 'fight-destaques'], `${layout}: nenhum no início`);
      const cfg = enc({ l: 'pt', m: ['wrestling'], w: { l: layout, h: ['wwe', 'wweano'] } });
      const some = await json(`/${cfg}/manifest.json`);
      const home = some.catalogs.filter((c) => !c.extra.some((e) => e.isRequired) && !/^(fight|docs)-destaques$/.test(c.id));
      assert.strictEqual(home.length, 2, `${layout}: 2 no início`);
      for (const c of home) {
        const { metas } = await json(`/${cfg}/catalog/${encodeURIComponent(c.type)}/${c.id}.json`);
        assert.ok(metas.length > 0, `${layout}: ${c.name} sem género`);
      }
      const notHome = some.catalogs.find((c) => c.id.endsWith('wwe_recent'));
      const g = notHome.extra.find((e) => e.name === 'genre');
      assert.ok(g.isRequired && g.options[0] === 'Todos', `${layout}: fora do início com "Todos" em primeiro`);
      const { metas } = await json(`/${cfg}/catalog/${encodeURIComponent(notHome.type)}/${notHome.id}/genre=Todos.json`);
      assert.ok(Array.isArray(metas), `${layout}: "Todos" responde`);
    }
  });

  await test('Documentários: separador próprio com filmes e séries, "Todos os géneros" em primeiro', async () => {
    const m = await json(`/${enc({ l: 'pt' })}/manifest.json`);
    const docs = m.catalogs.filter((c) => c.type === 'Documentários');
    assert.deepStrictEqual(docs.map((c) => c.id).sort(), ['docs-destaques', 'docs-filmes', 'docs-series']);
    for (const c of docs.filter((x) => x.id !== 'docs-destaques')) {
      const g = c.extra.find((e) => e.name === 'genre');
      assert.ok(g.isRequired && g.options[0] === 'Todos os géneros', c.id);
      assert.ok(g.options.includes('2.ª Guerra Mundial') && g.options.includes('Guerra do Vietname'), c.id);
    }
    assert.deepStrictEqual(homeRows(m).filter((c) => c.type === 'Documentários').map((c) => c.name), ['Documentários · Destaques'], 'só os Destaques no início');
    const noRow = await json(`/${enc({ l: 'pt', dd: 0 })}/manifest.json`);
    assert.ok(!homeRows(noRow).some((c) => c.type === 'Documentários') && noRow.catalogs.some((c) => c.id === 'docs-filmes'));
    const en = await json(`/${enc({ l: 'en' })}/manifest.json`);
    assert.ok(en.catalogs.some((c) => c.type === 'Documentaries' && c.extra[0].options[0] === 'All genres'));
    const off = await json(`/${enc({ l: 'pt', m: ['tmdb'], mk: ['epocas', 'tmdb', 'sagas', 'wrestling', 'docs'] })}/manifest.json`);
    assert.ok(!off.catalogs.some((c) => c.type === 'Documentários'), 'desligado quando desmarcado');
    const old = await json(`/${enc({ l: 'pt', m: ['tmdb'] })}/manifest.json`);
    assert.ok(old.catalogs.some((c) => c.type === 'Documentários'), 'ligado sozinho em links antigos');
    const { metas } = await json(`/${enc({ l: 'pt' })}/catalog/${encodeURIComponent('Documentários')}/docs-filmes/genre=${encodeURIComponent('Todos os géneros')}.json`);
    assert.ok(Array.isArray(metas));
  });

  await test('Ordem dos separadores no Descobrir (dt) sem mexer no ecrã inicial', async () => {
    const tabs = (m) => [...new Set(m.catalogs.map((c) => c.type))];
    const def = await json(`/${enc({ l: 'pt' })}/manifest.json`);
    assert.deepStrictEqual(tabs(def).slice(0, 2), ['movie', 'series']);
    assert.strictEqual(def.catalogs[0].id, 'tmdbcat-completo');
    const cfg = enc({ l: 'pt', dt: ['docs', 'fight', 'sagas'] });
    const m = await json(`/${cfg}/manifest.json`);
    assert.deepStrictEqual(tabs(m).slice(0, 4), ['Documentários', 'Desporto de Luta', 'Sagas e Coleções', 'movie']);
    assert.deepStrictEqual(homeRows(m).map((c) => c.id), homeRows(def).map((c) => c.id));
    const bad = await json(`/${enc({ l: 'pt', dt: ['xpto', 'series'] })}/manifest.json`);
    assert.strictEqual(tabs(bad)[0], 'series');
  });

  await test('faixa etária: Desporto de Luta sem UFC nem boxe até 12 e escondido até 6', async () => {
    const ids = async (a) => (await json(`/${enc({ l: 'pt', a })}/manifest.json`)).catalogs.map((c) => c.id);
    const all = await ids(0);
    assert.ok(all.some((id) => /ufc/.test(id)));
    const twelve = await ids(12);
    assert.ok(all.some((id) => /boxe/.test(id)));
    assert.ok(twelve.some((id) => id.startsWith('fight_')) && !twelve.some((id) => /ufc|boxe/.test(id)));
    const six = await ids(6);
    assert.ok(!six.some((id) => id.startsWith('fight')), 'sem luta até 6');
  });

  await test('Sagas traduzidas em espanhol e alemão (e o pedido ao módulo continua a funcionar)', async () => {
    for (const [l, type, all, movies] of [['es', 'Sagas y Colecciones', 'Todos', 'Películas'], ['de', 'Sagas & Sammlungen', 'Alle', 'Filme']]) {
      const cfg = enc({ l });
      const m = await json(`/${cfg}/manifest.json`);
      const c = m.catalogs.find((x) => x.id === 'saga_marvel');
      assert.strictEqual(c.type, type, l);
      const g = c.extra.find((e) => e.name === 'genre');
      assert.strictEqual(g.options[0], all, l);
      assert.ok(g.options.includes(movies), l);
      const { metas } = await json(`/${cfg}/catalog/${encodeURIComponent(type)}/saga_marvel/genre=${encodeURIComponent(movies)}.json`);
      assert.ok(metas.length > 0, `${l}: vista traduzida responde`);
    }
  });

  await test('Documentários só no seu separador: sem a categoria "Documentário" nos Filmes e Séries', async () => {
    const opts = (m) => m.catalogs.filter((c) => c.id === 'tmdbcat-popular' || c.id === 'tmdbcat-completo').flatMap((c) => c.extra.find((e) => e.name === 'genre').options);
    const withDocs = await json(`/${enc({ l: 'pt' })}/manifest.json`);
    assert.ok(!opts(withDocs).includes('Documentário'));
    const docsOff = await json(`/${enc({ l: 'pt', m: ['tmdb'], mk: hub.MODULES })}/manifest.json`);
    assert.ok(opts(docsOff).includes('Documentário'), 'sem o separador, a categoria volta');
    const docs = withDocs.catalogs.find((c) => c.id === 'docs-series');
    assert.ok(docs.extra[0].options.includes('Serviços de Emergência'));
  });

  await test('faixa etária: temas dos Documentários e títulos das Sagas', async () => {
    const topics = async (a) => (await json(`/${enc({ l: 'pt', a })}/manifest.json`)).catalogs.find((c) => c.id === 'docs-filmes').extra[0].options;
    assert.ok((await topics(0)).includes('Crime Real'));
    const twelve = await topics(12);
    assert.ok(!twelve.includes('Crime Real') && !twelve.includes('Serviços de Emergência') && twelve.includes('2.ª Guerra Mundial'));
    const six = await topics(6);
    assert.deepStrictEqual(six.slice(1), ['Espaço e Universo', 'Natureza e Animais', 'Dinossauros', 'Ciência e Tecnologia', 'Aviação', 'Arte']);
    const marvel = async (a) => {
      const cfg = enc({ l: 'pt', a, e: { p: 'pt' } });
      const first = (await json(`/${cfg}/catalog/${encodeURIComponent('Sagas e Coleções')}/saga_marvel/genre=Todos.json`)).metas;
      const next = (await json(`/${cfg}/catalog/${encodeURIComponent('Sagas e Coleções')}/saga_marvel/genre=Todos&skip=${first.length}.json`)).metas;
      return [...first, ...next];
    };
    const all = await marvel(0);
    const kids = await marvel(12);
    assert.ok(kids.length > 0 && kids.length < all.length, 'até 12 tira alguns');
    assert.strictEqual(new Set(kids.map((m) => m.id)).size, kids.length, 'sem repetidos');
  });

  await test('Documentários › Séries › Serviços de Emergência: Live PD, bombeiros e hospitais (e o nome antigo ainda funciona)', async () => {
    const url = (skip) => `/${enc({ l: 'pt' })}/catalog/${encodeURIComponent('Documentários')}/docs-series/genre=${encodeURIComponent('Serviços de Emergência')}${skip ? `&skip=${skip}` : ''}.json`;
    const all = [];
    for (let skip = 0; skip < 1000; ) {
      const { metas } = await json(url(skip));
      if (!metas.length) break;
      all.push(...metas);
      skip += metas.length;
    }
    const ids = new Set(all.map((m) => m.id));
    assert.strictEqual(ids.size, all.length, 'sem repetidos');
    assert.ok(ids.has('tt6225166'), 'Live PD');
    assert.ok(all.length >= 100, `${all.length} séries`);
    // O nome antigo (links e apps com o manifest antigo) dá a mesma lista.
    const old = await json(`/${enc({ l: 'pt' })}/catalog/${encodeURIComponent('Documentários')}/docs-series/genre=${encodeURIComponent('Polícia e Patrulhas')}.json`);
    assert.deepStrictEqual(old.metas.map((m) => m.id), all.slice(0, old.metas.length).map((m) => m.id));
  });

  await test('Brevemente: filmes e séries, com categorias', async () => {
    const m = await json(`/${enc({ l: 'pt' })}/manifest.json`);
    const full = await json(`/${enc({ l: 'pt', t: { c: ['brevemente'] } })}/manifest.json`);
    const soon = full.catalogs.filter((c) => c.id === 'tmdbcat-brevemente');
    assert.deepStrictEqual(soon.map((c) => c.type).sort(), ['movie', 'series']);
    assert.ok(soon.every((c) => c.name === 'Brevemente' && c.extra.some((e) => e.name === 'genre')));
    assert.ok(m.catalogs.length > 0);
  });

  await test('Top 10: só filmes e séries já lançados, numerados e pela ordem do dia', async () => {
    const { catalogMetas } = require('../lib/tmdb-catalogs');
    const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
    // [id, estreia, saída em casa (ou null), fica no Top 10?]
    const movies = [[1, day(-5), null, false], [2, day(-60), day(-3), true], [3, day(-50), day(2), false], [4, day(0), day(0), true], [5, day(9), null, false], [6, '2001-07-20', null, true]];
    const shows = [[11, day(5), false], [12, day(-1), true], [13, '', false], [14, '2015-01-01', true]];
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      const { pathname } = new URL(String(url));
      const reply = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } });
      if (pathname.endsWith('/trending/movie/day')) return reply({ total_pages: 1, results: movies.map(([id, d]) => ({ id: 990000 + id, title: `Filme ${id}`, release_date: d, poster_path: '/p.jpg', genre_ids: [] })) });
      if (pathname.endsWith('/trending/tv/day')) return reply({ total_pages: 1, results: shows.map(([id, d]) => ({ id: 990000 + id, name: `Série ${id}`, first_air_date: d, poster_path: '/p.jpg', genre_ids: [] })) });
      const id = Number((/(?:movie|tv)\/(\d+)/.exec(pathname) || [])[1]);
      const movie = movies.find((m) => 990000 + m[0] === id);
      const imdb_id = `tt${id}`;
      const dates = movie ? [{ type: 3, release_date: `${movie[1]}T00:00:00.000Z` }, ...(movie[2] ? [{ type: 4, release_date: `${movie[2]}T00:00:00.000Z` }] : [])] : [];
      return reply({ id, imdb_id, external_ids: { imdb_id }, release_dates: { results: [{ iso_3166_1: 'US', release_dates: dates }] } });
    };
    try {
      const ctx = { key: 'teste-top10', language: 'pt-PT', region: 'PT' };
      const names = async (type) => (await catalogMetas('tmdbcat-top10', type, {}, ctx)).map((m) => m.name);
      assert.deepStrictEqual(await names('movie'), ['🥇 Filme 2', '🥈 Filme 4', '🥉 Filme 6']);
      assert.deepStrictEqual(await names('series'), ['🥇 Série 12', '🥈 Série 14']);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  await test('TMDB em baixo: erro temporário sem cache (não uma lista vazia, que a app dava por acabada)', async () => {
    const realFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = async (url, opts) => {
      if (!String(url).includes('api.themoviedb.org')) return realFetch(url, opts);
      calls++;
      return new Response('{}', { status: 503 });
    };
    try {
      const r = await get(`/${enc({ l: 'pt' })}/catalog/${encodeURIComponent('Documentários')}/docs-series/genre=${encodeURIComponent('Todos os géneros')}&skip=40.json`);
      assert.strictEqual(r.status, 503, String(r.body));
      assert.ok(!/max-age/.test(r.headers['Cache-Control']), 'sem cache');
      assert.ok(calls >= 3, 'tentou de novo');
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  console.log(failed ? `\n${failed} teste(s) falharam.` : '\nTudo ok.');
  process.exit(failed ? 1 : 0);
})();
