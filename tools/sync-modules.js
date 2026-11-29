// Copia os addons Sagas e Coleções e Wrestling-UFC das suas pastas para modules/, onde o addon
// central (hub.js) os usa. Corre depois de mudares alguma coisa nesses addons:
//   npm run sync
// As pastas de origem podem mudar-se com as variáveis SAGAS_DIR e WRESTLING_DIR.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DESKTOP = path.join(ROOT, '..');
const MODULES = [
  {
    name: 'sagas',
    from: process.env.SAGAS_DIR || path.join(DESKTOP, 'Addon Stremio Sagas e Colecoes'),
    copy: ['index.js', 'lib', 'data'],
  },
  {
    name: 'wrestling',
    from: process.env.WRESTLING_DIR || path.join(DESKTOP, 'Addon-Stremio-Wrestling-UFC-GitHub'),
    copy: ['index.js', 'lib', 'data', 'public'],
  },
];

for (const mod of MODULES) {
  if (!fs.existsSync(path.join(mod.from, 'index.js'))) {
    console.error(`[sync] ${mod.name}: não encontrei ${mod.from}`);
    process.exitCode = 1;
    continue;
  }
  const dest = path.join(ROOT, 'modules', mod.name);
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  for (const item of mod.copy) {
    const src = path.join(mod.from, item);
    if (fs.existsSync(src)) fs.cpSync(src, path.join(dest, item), { recursive: true });
  }
  console.log(`[sync] ${mod.name}: copiado de ${mod.from}`);
}
