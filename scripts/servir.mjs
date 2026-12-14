// Servidor local de web/ para desarrollo: node scripts/servir.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const raiz = path.resolve(process.argv[2] ?? 'web');
const tipos = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png',
  svg: 'image/svg+xml', woff2: 'font/woff2', webmanifest: 'application/manifest+json', txt: 'text/plain' };
http.createServer((req, res) => {
  let f = path.join(raiz, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (f !== raiz && !f.startsWith(raiz + path.sep)) return res.writeHead(403).end();
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) return res.writeHead(404).end('No existe');
  res.writeHead(200, { 'Content-Type': (tipos[f.split('.').pop()] ?? 'application/octet-stream') + ';charset=utf-8',
    'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(res);
}).listen(5178, '127.0.0.1', () => console.log('http://localhost:5178'));
