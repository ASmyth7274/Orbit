// One-time: creates a local CA + server cert for HTTPS over LAN (needed for
// service worker + A2HS install on iPhone). Requires openssl on PATH
// (Git for Windows has it at C:\Program Files\Git\mingw64\bin\openssl.exe).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const DIR = path.join(ROOT, 'certs');
fs.mkdirSync(DIR, { recursive: true });
const OPENSSL = fs.existsSync('C:/Program Files/Git/mingw64/bin/openssl.exe')
  ? 'C:/Program Files/Git/mingw64/bin/openssl.exe' : 'openssl';
const ips = [];
const nets = os.networkInterfaces();
for (const k of Object.keys(nets)) for (const n of nets[k]) if (n.family === 'IPv4' && !n.internal) ips.push(n.address);
const san = ['DNS:localhost', 'IP:127.0.0.1', ...ips.map(ip => 'IP:' + ip)].join(',');
const run = (args) => execFileSync(OPENSSL, args, { cwd: DIR, stdio: 'inherit' });
run(['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'ca.key', '-out', 'ca.crt', '-days', '1095', '-subj', '/CN=Orbit Local CA']);
run(['req', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'server.key', '-out', 'server.csr', '-subj', '/CN=orbit.local']);
fs.writeFileSync(path.join(DIR, 'ext.cnf'), 'subjectAltName=' + san + '\n');
run(['x509', '-req', '-in', 'server.csr', '-CA', 'ca.crt', '-CAkey', 'ca.key', '-CAcreateserial', '-out', 'server.crt', '-days', '825', '-extfile', 'ext.cnf']);
console.log('\nDone. certs/ created for SAN: ' + san);
console.log('iPhone one-time setup: AirDrop/serve certs/ca.crt to the phone, install the profile');
console.log('(Settings > General > VPN & Device Management), then enable full trust');
console.log('(Settings > General > About > Certificate Trust Settings). Then open https://<LAN-IP>:8348');
