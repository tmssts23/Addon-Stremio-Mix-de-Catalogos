// Ficheiros da pasta public/ (pagina /configure e logotipo).
//
// No Node lem-se do disco. No Cloudflare Workers nao ha disco: o worker.js regista o
// conteudo (embutido no codigo pelo wrangler) com `register` antes do primeiro pedido.
const registered = new Map();

function register(name, body) {
  registered.set(name, body);
}

// Caminhos escritos por extenso: o empacotador da Vercel (@vercel/nft) so inclui
// no deploy os ficheiros cujo caminho consegue ler no codigo.
function candidates(name) {
  const path = require('path');
  const files = {
    'configure.html': [
      path.join(__dirname, '..', 'public', 'configure.html'),
      path.join(__dirname, 'public', 'configure.html'),
    ],
    'addon-logo.svg': [
      path.join(__dirname, '..', 'public', 'addon-logo.svg'),
      path.join(__dirname, 'public', 'addon-logo.svg'),
    ],
  };
  return files[name] || [];
}

// Conteudo do ficheiro (texto) ou null se nao existir.
function read(name) {
  if (registered.has(name)) return registered.get(name);
  // `require('fs')` so aqui dentro: no Workers este caminho nunca e usado.
  const fs = require('fs');
  for (const file of candidates(name)) if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  return null;
}

module.exports = { register, read };
