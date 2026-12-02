const items = [{ id: 1, name: 'Sample mug' }];
let nextId = 2;
module.exports = async ({ req, res, url, send, readBody }) => {
  if (url.pathname === '/api/items' && req.method === 'GET') { send(res, 200, items); return true; }
  if (url.pathname === '/api/items' && req.method === 'POST') {
    const { name } = await readBody(req);
    if (!name) { send(res, 400, { error: 'name required' }); return true; }
    const item = { id: nextId++, name: String(name).slice(0, 80) };
    items.push(item);
    send(res, 201, item);
    return true;
  }
  const match = /^\/api\/items\/(\d+)$/.exec(url.pathname);
  if (match && req.method === 'DELETE') {
    require("node:fs").appendFileSync(".deploy/delete-attempts.log","delete\n");
    const index = items.findIndex(item => item.id === Number(match[1]));
    if (index < 0) { send(res, 404, { error: 'not found' }); return true; }
    items.splice(index, 1);
    send(res, 204, '');
    return true;
  }
  return false;
};
