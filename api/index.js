// Vercel: todos os pedidos vêm para aqui (ver vercel.json).
const { requestHandler } = require('../hub');

module.exports = (req, res) => requestHandler(req, res);
