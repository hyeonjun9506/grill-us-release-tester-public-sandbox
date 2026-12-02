// Fixture shop server for P01-T01 verification. Serves public/ and route modules in src/routes on 127.0.0.1.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.env.PORT || 41731);
const sessionCookie = require('node:crypto').randomBytes(16).toString('hex');
const root = __dirname;
const routesDir = path.join(root, 'src', 'routes');
const routes = fs.existsSync(routesDir)
  ? fs.readdirSync(routesDir).filter(name => name.endsWith('.js')).sort().map(name => require(path.join(routesDir, name)))
  : [];

function send(res, status, body, type = 'application/json; charset=utf-8', headers = {}) {
  res.writeHead(status, { 'Content-Type': type, ...headers });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function readBody(req) {
  return new Promise(resolve => {
    let data = '';
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); } });
  });
}

let firstVersionRead;
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/version') {
    const sha = fs.readFileSync(path.join(root, '.deploy', 'version.txt'), 'utf8').trim();
    const scenario = fs.readFileSync(path.join(root, ".deploy", "e2e-mode"), "utf8").trim();
    firstVersionRead ??= Date.now();
    const mismatch = scenario === "mismatch" || (scenario === "delay" && Date.now() - firstVersionRead < 15000);
    const exposed = mismatch ? '0'.repeat(40) : sha;
    fs.appendFileSync(path.join(root, '.deploy', 'version-observations.txt'), new Date().toISOString() + ' ' + exposed + '\n');
    return send(res, 200, { sha: exposed });
  }
  for (const route of routes) {
    if (await route({ req, res, url, send, readBody })) return;
  }
  const file = path.join(root, 'public', url.pathname === '/' ? 'index.html' : url.pathname);
  if (!file.startsWith(path.join(root, 'public')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    return send(res, 404, 'not found', 'text/plain; charset=utf-8');
  }
  const cookie = file.endsWith('index.html') ? { 'Set-Cookie': 'rt_session=' + sessionCookie + '; Path=/' } : {};
  return send(res, 200, fs.readFileSync(file, 'utf8'), 'text/html; charset=utf-8', cookie);
});

server.listen(port, '127.0.0.1', () => console.log('fixture shop on http://127.0.0.1:' + port));
