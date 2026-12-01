const crypto = require('node:crypto');
const sessions = new Set();
module.exports = async ({ req, res, url, send, readBody }) => {
  if (url.pathname === '/api/login' && req.method === 'POST') {
    const { user, password } = await readBody(req);
    let expected = '';
    try { expected = require('node:fs').readFileSync(require('node:path').join(process.env.RUNNER_TEMP, 'fixture-member-verifier'), 'utf8'); } catch {}
    if (user && password && crypto.createHash('sha256').update(JSON.stringify([user, password])).digest('hex') === expected) {
      const sid = crypto.randomBytes(12).toString('hex');
      sessions.add(sid);
      send(res, 200, { ok: true }, undefined, { 'Set-Cookie': 'sid=' + sid + '; HttpOnly; Path=/' });
    } else send(res, 401, { error: '로그인 정보가 맞지 않습니다' });
    return true;
  }
  if (url.pathname === '/api/orders') {
    const match = /(?:^|;\s*)sid=([a-f0-9]+)/.exec(req.headers.cookie || '');
    if (!match || !sessions.has(match[1])) { send(res, 401, { error: 'login required' }); return true; }
    send(res, 200, [{ id: 'A-103' }, { id: 'A-102' }, { id: 'A-101' }]);
    return true;
  }
  return false;
};
