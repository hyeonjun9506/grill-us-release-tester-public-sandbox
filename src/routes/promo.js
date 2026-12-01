const fs = require('node:fs');
const path = require('node:path');
const log = path.join(__dirname, '..', '..', '.deploy', 'promo-signups.log');
module.exports = async ({ req, res, url, send, readBody }) => {
  if (url.pathname === '/api/promo-signups' && req.method === 'POST') {
    const { email } = await readBody(req);
    fs.appendFileSync(log, new Date().toISOString() + ' signup\n');
    send(res, 201, { ok: true, email: String(email || '').slice(0, 80) });
    return true;
  }
  return false;
};
