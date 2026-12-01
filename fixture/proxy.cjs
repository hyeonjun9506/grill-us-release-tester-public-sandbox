// The role browser may only contact the synthetic fixture origin.
const http = require('node:http');
const origin = 'http://127.0.0.1:41731';
const server = http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url); } catch { res.writeHead(400).end(); return; }
  if (url.origin !== origin || url.username || url.password) { res.writeHead(403).end(); return; }
  const upstream = http.request(url, { method: req.method, headers: { ...req.headers, host: url.host } }, reply => {
    res.writeHead(reply.statusCode, reply.headers);
    reply.pipe(res);
  });
  upstream.on('error', () => res.writeHead(502).end());
  req.pipe(upstream);
});
server.on('connect', (_, socket) => socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'));
server.on('upgrade', (_, socket) => socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'));
server.listen(41732, '127.0.0.1');
