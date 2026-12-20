<div align="center">

<img src="docs/logo.png" width="110" alt="Kura logo">

# Kura 蔵

**The storehouse for your treasures.**
A collection tracker for cards, manga, records, figures and 40+ other kinds of
collectibles, for Windows (with an Android build from the same code).

**English** · [Italiano](README.it.md)

[**⬇ Download for Windows**](../../releases/latest) · [How to install](#download--install)

![Version](https://img.shields.io/badge/version-1.0.0-C9A040)
![Electron](https://img.shields.io/badge/Electron-37-47848F?logo=electron&logoColor=white)
![Capacitor](https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor&logoColor=white)
![Platform](https://img.shields.io/badge/platform-Windows%2010%2F11-444)
![Languages](https://img.shields.io/badge/languages-24-444)
![Tests](https://img.shields.io/badge/tests-80%20passing-2EA043)

<img src="docs/screenshots/home.jpg" width="900" alt="Kura home">

</div>

---

## What it is

Kura (蔵, *storehouse*) is the successor of Takara 宝: one app for everything
you collect. Pick a category (trading cards, manga, vinyl, LEGO, coins,
watches, whisky…), add your pieces by hand, from an online search, from a
barcode or from a photo, and Kura keeps track of what you own, what you paid,
what it is worth today and what is still missing.

Your collection stays on your computer in a local SQLite database, with photos
in a folder next to it. Nothing is uploaded anywhere unless you choose to sync.

This is **version 1.0 for Windows desktop**. The same code base also contains
an Android version (Capacitor 8), which you can build from the source; no APK
is published with this release.

## Highlights

| | |
|---|---|
| 🗂️ **42 ready-made categories** | Cards, video games, consoles, manga, comics, books, vinyl, CDs, films, figures, statues, LEGO, Gunpla, coins, banknotes, stamps, watches, sneakers, wines, whisky, minerals and more, each with its own fields. Pro users can design their own categories. |
| 🔎 **Search online** | Free sources, no key needed: AniList and Google Books for manga, Google Books and OpenLibrary for comics and books, iTunes for music, Wikipedia for films and everything else, Scryfall, Pokémon TCG API and YGOPRODeck for cards. Results come with cover, details and, for cards, the market price. |
| 📷 **Scanner** | Barcodes and ISBNs are looked up for free (Google Books, UPCitemdb). With Pro, an AI reads a photo of an item, or a whole shelf at once: Google Gemini (free tier) or Claude, with your own key. |
| 📚 **Series and volumes** | Manga and comics are grouped into series folders, split by edition (Deluxe, Variant…), with progress bars and the list of missing volumes. Add a whole run at once with ranges like `1-12, 15`. Covers can be downloaded automatically. |
| 🎴 **TCG mode** | Sets with completion and missing cards, a deck builder with copy limits and sideboard, a trade binder for doubles, and a tabletop **match** score keeper (Magic, Commander, Yu-Gi-Oh!, Pokémon, One Piece, Lorcana, Flesh and Blood). |
| 💶 **Value and statistics** | Price paid, current value, gain or loss, value history charts per item and for the whole collection, top movers. With Pro, prices can refresh automatically from eBay and PriceCharting. |
| 📥 **Import and export** | Import any Excel (`.xlsx`) or CSV file: Kura recognises the columns (Italian or English headers) and lets you fix the mapping before importing. Export to Excel, CSV or PDF. Pro adds an insurance PDF report. |
| 🔄 **Backup and sync** | `.kura` snapshots with data and photos, optionally password-protected (AES-256). With Pro: Wi-Fi sync between devices with a QR code and PIN, or sync through any cloud folder (Dropbox, OneDrive, Google Drive…). Imports Takara backups. |
| 🌍 **24 languages** | Italian, English, Japanese, Spanish, German, French, Portuguese, Dutch, Polish, Russian, Ukrainian, Turkish, Arabic, Hindi, Indonesian, Vietnamese, Thai, Korean, Chinese (simplified and traditional), Swedish, Czech, Greek and Romanian. |
| 🎨 **Modern look** | Dark black-and-gold design with glass panels, a sidebar on desktop and a bottom bar on narrow windows and phones. |

### Free and Pro

Kura is fully usable for free with up to **3 collections and 100 items**.
A Pro license key removes the limits and unlocks the AI scanner, custom
categories, automatic prices, the insurance PDF report and Wi-Fi / cloud
folder sync. The key is entered in **Settings → License** and works offline.

## Screenshots

<table>
  <tr>
    <td colspan="2"><img src="docs/screenshots/series.jpg" alt="Series page"></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><b>Series</b>: editions, progress and missing volumes</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/cards.jpg" alt="Card collection"></td>
    <td><img src="docs/screenshots/item.jpg" alt="Item page"></td>
  </tr>
  <tr>
    <td align="center"><b>Collection</b>: sets, decks, match, search and scanner</td>
    <td align="center"><b>Item</b>: value, gain and value history</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/stats.jpg" alt="Statistics"></td>
    <td><img src="docs/screenshots/sets.jpg" alt="TCG sets"></td>
  </tr>
  <tr>
    <td align="center"><b>Statistics</b>: collection value over time and top movers</td>
    <td align="center"><b>Sets</b>: completion and missing card numbers</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/deck.jpg" alt="Deck builder"></td>
    <td><img src="docs/screenshots/match.jpg" alt="Match score keeper"></td>
  </tr>
  <tr>
    <td align="center"><b>Deck builder</b>: main deck and sideboard</td>
    <td align="center"><b>Match</b>: life points for 7 card games, or your own rules</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/sync.jpg" alt="Sync and backup"></td>
    <td align="center">
      <img src="docs/screenshots/m_home.jpg" width="47%" alt="Narrow layout, home">
      <img src="docs/screenshots/m_manga.jpg" width="47%" alt="Narrow layout, series">
    </td>
  </tr>
  <tr>
    <td align="center"><b>Sync & Backup</b>: snapshots, Wi-Fi and cloud folder</td>
    <td align="center"><b>Phone layout</b>: the same UI on a narrow screen</td>
  </tr>
</table>

<sub>All screenshots use invented sample data.</sub>

## Download & install

Get the latest version from the **[Releases](../../releases/latest)** page.

### Windows 10 / 11 (64-bit)

1. Download **`KuraSetup-1.0.0.exe`**.
2. Run it. The installer is not code-signed, so Windows may show
   *"Windows protected your PC"*: click **More info → Run anyway**.
3. Follow the wizard (Italian or English). **No administrator rights** are
   needed: Kura installs for your user only, in
   `%LOCALAPPDATA%\Programs\Kura`.
4. Open **Kura** from the Start menu or the desktop shortcut.

To update, run the new installer over the old one. Your collection lives in
`%APPDATA%\Kura` (database `kura.db` and the `photos` folder) and is kept when
you uninstall. Use **Sync & Backup → Export .kura snapshot** for a portable
backup.

### First steps

1. On the home page click **+ New collection** and choose a category.
2. Inside the collection use **+ Add item**, **Search online**, **Scanner**
   or, for manga and comics, **Add series**.
3. Kura starts in your system language; change language and currency in
   **Settings**.

### Optional keys

All keys are entered in **Settings** and stay on your device.

| Key | For |
|---|---|
| Google Gemini (free) or Claude | AI scanner from photos (Pro) |
| eBay developer (Client ID + Secret) | automatic used-market prices (Pro) |
| PriceCharting | prices of video games and cards (Pro) |

Online search, barcode lookup and automatic covers need no key.

### Android

The Android version (Capacitor 8, same UI and core) lives in this repository
but is not part of the release. On Android it works as a companion: it joins
a PC over Wi-Fi by scanning its QR code, shares backups through the system
share sheet and scans barcodes with the camera. See
[Development](#development) to build it.

## How it's built

```
core/        shared logic, plain ES modules (no framework)
├── db/          SQLite schema, migrations, DAO with a sync log
├── domain/      42 category templates, series, ranges, TCG sets, match rules
├── lookup/      online search, barcode and cover sources
├── ai/          photo recognition (Gemini / Claude)
├── pricing/     eBay and PriceCharting, value history
├── importing/   column detection for Excel / CSV import
├── reports/     CSV, Excel tables, PDF reports
├── sync/        .kura snapshots, LWW merge, Wi-Fi and cloud folder sync, Takara import
├── licensing/   Free / Pro gate, offline keys, Gumroad check
├── i18n/        translation engine and 24 locale files
└── tests/       80 unit tests (node:test)
platform/    adapters: electron/ (IPC through the preload) and capacitor/ (Android)
ui/          the interface: index.html, theme/kura.css, views/
desktop/     Electron main process, preload, Wi-Fi sync server, Inno Setup script
tools/       Android build, icon generation, license keys, translation check
android/     Capacitor 8 project (www/ = copy of ui + core + platform)
```

The core never calls Electron or Capacitor directly: every native feature goes
through `platform/`, which has one adapter per system. On Windows the database
uses `better-sqlite3`, with an automatic fallback to Node's built-in
`node:sqlite`.

## Development

Requires Node.js 22 or newer.

```powershell
npm install
npm start          # run the desktop app
npm test           # 80 unit tests on the core logic
```

Pro license keys are checked with a signing key kept in
`core/licensing/secret.local.js`, which is not in the repository (see
`secret.example.js`). Without it the app works, but no Pro key is accepted.

If `better-sqlite3` does not match Electron's ABI after `npm install`, fetch
the Electron build (the app also falls back to `node:sqlite` on its own):

```powershell
cd node_modules/better-sqlite3
npx prebuild-install --runtime=electron --target=<electron version> --arch=x64
```

**Windows installer**

```powershell
npm run build:win                                             # dist/win-unpacked/Kura.exe
& "C:\Program Files (x86)\Inno Setup 6\ISCC.exe" desktop\inno\kura.iss   # dist/KuraSetup-1.0.0.exe
```

**Android** (needs Android Studio and its SDK)

```powershell
node tools/build_android.js       # copy ui/, core/, platform/ into www/
npx cap sync android
cd android; $env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
.\gradlew.bat assembleDebug       # android/app/build/outputs/apk/debug/app-debug.apk
```

**Icons:** `npx electron tools/gen_icons.js` (app icon, Android icons and
splash) and `npx electron tools/gen_ico.js` (Windows `.ico`).

**Translations:** `node tools/translate_batch.js` checks that all 24 locales
have every key.

Developer variables (ignored by the packaged app where noted):
`KURA_PROFILE=x` (separate data folder), `KURA_ROUTE="#/stats"`,
`KURA_MOBILE=1` (narrow window), `KURA_SHOT=file.png` (screenshot and exit),
`KURA_PRO=1` and `KURA_DEV_ACTION=scan|bulk|match` (dev only).

---

<div align="center">
<sub>© 2026 Nobuscimmia. All rights reserved.</sub>
</div>
