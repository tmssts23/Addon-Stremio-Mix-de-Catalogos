// Copia o código dos addons Sagas e Coleções e Wrestling-UFC das suas pastas para modules/, onde o
// addon central (hub.js) os usa. Corre depois de mudares alguma coisa nesses addons:
//   npm run sync                 só o código (index.js, lib/, scripts de atualização, public/)
//   npm run sync -- --com-dados  também os dados (data/), substituindo os que estão em modules/
// Por defeito não mexe em modules/*/data: esses dados são atualizados todos os dias pela atualização
// automática (npm run update:all) e costumam ser mais recentes do que os das pastas originais.
// As pastas de origem podem mudar-se com as variáveis SAGAS_DIR e WRESTLING_DIR.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DESKTOP = path.join(ROOT, '..');
const WITH_DATA = process.argv.includes('--com-dados');
const MODULES = [
  {
    name: 'sagas',
    from: process.env.SAGAS_DIR || path.join(DESKTOP, 'Addon Stremio Sagas e Colecoes'),
    code: ['index.js', 'lib', 'tools'],
  },
  {
    name: 'wrestling',
    from: process.env.WRESTLING_DIR || path.join(DESKTOP, 'Addon-Stremio-Wrestling-UFC-GitHub'),
    code: ['index.js', 'lib', 'scripts', 'public'],
  },
];

for (const mod of MODULES) {
  if (!fs.existsSync(path.join(mod.from, 'index.js'))) {
    console.error(`[sync] ${mod.name}: não encontrei ${mod.from}`);
    process.exitCode = 1;
    continue;
  }
  const dest = path.join(ROOT, 'modules', mod.name);
  const copyData = WITH_DATA || !fs.existsSync(path.join(dest, 'data'));
  fs.mkdirSync(dest, { recursive: true });
  for (const item of [...mod.code, ...(copyData ? ['data'] : [])]) {
    const src = path.join(mod.from, item);
    const target = path.join(dest, item);
    fs.rmSync(target, { recursive: true, force: true });
    if (fs.existsSync(src)) fs.cpSync(src, target, { recursive: true });
  }
  console.log(`[sync] ${mod.name}: código copiado de ${mod.from}${copyData ? ' (com os dados)' : ' (dados mantidos)'}`);
}
