// Servidor Node (no PC ou num host com Docker). O addon central está em hub.js.
const http = require('http');
const os = require('os');
const { requestHandler } = require('./hub');

const PORT = Number(process.env.PORT) || 7020;
const HOST = '0.0.0.0';

http.createServer(requestHandler).listen(PORT, HOST, () => {
  console.log(`[Mix de Catálogos] A correr em http://127.0.0.1:${PORT}/manifest.json`);
  console.log(`[Mix de Catálogos] Configurar em http://127.0.0.1:${PORT}/configure`);
  // Para testar no Nuvio (telemóvel/TV na mesma rede Wi-Fi), usa um destes endereços:
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) console.log(`[Mix de Catálogos] Na rede local: http://${net.address}:${PORT}/configure`);
    }
  }
});
