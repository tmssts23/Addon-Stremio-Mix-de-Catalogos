// Ficheiros de dados que se recarregam sozinhos quando a atualização os grava (servidor Node).
//
// Sem isto, um servidor ligado continuava com as listas do dia em que arrancou até ser reiniciado.
// Vê a data do ficheiro de minuto a minuto e, se mudou, lê-o outra vez.
//
// No Cloudflare Workers os dados vão dentro do addon publicado: lá, cada atualização diária volta a
// publicar o addon (ver .github/workflows/update-catalogs.yml), e esta verificação não corre.
const CHECK_EVERY = 60 * 1000;
const ON_WORKERS = typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';
const ON_NODE = !ON_WORKERS && typeof process !== 'undefined' && Boolean(process.versions && process.versions.node);

// file: caminho absoluto; initial: o conteúdo já lido com require (ou o valor por defeito);
// onChange(novoConteúdo) é chamado sempre que o ficheiro muda.
function watchJson(file, onChange) {
  if (!ON_NODE) return;
  let fs;
  try {
    fs = require('fs');
  } catch {
    return;
  }
  let last = 0;
  try {
    last = fs.statSync(file).mtimeMs;
  } catch {
    last = 0;
  }
  const timer = setInterval(() => {
    try {
      const now = fs.statSync(file).mtimeMs;
      if (now === last) return;
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      last = now;
      onChange(data);
      console.log(`[dados] ${file.split(/[\\/]/).slice(-2).join('/')} recarregado`);
    } catch {
      // Ficheiro a meio de ser gravado ou inválido: tenta no minuto seguinte.
    }
  }, CHECK_EVERY);
  if (timer && timer.unref) timer.unref();
}

// Vários ficheiros: chama onChange() uma vez quando algum deles muda (ex.: os dados de um módulo).
function watchFiles(files, onChange) {
  if (!ON_NODE) return;
  let fs;
  try {
    fs = require('fs');
  } catch {
    return;
  }
  const stamp = () =>
    files
      .map((f) => {
        try {
          return fs.statSync(f).mtimeMs;
        } catch {
          return 0;
        }
      })
      .join('|');
  let last = stamp();
  const timer = setInterval(() => {
    const now = stamp();
    if (now === last) return;
    last = now;
    try {
      onChange();
    } catch (err) {
      console.error(`[dados] erro ao recarregar: ${err && err.message}`);
    }
  }, CHECK_EVERY);
  if (timer && timer.unref) timer.unref();
}

// Volta a carregar um módulo do disco (e tudo o que está dentro da sua pasta), com os dados novos.
function reloadModule(dir, entry) {
  const prefix = require('path').resolve(dir);
  for (const key of Object.keys(require.cache)) if (key.startsWith(prefix)) delete require.cache[key];
  return require(require('path').join(prefix, entry || ''));
}

module.exports = { active: ON_NODE && typeof __dirname !== 'undefined', watchJson, watchFiles, reloadModule };
