// Builds the Capacitor webDir (www/): copies ui/, core/, platform/ as-is
// (unbundled ES modules, same as desktop) plus a root index.html that jumps
// to ui/index.html. Run before every `npx cap sync android`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const www = path.join(root, 'www');

fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(www, { recursive: true });

for (const dir of ['ui', 'core', 'platform']) {
  fs.cpSync(path.join(root, dir), path.join(www, dir), { recursive: true });
}
if (fs.existsSync(path.join(root, 'assets'))) {
  fs.cpSync(path.join(root, 'assets'), path.join(www, 'assets'), { recursive: true });
}

// Capacitor loads webDir/index.html: hand over to the shared UI entry.
fs.writeFileSync(path.join(www, 'index.html'),
  `<!DOCTYPE html><html><head><meta charset="UTF-8">
<script>location.replace('ui/index.html' + location.hash);</script>
</head><body style="background:#090B0F"></body></html>\n`);

// the desktop CSP blocks the Capacitor bridge and LAN calls: relax it on www
const uiIndex = path.join(www, 'ui', 'index.html');
let html = fs.readFileSync(uiIndex, 'utf8');
html = html.replace(/<meta http-equiv="Content-Security-Policy"[\s\S]*?\/>\n?/, '');
fs.writeFileSync(uiIndex, html);

console.log('www/ built:', fs.readdirSync(www).join(', '));
