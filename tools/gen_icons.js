// Generates all Kura brand assets from canvas renders:
//   assets/icon.png (desktop window icon) + Android mipmaps, adaptive
//   foregrounds, round icons and every splash.png density.
// Run: npx electron tools/gen_icons.js
import { app, BrowserWindow, ipcMain, nativeImage } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const res = path.join(root, 'android', 'app', 'src', 'main', 'res');

const MIPMAPS = { 'mipmap-mdpi': 48, 'mipmap-hdpi': 72, 'mipmap-xhdpi': 96, 'mipmap-xxhdpi': 144, 'mipmap-xxxhdpi': 192 };
const FOREGROUNDS = { 'mipmap-mdpi': 108, 'mipmap-hdpi': 162, 'mipmap-xhdpi': 216, 'mipmap-xxhdpi': 324, 'mipmap-xxxhdpi': 432 };

const fromB64 = (b64) => nativeImage.createFromBuffer(Buffer.from(b64, 'base64'));
const save = (img, file) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, img.toPNG());
  console.log('  wrote', path.relative(root, file), img.getSize().width + 'x' + img.getSize().height);
};

// scale to cover w×h, then center-crop
function cover(master, w, h) {
  const { width: mw, height: mh } = master.getSize();
  const scale = Math.max(w / mw, h / mh);
  const scaled = master.resize({ width: Math.ceil(mw * scale), height: Math.ceil(mh * scale), quality: 'best' });
  const s = scaled.getSize();
  return scaled.crop({ x: Math.floor((s.width - w) / 2), y: Math.floor((s.height - h) / 2), width: w, height: h });
}

app.whenReady().then(() => {
  ipcMain.once('icons', (_e, { icon, round, foreground, splash }) => {
    const iconImg = fromB64(icon), roundImg = fromB64(round);
    const fgImg = fromB64(foreground), splashImg = fromB64(splash);

    // desktop window icon
    save(iconImg.resize({ width: 512, quality: 'best' }), path.join(root, 'assets', 'icon.png'));

    // Android launcher icons
    for (const [dir, size] of Object.entries(MIPMAPS)) {
      save(iconImg.resize({ width: size, quality: 'best' }), path.join(res, dir, 'ic_launcher.png'));
      save(roundImg.resize({ width: size, quality: 'best' }), path.join(res, dir, 'ic_launcher_round.png'));
    }
    for (const [dir, size] of Object.entries(FOREGROUNDS)) {
      save(fgImg.resize({ width: size, quality: 'best' }), path.join(res, dir, 'ic_launcher_foreground.png'));
    }

    // adaptive icon background: solid Kura black (replaces the template vector)
    fs.writeFileSync(path.join(res, 'drawable', 'ic_launcher_background.xml'),
      `<?xml version="1.0" encoding="utf-8"?>\n<vector xmlns:android="http://schemas.android.com/apk/res/android"\n    android:width="108dp" android:height="108dp"\n    android:viewportWidth="108" android:viewportHeight="108">\n  <path android:fillColor="#090B0F" android:pathData="M0,0h108v108h-108z"/>\n</vector>\n`);

    // splash screens: match every existing splash.png size
    for (const dir of fs.readdirSync(res)) {
      const file = path.join(res, dir, 'splash.png');
      if (!fs.existsSync(file)) continue;
      const { width, height } = nativeImage.createFromPath(file).getSize();
      save(cover(splashImg, width, height), file);
    }

    console.log('done.');
    app.quit();
  });

  const win = new BrowserWindow({
    width: 320, height: 240, show: false,
    webPreferences: { nodeIntegration: true, contextIsolation: false },
  });
  win.loadFile(path.join(root, 'tools', 'icon_page.html'));
});
