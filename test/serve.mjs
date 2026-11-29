import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = new URL('./fixtures/', import.meta.url).pathname;
const PORT = Number(process.argv[2] || 4175);
http
  .createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      return res.end('read-only test site');
    }
    const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index-good.html');
    if (!p.startsWith(root) || !fs.existsSync(p)) {
      res.writeHead(404);
      return res.end('not found');
    }
    const type =
      {
        '.html': 'text/html; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.js': 'text/javascript; charset=utf-8',
        '.mjs': 'text/javascript; charset=utf-8',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml',
        '.webp': 'image/webp',
      }[path.extname(p).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'content-type': type });
    res.end(fs.readFileSync(p));
  })
  .listen(PORT, '127.0.0.1', () => console.log('journey test site on', PORT));
