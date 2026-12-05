// Testes rápidos: datas das épocas e respostas do addon. Uso: npm test
process.env.QUIET = '1';
const assert = require('assert');
const { easter, nthWeekday, utc } = require('../lib/dates');
const engine = require('../lib/engine');
const { requestHandler } = require('../index');

const iso = (d) => d.toISOString().slice(0, 10);
let failed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`  ok  ${name}`);
  } catch (err) {
    failed++;
    console.log(`  ERRO ${name}\n       ${err.message}`);
  }
}

// Data fixa para os testes (meio-dia UTC, longe da mudança de dia em qualquer fuso).
const at = (text) => new Date(`${text}T12:00:00Z`);
const active = (country, text) => engine.activeSeasons({ country, off: [] }, at(text));

console.log('Datas');
test('Páscoa 2026 = 5 abr, 2027 = 28 mar', () => {
  assert.strictEqual(iso(easter(2026)), '2026-04-05');
  assert.strictEqual(iso(easter(2027)), '2027-03-28');
});
test('Thanksgiving 2026 = 26 nov', () => assert.strictEqual(iso(nthWeekday(2026, 11, 4, 4)), '2026-11-26'));
test('Último domingo de maio 2026 = 31 mai', () => assert.strictEqual(iso(nthWeekday(2026, 5, 0, -1)), '2026-05-31'));
test('Portugal, 29 nov: Natal', () => assert.strictEqual(active('pt', '2026-11-29')[0], 'natal'));
test('EUA, 25 nov: Thanksgiving à frente do Natal', () => assert.deepStrictEqual(active('us', '2026-11-25').slice(0, 2), ['thanksgiving', 'natal']));
test('Alemanha, 28 nov: ainda não é Advento; 29 nov: já é', () => {
  assert.ok(!active('de', '2026-11-28').includes('natal'));
  assert.strictEqual(active('de', '2026-11-29')[0], 'natal');
});
test('Alemanha, 5 dez: Nikolaus à frente do Natal', () => assert.deepStrictEqual(active('de', '2026-12-05').slice(0, 2), ['nikolaus', 'natal']));
test('Ano Novo atravessa o ano (Portugal, 2 jan)', () => assert.ok(active('pt', '2027-01-02').includes('ano-novo')));
test('Brasil, 10 jun: Dia dos Namorados', () => assert.strictEqual(active('br', '2026-06-10')[0], 'namorados'));
test('Portugal, 10 jun: sem época (não há Santos Populares nem Dia dos Namorados)', () => {
  assert.deepStrictEqual(active('pt', '2026-06-10'), []);
});
test('México, 1 nov: Día de Muertos', () => assert.strictEqual(active('mx', '2026-11-01')[0], 'dia-muertos'));
test('Páscoa 2026 em Portugal (3 abr)', () => assert.strictEqual(active('pt', '2026-04-03')[0], 'pascoa'));
test('Sexta-feira 13 (13 fev 2026) à frente de tudo', () => {
  assert.strictEqual(utc(2026, 2, 13).getUTCDay(), 5);
  assert.strictEqual(active('pt', '2026-02-13')[0], 'sexta-13');
});
test('Oktoberfest 2026 inclui 1 out', () => assert.ok(active('de', '2026-10-01').includes('oktoberfest')));
test('Épocas desligadas não aparecem', () => {
  assert.ok(!engine.activeSeasons({ country: 'pt', off: ['natal'] }, at('2026-12-10')).includes('natal'));
});

// ---- Pedidos HTTP (sem servidor) ----
function get(url, headers = {}) {
  let out;
  const res = {
    writeHead(status, h) {
      out = { status, headers: h };
    },
    end(body) {
      out.body = body;
    },
  };
  requestHandler({ method: 'GET', url, headers: { host: 'localhost:7020', ...headers } }, res);
  return out;
}
const json = (url) => {
  const r = get(url);
  assert.strictEqual(r.status, 200, `${url} -> ${r.status}`);
  return JSON.parse(r.body);
};

const CFG = encodeURIComponent('pais=pt|lingua=pt');
console.log('\nÉpoca vizinha');
test('Época sem séries passa para a vizinha (só nas séries)', () => {
  const config = { country: 'pt', off: ['dia-pai'], age: 0, order: 'rec' };
  const now = at('2026-03-14');
  assert.deepStrictEqual(engine.activeSeasons(config, now), ['premios']);
  assert.deepStrictEqual(engine.currentSeasons(config, 'movie', now), ['premios']);
  if (!engine.hasContent('premios', 'series', config)) {
    const series = engine.currentSeasons(config, 'series', now);
    assert.strictEqual(series.length, 1);
    assert.notStrictEqual(series[0], 'premios');
  }
});
test('Sem época ativa fica vazia (Em Destaque)', () => {
  assert.deepStrictEqual(engine.currentSeasons({ country: 'pt', off: [], age: 0, order: 'rec' }, 'movie', at('2026-06-10')), []);
});

console.log('\nAddon (data de hoje)');
test('manifest só com catálogos', () => {
  const m = json(`/${CFG}/manifest.json`);
  assert.deepStrictEqual(m.resources, ['catalog']);
  assert.strictEqual(m.catalogs[0].name, 'Especial da Época');
  assert.strictEqual(m.catalogs[0].extra[0].isRequired, false);
  assert.ok(m.catalogs[2].extra[0].options.length > 5);
  assert.ok(!m.catalogs[2].extra[0].options.some((o) => o.includes('Santos Populares')));
});
test('Especial da Época (filmes): 10 do dia na 1.ª página, o resto nas seguintes, sem repetidos', () => {
  const page = (skip) => json(`/${CFG}/catalog/movie/especial-epoca${skip ? `/skip=${skip}` : ''}.json`).metas;
  const p0 = page(0);
  const p1 = page(10);
  const p2 = page(100);
  assert.strictEqual(p0.length, 10);
  assert.strictEqual(p1.length, 90);
  assert.ok(p2.length > 0);
  const ids = [...p0, ...p1, ...p2].map((m) => m.id);
  assert.strictEqual(new Set(ids).size, ids.length, 'repetidos');
  assert.ok(ids.every((id) => id.startsWith('tt')));
});

test('Rotação: muda de um dia para o outro e nunca repete o dia anterior', () => {
  const { dailyPick } = require('../lib/rotation');
  const ids = Array.from({ length: 100 }, (_, i) => `tt${i}`);
  let prev = null;
  for (let d = 0; d < 60; d++) {
    const day = new Date(Date.UTC(2026, 11, 1) + d * 86400000).toISOString().slice(0, 10);
    const pick = dailyPick(ids, 'teste', day);
    assert.strictEqual(new Set(pick).size, 10);
    assert.deepStrictEqual(dailyPick(ids, 'teste', day), pick, 'igual durante o dia');
    if (prev) assert.ok(!pick.some((id) => prev.includes(id)), `repetiu em ${day}`);
    prev = pick;
  }
});
test('Especial da Época (séries)', () => {
  const { metas } = json(`/${CFG}/catalog/series/especial-epoca.json`);
  assert.ok(metas.length >= 10 && metas.every((m) => m.id.startsWith('tt')), `só ${metas.length}`);
});
test('Filtro de género "Comédia" só mostra comédias (ou junta o resto se forem poucas)', () => {
  const { metas } = json(`/${CFG}/catalog/movie/especial-epoca/genre=${encodeURIComponent('Comédia')}.json`);
  assert.ok(metas.length > 0 && metas[0].genres.includes('Comedy'));
});
test('Até 12 anos: classificação do país até 12 (ou, sem ela, sem terror)', () => {
  const pools = require('../data/pools.json');
  const cfg = encodeURIComponent('pais=pt|lingua=pt|idade=12');
  const { metas } = json(`/${cfg}/catalog/movie/especial-epoca.json`);
  assert.ok(metas.length > 0);
  for (const m of metas) {
    const ages = pools.items[m.id].ag || {};
    const age = ages.PT ?? ages.US;
    if (age !== undefined) assert.ok(age <= 12, `${m.name}: ${age}`);
    else assert.ok(!m.genres.includes('Horror'), `${m.name}: terror sem classificação`);
  }
});
test('Épocas Sazonais: Halloween', () => {
  const label = encodeURIComponent('🎃 Halloween');
  const { metas } = json(`/${CFG}/catalog/movie/epocas/genre=${label}.json`);
  assert.ok(metas.length > 50);
});
test('Ordens diferentes dão listas diferentes', () => {
  const first = (ordem) => json(`/${encodeURIComponent(`pais=pt|lingua=pt|ordem=${ordem}`)}/catalog/movie/especial-epoca.json`).metas[0].id;
  assert.notStrictEqual(first('recent'), first('classic'));
});
test('Paginação (skip=100)', () => {
  const { metas } = json(`/${CFG}/catalog/movie/especial-epoca/skip=100.json`);
  assert.ok(metas.length > 0);
});
test('Cartaz removido', () => {
  assert.strictEqual(get(`/${CFG}/meta/movie/${encodeURIComponent('epoca:natal')}.json`).status, 404);
});
test('Páginas: configurar, calendário e logótipo', () => {
  for (const url of ['/configure', `/${CFG}/configure`, `/${CFG}/calendario`, '/logo.svg']) {
    assert.strictEqual(get(url).status, 200, url);
  }
});
test('Todos os países e línguas respondem', () => {
  for (const country of Object.keys(engine.COUNTRIES)) {
    for (const lang of ['pt', 'en', 'es', 'fr', 'it', 'de']) {
      const cfg = encodeURIComponent(`pais=${country}|lingua=${lang}`);
      json(`/${cfg}/manifest.json`);
      json(`/${cfg}/catalog/movie/especial-epoca.json`);
    }
  }
});

console.log(failed ? `\n${failed} teste(s) falharam.` : '\nTudo ok.');
process.exit(failed ? 1 : 0);
