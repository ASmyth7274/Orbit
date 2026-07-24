// Orbit dev/deploy server. HTTP on :8347 always; HTTPS on :8348 if certs/ exists.
// For iPhone install: run scripts/make-certs.mjs once, trust the CA on the phone,
// then visit https://<LAN-IP>:8348 in Safari → Share → Add to Home Screen.
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')));
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.css': 'text/css'
};
function handler(req, res) {
  // dev-only: the app POSTs a canvas dataURL here so frames can be inspected
  // on disk when the preview pane isn't compositing. Writes to snaps/ only.
  if (req.method === 'POST' && req.url.startsWith('/_snap')) {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      try {
        const name = (new URL(req.url, 'http://x').searchParams.get('name') || 'snap').replace(/[^a-z0-9_-]/gi, '');
        const b64 = body.replace(/^data:image\/\w+;base64,/, '');
        fs.mkdirSync(path.join(ROOT, 'snaps'), { recursive: true });
        fs.writeFileSync(path.join(ROOT, 'snaps', name + '.png'), Buffer.from(b64, 'base64'));
        res.writeHead(200); res.end('ok');
      } catch (e) { res.writeHead(500); res.end(String(e)); }
    });
    return;
  }
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  const file = path.join(ROOT, path.normalize(p).replace(/^([.][.][\\/])+/, ''));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    res.end(data);
  });
}
http.createServer(handler).listen(8347, '0.0.0.0', () => console.log('HTTP  : http://localhost:8347'));
const keyP = path.join(ROOT, 'certs', 'server.key'), crtP = path.join(ROOT, 'certs', 'server.crt');
if (fs.existsSync(keyP) && fs.existsSync(crtP)) {
  https.createServer({ key: fs.readFileSync(keyP), cert: fs.readFileSync(crtP) }, handler)
    .listen(8348, '0.0.0.0', () => {
      const nets = os.networkInterfaces();
      for (const k of Object.keys(nets)) for (const n of nets[k])
        if (n.family === 'IPv4' && !n.internal) console.log('HTTPS : https://' + n.address + ':8348  ← use this on iPhone');
    });
} else {
  console.log('HTTPS : (no certs/ — run: node scripts/make-certs.mjs)');
}
