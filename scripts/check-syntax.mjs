// Extracts every inline <script> block from index.html and node --checks each.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const lines = html.split('\n');
const blocks = [];
let cur = null;
for (let i = 0; i < lines.length; i++) {
  if (cur === null && /<\/script>/.test(lines[i])) continue; // one-liner script
  if (cur === null && /^<script>/.test(lines[i].trim())) { cur = { start: i + 2, src: [] }; continue; }
  if (cur && /^<\/script>/.test(lines[i].trim())) { blocks.push(cur); cur = null; continue; }
  if (cur) cur.src.push(lines[i]);
}
let fail = 0;
blocks.forEach((b, i) => {
  const tmp = path.join(os.tmpdir(), 'orbit_chk_' + i + '.js');
  fs.writeFileSync(tmp, b.src.join('\n'));
  try {
    execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' });
    console.log('block ' + i + ' (html line ' + b.start + ', ' + b.src.length + ' lines): OK');
  } catch (e) {
    fail++;
    const msg = e.stderr.toString();
    const m = msg.match(/:(\d+)\n/);
    const hint = m ? ' → html line ' + (b.start + parseInt(m[1]) - 1) : '';
    console.log('block ' + i + ' (html line ' + b.start + '): FAIL' + hint + '\n' + msg.split('\n').slice(0, 6).join('\n'));
  }
});
process.exit(fail ? 1 : 0);
