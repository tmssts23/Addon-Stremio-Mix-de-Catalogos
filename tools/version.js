// Número de versão automático do Mix de Catálogos.
//
// Calcula uma impressão digital (hash) do código do addon (hub, página de configuração, módulos,
// listas de épocas e países). Se mudou desde a última vez, sobe a versão (2.2.0 -> 2.2.1) e guarda-a
// em version.json, que o manifest usa. Corre sozinho antes de `npm start`, `npm test`, do deploy no
// Cloudflare e na atualização diária do GitHub.
//
// Os dados que mudam todos os dias (títulos, eventos) não contam: não mudam o addon em si.
//
// Uso: npm run versao  ou  node tools/version.js   (sobe o último número se o código mudou)
//      node tools/version.js --minor    (sobe o do meio, para novidades maiores)
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'version.json');
const CODE = ['hub.js', 'index.js', 'server.js', 'worker.mjs', 'lib', 'data/countries.js', 'data/seasons.js', 'data/sources.js', 'modules/sagas/index.js', 'modules/sagas/lib', 'modules/wrestling/index.js', 'modules/wrestling/lib', 'modules/wrestling/public'];

function files(rel) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) return [];
  if (fs.statSync(full).isFile()) return [rel];
  return fs
    .readdirSync(full)
    .sort()
    .flatMap((name) => files(path.join(rel, name)));
}

function fingerprint() {
  const hash = crypto.createHash('sha256');
  for (const rel of CODE.flatMap(files)) {
    hash.update(rel.split(path.sep).join('/'));
    // Sem diferenças de fim de linha entre Windows e o GitHub.
    hash.update(fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n'));
  }
  return hash.digest('hex').slice(0, 16);
}

function bump(version, part) {
  const [major, minor, patch] = String(version).split('.').map((n) => Number(n) || 0);
  return part === 'minor' ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`;
}

function run() {
  const current = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { version: '2.1.0', hash: '' };
  const hash = fingerprint();
  const minor = process.argv.includes('--minor');
  if (hash === current.hash && !minor) {
    console.log(`[versão] ${current.version} (sem mudanças no código)`);
    return current.version;
  }
  const version = bump(current.version, minor ? 'minor' : 'patch');
  try {
    fs.writeFileSync(FILE, `${JSON.stringify({ version, hash }, null, 2)}\n`);
    // A versão do package.json acompanha.
    const pkgFile = path.join(ROOT, 'package.json');
    const pkg = fs.readFileSync(pkgFile, 'utf8');
    fs.writeFileSync(pkgFile, pkg.replace(/("version":\s*")[^"]*(")/, `$1${version}$2`));
  } catch (err) {
    // Servidor só de leitura: fica a versão que já lá está, e o addon arranca na mesma.
    console.log(`[versão] não foi possível gravar (${err.code || err.message}); fica ${current.version}`);
    return current.version;
  }
  console.log(`[versão] ${current.version} -> ${version}`);
  return version;
}

if (require.main === module) run();
module.exports = { fingerprint, bump, run };
