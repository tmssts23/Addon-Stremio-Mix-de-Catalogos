// Entrada do Cloudflare Workers. O addon é o mesmo do servidor Node (hub.js): cada pedido do Workers
// é convertido no formato (req, res) que o `requestHandler` espera, e a resposta volta como Response.
// O Wrangler junta tudo (hub.js, index.js, lib/, data/ e modules/) num só ficheiro.
import addon from './hub.js';
import wrestlingAssets from './modules/wrestling/lib/assets.js';
// Embutido no código pelo Wrangler (regra "Text" no wrangler.toml): no Workers não há disco.
import wrestlingLogo from './modules/wrestling/public/addon-logo.svg';

wrestlingAssets.register('addon-logo.svg', wrestlingLogo);

function toNodeRequest(request) {
  const url = new URL(request.url);
  const headers = {};
  request.headers.forEach((value, name) => {
    headers[name.toLowerCase()] = value;
  });
  // O addon monta os links (logótipo, /configure, manifest) a partir do host e do protocolo.
  headers.host = url.host;
  headers['x-forwarded-proto'] = url.protocol.replace(':', '');
  const ip = headers['cf-connecting-ip'] || 'unknown';
  if (!headers['x-forwarded-for']) headers['x-forwarded-for'] = ip;
  return { method: request.method, url: `${url.pathname}${url.search}`, headers, socket: { remoteAddress: ip } };
}

function handle(request) {
  return new Promise((resolve) => {
    let status = 200;
    let head = {};
    const res = {
      headersSent: false,
      writeHead(code, headers) {
        status = code;
        head = headers || {};
        this.headersSent = true;
      },
      end(body) {
        const headers = new Headers();
        // O Workers calcula o Content-Length sozinho.
        for (const [name, value] of Object.entries(head)) {
          if (name.toLowerCase() !== 'content-length') headers.set(name, String(value));
        }
        const empty = request.method === 'HEAD' || status === 204 || body == null;
        resolve(new Response(empty ? null : body, { status, headers }));
      },
    };
    Promise.resolve(addon.requestHandler(toNodeRequest(request), res)).catch((err) => {
      resolve(
        new Response(JSON.stringify({ error: String((err && err.message) || err) }), {
          status: 500,
          headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' },
        }),
      );
    });
  });
}

export default {
  fetch(request) {
    return handle(request);
  },
};
