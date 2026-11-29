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
const enc = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const catUrl = (cfg, c, extra) =>
  `/${cfg}/catalog/${encodeURIComponent(c.type)}/${encodeURIComponent(c.id)}${extra ? `/${extra}` : ''}.json`;

(async () => {
  console.log('Addon central');
  const ALL = enc({ l: 'pt', e: { p: 'pt' } });
  let manifest;

  await test('manifest com todos os módulos (sem chave: sem catálogos TMDB)', async () => {
    manifest = await json(`/${ALL}/manifest.json`);
    const ids = manifest.catalogs.map((c) => c.id);
    assert.ok(ids.includes('especial-epoca'));
    assert.ok(ids.some((id) => id.startsWith('saga_')));
    assert.ok(ids.some((id) => id.startsWith('fight_')));
    assert.ok(!ids.some((id) => id.startsWith('tmdbcat-')));
    assert.ok(manifest.resources.some((r) => r.name === 'meta'));
    assert.strictEqual(manifest.catalogs[0].id, 'especial-epoca');
  });

  await test('nenhum nome de catálogo diz de onde vêm os dados', async () => {
    const withKey = await json(`/${enc({ l: 'pt', k: 'chave-de-teste' })}/manifest.json`);
    const names = withKey.catalogs.map((c) => c.name).join(' | ');
    assert.ok(/Popular/.test(names) && /Em Tendência/.test(names) && /Por Ano/.test(names));
    assert.ok(!/tmdb|cinemeta|wikidata|imdb/i.test(names), names);
  });

  await test('só a Especial da Época ligada', async () => {
    const m = await json(`/${enc({ l: 'pt', m: ['epocas'], e: { p: 'pt' } })}/manifest.json`);
    assert.ok(m.catalogs.every((c) => ['especial-epoca', 'epocas'].includes(c.id)));
    assert.deepStrictEqual(m.resources, ['catalog']);
  });

  await test('catálogo da Especial da Época', async () => {
    const c = manifest.catalogs.find((x) => x.id === 'especial-epoca');
    const { metas } = await json(catUrl(ALL, c));
    assert.ok(metas.length > 50 && metas.every((m) => m.id.startsWith('tt')));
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

  await test('sem configuração, a língua é a da app', async () => {
    const r = await new Promise((resolve) => {
      const res = { writeHead(s) { this.s = s; }, end(b) { resolve(JSON.parse(b)); } };
      hub.requestHandler({ method: 'GET', url: '/manifest.json', headers: { host: 'x', 'accept-language': 'es-ES,es;q=0.9' }, socket: {} }, res);
    });
    assert.ok(r.types.includes('Deportes de Combate'));
  });

  await test('faixa etária: até 6 anos só deixa títulos infantis', async () => {
    const m = await json(`/${enc({ l: 'pt', a: 6, m: ['epocas'], e: { p: 'pt' } })}/manifest.json`);
    const c = m.catalogs.find((x) => x.id === 'especial-epoca' && x.type === 'movie');
    const { metas } = await json(`/${enc({ l: 'pt', a: 6, m: ['epocas'], e: { p: 'pt' } })}/catalog/movie/${c.id}.json`);
    assert.ok(metas.length > 0);
    assert.ok(metas.every((x) => !x.genres.includes('Horror') && !x.genres.includes('Crime')));
  });

  await test('sem configuração também funciona', async () => {
    const m = await json('/manifest.json');
    assert.ok(m.catalogs.length > 10);
  });

  console.log(failed ? `\n${failed} teste(s) falharam.` : '\nTudo ok.');
  process.exit(failed ? 1 : 0);
})();
