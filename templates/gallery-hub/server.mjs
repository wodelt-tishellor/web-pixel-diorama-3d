import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 5190);

const ALLOWED_SCENES = new Set([
  'mech-revival-pixel-diorama',
  'emerald-cathedral-ultra',
  'desert-radar-ultra',
  'overpass-shelter-diorama',
  'bioluminescent-grotto-diorama',
  'abyssal-leviathan-diorama',
  'ruin-splat-diorama',
]);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.bin': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function sendFile(res, filePath) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': ext === '.bin' ? 'public, max-age=3600' : 'no-cache',
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const pathname = decodeURIComponent(urlObj.pathname);

  // Route 1: /scenes/<sceneId>/(...) -> stream directly from <workspace>/<sceneId>/dist/...
  if (pathname.startsWith('/scenes/')) {
    const parts = pathname.slice('/scenes/'.length).split('/');
    const sceneId = parts[0];
    if (!ALLOWED_SCENES.has(sceneId)) {
      res.writeHead(404);
      res.end('Unknown scene');
      return;
    }
    // Redirect bare /scenes/<id> -> /scenes/<id>/ so relative ./assets resolve properly!
    if (parts.length === 1) {
      res.writeHead(302, { Location: `/scenes/${sceneId}/${urlObj.search}` });
      res.end();
      return;
    }
    const rel = parts.slice(1).join('/') || 'index.html';
    const distRoot = path.join(WORKSPACE_ROOT, sceneId, 'dist');
    const target = path.resolve(distRoot, rel);
    if (!target.startsWith(distRoot)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    sendFile(res, target);
    return;
  }

  // Route 2: Hub static files
  const relHub = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const hubTarget = path.resolve(__dirname, relHub);
  if (!hubTarget.startsWith(__dirname)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  sendFile(res, hubTarget);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[Gaussian Gallery Hub] Serving 7 curated scenes at http://127.0.0.1:${PORT}`);
});
