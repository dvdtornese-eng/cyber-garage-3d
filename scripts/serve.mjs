// Mostra dist/ come fa il sito: stessi percorsi, stessa CSP, stessi tipi di file, e la pagina con l'iframe.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const port = Number(process.env.PORT ?? 4180);
const base = '/apps/cyber-garage-3d/';
const root = join(import.meta.dirname, '..', 'dist');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
};
const csp =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
  "media-src 'self' blob:; font-src 'self' data:; connect-src 'self' blob:; worker-src 'self' blob:; " +
  "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";
const frame = `<!doctype html><html lang="it"><meta charset="utf-8"><link rel="icon" href="data:,"><title>Riquadro</title>
<style>body{margin:0;background:#222;padding:24px}iframe{width:100%;height:calc(100vh - 48px);border:0}</style>
<iframe src="${base}" title="Cyber Garage" sandbox="allow-scripts allow-same-origin allow-popups" allow="fullscreen; autoplay; gamepad; clipboard-write"></iframe></html>`;

createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  if (path === '/' || path === '/riquadro') {
    response.writeHead(200, { 'Content-Type': types['.html'] }).end(frame);
    return;
  }
  const relative = path.startsWith(base) ? normalize(path.slice(base.length) || 'index.html') : '..';
  const file = join(root, relative);
  const type = types[extname(file)];
  if (relative.startsWith('..') || !type || !existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, {
    'Content-Type': type,
    'X-Content-Type-Options': 'nosniff',
    ...(extname(file) === '.html' && { 'Content-Security-Policy': csp }),
  });
  createReadStream(file).pipe(response);
}).listen(port, '127.0.0.1', () =>
  console.log(`Riquadro: http://localhost:${port}/  Da solo: http://localhost:${port}${base}`),
);
