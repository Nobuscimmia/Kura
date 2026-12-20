// Builds assets/icon.ico (multi-size) from assets/icon.png.
// Run with electron (nativeImage does the resizing): npx electron tools/gen_ico.js
import { app, nativeImage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pngToIco from 'png-to-ico';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

app.whenReady().then(async () => {
  const src = nativeImage.createFromPath(path.join(root, 'assets', 'icon.png'));
  const pngs = [16, 24, 32, 48, 64, 128, 256].map((s) =>
    src.resize({ width: s, height: s, quality: 'best' }).toPNG());
  const ico = await pngToIco(pngs);
  fs.writeFileSync(path.join(root, 'assets', 'icon.ico'), ico);
  console.log('assets/icon.ico written,', ico.length, 'bytes');
  app.quit();
});
