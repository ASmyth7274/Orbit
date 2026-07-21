// Generates app icons (pure Node, zlib PNG encoder — no dependencies).
// Draws a stylized ringed planet on a deep-space rounded square.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', 'icons');
fs.mkdirSync(OUT, { recursive: true });

/* ---- minimal PNG encoder ---- */
const CRC_T = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(buf) { let c = -1; for (let i = 0; i < buf.length; i++) c = CRC_T[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(type, data) {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0); out.write(type, 4);
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type), data])), 8 + data.length);
  return out;
}
function encodePNG(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/* ---- drawing ---- */
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
function draw(size, opaque) {
  const px = Buffer.alloc(size * size * 4);
  const cx = size / 2, cy = size / 2, R = size * 0.30;
  const corner = size * 0.22;
  const seed = 7; let sr = seed;
  const rnd = () => { sr = (sr * 1103515245 + 12345) & 0x7fffffff; return sr / 0x7fffffff; };
  const stars = Array.from({ length: 40 }, () => [rnd() * size, rnd() * size, rnd()]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    /* rounded-square mask */
    const dx2 = Math.max(Math.abs(x - cx) - (size / 2 - corner), 0);
    const dy2 = Math.max(Math.abs(y - cy) - (size / 2 - corner), 0);
    const inSq = Math.hypot(dx2, dy2) <= corner;
    if (!inSq && !opaque) { px[i + 3] = 0; continue; }
    /* bg: deep space gradient */
    let col = mix([13, 16, 33], [26, 22, 58], y / size);
    col = mix(col, [40, 30, 80], Math.max(0, 1 - Math.hypot(x - size * 0.8, y - size * 0.15) / (size * 0.7)) * 0.5);
    /* stars */
    for (const st of stars) { const d = Math.hypot(x - st[0], y - st[1]); if (d < 1.2 + st[2]) col = mix(col, [235, 240, 255], Math.max(0, 1 - d / (1.2 + st[2])) * 0.8); }
    /* ring behind (upper half) */
    const rx = (x - cx) / (R * 1.75), ry = ((y - cy) * 2.6) / (R * 1.75);
    const rd = Math.hypot(rx, ry - rx * 0.35);
    const onRing = rd > 0.82 && rd < 1.12;
    const behind = y < cy - (x - cx) * 0.13;
    if (onRing && behind) col = mix(col, [230, 214, 170], 0.85);
    /* planet */
    const pd = Math.hypot(x - cx, y - cy);
    if (pd < R) {
      const nx = (x - cx) / R, ny = (y - cy) / R;
      const lat = ny + 0.15 * Math.sin(nx * 4 + 1.5);
      let base;
      if (lat < -0.45) base = [124, 156, 255];
      else if (lat < -0.05) base = [96, 122, 235];
      else if (lat < 0.4) base = [181, 140, 255];
      else base = [140, 100, 220];
      const light = Math.max(0, 1 - Math.hypot(nx + 0.45, ny + 0.45) / 1.7);
      col = mix(mix(base, [10, 12, 30], Math.min(1, pd / R * 0.35 + (1 - light) * 0.55)), [255, 255, 255], light * 0.25);
    }
    if (onRing && !behind && pd > R * 0.98) col = mix(col, [240, 228, 190], 0.9);
    px[i] = col[0]; px[i + 1] = col[1]; px[i + 2] = col[2]; px[i + 3] = 255;
  }
  return px;
}
for (const [name, size, opaque] of [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['maskable-512.png', 512, true], ['apple-touch-icon-180.png', 180, true]]) {
  fs.writeFileSync(path.join(OUT, name), encodePNG(size, size, draw(size, opaque)));
  console.log('wrote icons/' + name);
}
