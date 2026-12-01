const { discountedTotal } = require('../coupon.js');
module.exports = async ({ req, res, url, send, readBody }) => {
  if (url.pathname !== '/api/coupon' || req.method !== 'POST') return false;
  const { code } = await readBody(req);
  if (code !== 'SAVE10') { send(res, 400, { error: '사용할 수 없는 쿠폰입니다' }); return true; }
  send(res, 200, { total: discountedTotal(10000) });
  return true;
};
