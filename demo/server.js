// A tiny shop with no dependencies, made to be sabotaged.
import http from 'node:http';
import fs from 'node:fs';

const page = fs.readFileSync(new URL('./public/index.html', import.meta.url));
const products = [
  { id: 1, name: 'Clay mug', price: 18, icon: '☕' },
  { id: 2, name: 'Desk plant', price: 24, icon: '🪴' },
  { id: 3, name: 'Paper lamp', price: 50, icon: '🏮' },
];
let orders = 1000;

http.createServer(async (req, res) => {
  const json = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  let body = '';
  for await (const chunk of req) body += chunk;
  const route = `${req.method} ${req.url}`;
  if (route === 'GET /') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(page);
  }
  if (route === 'GET /api/products') return json(200, { products });
  if (route === 'POST /api/coupon') {
    let code;
    try { code = JSON.parse(body).code; } catch { return json(400, { error: 'Bad request' }); }
    return code === 'SAVE10' ? json(200, { percent: 10 }) : json(404, { error: 'Unknown code' });
  }
  if (route === 'POST /api/orders') return json(201, { number: ++orders });
  if (route === 'POST /api/newsletter') return json(201, { ok: true });
  json(404, { error: 'Not found' });
}).listen(4173, () => console.log('Demo shop: http://localhost:4173'));
