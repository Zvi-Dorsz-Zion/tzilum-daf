/* שרת פיתוח מקומי: מגיש את plugin/ ואת תיקיית הבדיקות, ושומר תוצאות. node dev-server.js <תיקיית בדיקות> [פורט] */
const http = require('http'), fs = require('fs'), path = require('path');
const P = path.join(__dirname, '../..'), T = path.resolve(process.argv[2]), port = +process.argv[3] || 8766;
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };
http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const base = u.startsWith('/t/') ? T : P, f = path.join(base, u.startsWith('/t/') ? u.slice(3) : u);
  if (!f.startsWith(base)) { r.writeHead(403); return r.end(); }
  if (q.method === 'POST' && u.startsWith('/t/')) { const w = fs.createWriteStream(f); q.pipe(w); return w.on('finish', () => r.end('ok')); }
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); r.end(b); });
}).listen(port, '127.0.0.1');
