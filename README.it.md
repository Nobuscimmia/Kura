<div align="center">

<img src="docs/logo.png" width="110" alt="Logo di Kura">

# Kura 蔵

**Il magazzino dei tuoi tesori.**
Un'app per tenere in ordine carte, manga, vinili, action figure e oltre 40 altri
tipi di collezioni, per Windows (con una versione Android dallo stesso codice).

[English](README.md) · **Italiano**

[**⬇ Scarica per Windows**](../../releases/latest) · [Come si installa](#scaricare-e-installare)

![Versione](https://img.shields.io/badge/versione-1.0.0-C9A040)
![Electron](https://img.shields.io/badge/Electron-37-47848F?logo=electron&logoColor=white)
![Capacitor](https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor&logoColor=white)
![Piattaforma](https://img.shields.io/badge/piattaforma-Windows%2010%2F11-444)
![Lingue](https://img.shields.io/badge/lingue-24-444)
![Test](https://img.shields.io/badge/test-80%20superati-2EA043)

<img src="docs/screenshots/home.jpg" width="900" alt="Home di Kura">

</div>

---

## Cos'è

Kura (蔵, *magazzino*) è il successore di Takara 宝: una sola app per tutto
quello che collezioni. Scegli una categoria (carte collezionabili, manga,
vinili, LEGO, monete, orologi, whisky…), aggiungi i pezzi a mano, cercandoli
online, col codice a barre o con una foto, e Kura tiene il conto di cosa hai,
quanto l'hai pagato, quanto vale oggi e cosa ti manca.

La collezione resta sul tuo computer, in un database SQLite locale, con le foto
in una cartella accanto. Non va da nessuna parte, a meno che tu non scelga di
sincronizzarla.

Questa è la **versione 1.0 per Windows**. Lo stesso codice contiene anche la
versione Android (Capacitor 8), che si può compilare dal sorgente; in questa
release non c'è un APK.

## Funzioni principali

| | |
|---|---|
| 🗂️ **42 categorie pronte** | Carte, videogiochi, console, manga, fumetti, libri, vinili, CD, film, action figure, statue, LEGO, Gunpla, monete, banconote, francobolli, orologi, sneaker, vini, whisky, minerali e altro, ognuna con i suoi campi. Con Pro puoi creare categorie tue. |
| 🔎 **Cerca online** | Fonti gratuite, senza chiavi: AniList e Google Books per i manga, Google Books e OpenLibrary per fumetti e libri, iTunes per la musica, Wikipedia per i film e tutto il resto, Scryfall, Pokémon TCG API e YGOPRODeck per le carte. I risultati arrivano con copertina, dati e, per le carte, il prezzo di mercato. |
| 📷 **Scanner** | Codici a barre e ISBN si cercano gratis (Google Books, UPCitemdb). Con Pro un'AI riconosce l'oggetto da una foto, o un intero scaffale in una volta: Google Gemini (piano gratuito) o Claude, con la tua chiave. |
| 📚 **Serie e volumi** | Manga e fumetti si raccolgono in cartelle per serie, divise per edizione (Deluxe, Variant…), con barra di avanzamento e l'elenco dei volumi mancanti. Aggiungi una serie intera con intervalli tipo `1-12, 15`. Le copertine si possono scaricare da sole. |
| 🎴 **Modalità TCG** | Set con completamento e carte mancanti, deck builder con limite di copie e sideboard, raccoglitore scambi per i doppioni e un **segnapunti da tavolo** per le partite (Magic, Commander, Yu-Gi-Oh!, Pokémon, One Piece, Lorcana, Flesh and Blood). |
| 💶 **Valore e statistiche** | Prezzo pagato, valore attuale, guadagno o perdita, grafici del valore nel tempo per oggetto e per tutta la collezione, oggetti che salgono o scendono di più. Con Pro i prezzi si aggiornano da soli da eBay e PriceCharting. |
| 📥 **Importa ed esporta** | Importa qualsiasi file Excel (`.xlsx`) o CSV: Kura riconosce le colonne (intestazioni in italiano o in inglese) e ti fa correggere l'abbinamento prima di importare. Esporta in Excel, CSV o PDF. Con Pro c'è anche il report PDF per l'assicurazione. |
| 🔄 **Backup e sincronizzazione** | Snapshot `.kura` con dati e foto, anche protetti da password (AES-256). Con Pro: sincronizzazione Wi-Fi fra dispositivi con QR code e PIN, oppure tramite una cartella cloud qualsiasi (Dropbox, OneDrive, Google Drive…). Importa i backup di Takara. |
| 🌍 **24 lingue** | Italiano, inglese, giapponese, spagnolo, tedesco, francese, portoghese, olandese, polacco, russo, ucraino, turco, arabo, hindi, indonesiano, vietnamita, thailandese, coreano, cinese (semplificato e tradizionale), svedese, ceco, greco e rumeno. |
| 🎨 **Grafica moderna** | Tema scuro nero e oro con pannelli in vetro, barra laterale su PC e barra in basso su finestre strette e telefoni. |

### Free e Pro

Kura si usa gratis fino a **3 collezioni e 100 oggetti**. Una chiave di licenza
Pro toglie i limiti e sblocca lo scanner AI, le categorie personalizzate, i
prezzi automatici, il report PDF per l'assicurazione e la sincronizzazione
Wi-Fi / cartella cloud. La chiave si inserisce in **Impostazioni → Licenza** e
funziona anche senza internet.

## Schermate

<table>
  <tr>
    <td colspan="2"><img src="docs/screenshots/series.jpg" alt="Pagina della serie"></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><b>Serie</b>: edizioni, avanzamento e volumi mancanti</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/cards.jpg" alt="Collezione di carte"></td>
    <td><img src="docs/screenshots/item.jpg" alt="Scheda dell'oggetto"></td>
  </tr>
  <tr>
    <td align="center"><b>Collezione</b>: set, mazzi, partita, ricerca e scanner</td>
    <td align="center"><b>Oggetto</b>: valore, guadagno e andamento del valore</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/stats.jpg" alt="Statistiche"></td>
    <td><img src="docs/screenshots/sets.jpg" alt="Set TCG"></td>
  </tr>
  <tr>
    <td align="center"><b>Statistiche</b>: valore della collezione nel tempo</td>
    <td align="center"><b>Set</b>: completamento e numeri delle carte mancanti</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/deck.jpg" alt="Deck builder"></td>
    <td><img src="docs/screenshots/match.jpg" alt="Segnapunti partita"></td>
  </tr>
  <tr>
    <td align="center"><b>Deck builder</b>: mazzo principale e sideboard</td>
    <td align="center"><b>Partita</b>: punti vita per 7 giochi di carte, o regole tue</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/sync.jpg" alt="Sync e backup"></td>
    <td align="center">
      <img src="docs/screenshots/m_home.jpg" width="47%" alt="Schermo stretto, home">
      <img src="docs/screenshots/m_manga.jpg" width="47%" alt="Schermo stretto, serie">
    </td>
  </tr>
  <tr>
    <td align="center"><b>Sync & Backup</b>: snapshot, Wi-Fi e cartella cloud</td>
    <td align="center"><b>Formato telefono</b>: la stessa interfaccia su schermo stretto</td>
  </tr>
</table>

<sub>Le schermate sono in inglese e usano dati di esempio inventati. L'app parte nella lingua del sistema e si cambia in Impostazioni.</sub>

## Scaricare e installare

Scarica l'ultima versione dalla pagina **[Releases](../../releases/latest)**.

### Windows 10 / 11 (64 bit)

1. Scarica **`KuraSetup-1.0.0.exe`**.
2. Aprilo. L'installer non è firmato, quindi Windows può mostrare
   *"PC protetto da Windows"*: clicca **Ulteriori informazioni → Esegui comunque**.
3. Segui la procedura (in italiano o in inglese). **Non servono i permessi di
   amministratore**: Kura si installa solo per il tuo utente, in
   `%LOCALAPPDATA%\Programs\Kura`.
4. Apri **Kura** dal menu Start o dall'icona sul desktop.

Per aggiornare basta lanciare il nuovo installer sopra il vecchio. La
collezione sta in `%APPDATA%\Kura` (il database `kura.db` e la cartella
`photos`) e resta anche se disinstalli. Per un backup da portare altrove usa
**Sync & Backup → Esporta snapshot .kura**.

### Primi passi

1. Nella home clicca **+ Nuova collezione** e scegli una categoria.
2. Dentro la collezione usa **+ Aggiungi oggetto**, **Cerca online**,
   **Scanner** oppure, per manga e fumetti, **Aggiungi serie**.
3. Scegli lingua e valuta in **Impostazioni**.

### Chiavi facoltative

Le chiavi si inseriscono in **Impostazioni** e restano sul tuo dispositivo.

| Chiave | Serve per |
|---|---|
| Google Gemini (gratis) o Claude | scanner AI dalle foto (Pro) |
| eBay developer (Client ID + Secret) | prezzi automatici dell'usato (Pro) |
| PriceCharting | prezzi di videogiochi e carte (Pro) |

La ricerca online, i codici a barre e le copertine automatiche non hanno
bisogno di chiavi.

### Android

La versione Android (Capacitor 8, stessa interfaccia e stesso core) è in
questo repository ma non nella release. Su Android fa da compagna del PC: si
collega al PC via Wi-Fi inquadrando il suo QR code, condivide i backup con la
condivisione di sistema e legge i codici a barre con la fotocamera. Per
compilarla vedi [Sviluppo](#sviluppo).

## Com'è fatto

```
core/        logica condivisa, moduli ES semplici (nessun framework)
├── db/          schema SQLite, migrazioni, DAO con registro di sync
├── domain/      42 modelli di categoria, serie, intervalli, set TCG, regole partita
├── lookup/      ricerca online, codici a barre e copertine
├── ai/          riconoscimento da foto (Gemini / Claude)
├── pricing/     eBay e PriceCharting, storico del valore
├── importing/   riconoscimento colonne per import Excel / CSV
├── reports/     CSV, tabelle Excel, report PDF
├── sync/        snapshot .kura, merge LWW, sync Wi-Fi e cartella cloud, import Takara
├── licensing/   Free / Pro, chiavi offline, verifica Gumroad
├── i18n/        motore delle traduzioni e 24 file di lingua
└── tests/       80 test (node:test)
platform/    adattatori: electron/ (IPC tramite preload) e capacitor/ (Android)
ui/          l'interfaccia: index.html, theme/kura.css, views/
desktop/     processo principale Electron, preload, server sync Wi-Fi, script Inno Setup
tools/       build Android, icone, chiavi di licenza, controllo traduzioni
android/     progetto Capacitor 8 (www/ = copia di ui + core + platform)
```

Il core non chiama mai Electron o Capacitor direttamente: ogni funzione del
sistema passa da `platform/`, che ha un adattatore per piattaforma. Su Windows
il database usa `better-sqlite3`, e se manca ripiega da solo su `node:sqlite`
di Node.

## Sviluppo

Serve Node.js 22 o più recente.

```powershell
npm install
npm start          # avvia l'app desktop
npm test           # 80 test sulla logica del core
```

Le chiavi Pro si verificano con una chiave di firma che sta in
`core/licensing/secret.local.js` e non è nel repository (vedi
`secret.example.js`). Senza quel file l'app funziona, ma non accetta chiavi Pro.

Se dopo `npm install` `better-sqlite3` non combacia con l'ABI di Electron,
scarica la versione per Electron (l'app comunque ripiega su `node:sqlite`):

```powershell
cd node_modules/better-sqlite3
npx prebuild-install --runtime=electron --target=<versione di electron> --arch=x64
```

**Installer per Windows**

```powershell
npm run build:win                                             # dist/win-unpacked/Kura.exe
& "C:\Program Files (x86)\Inno Setup 6\ISCC.exe" desktop\inno\kura.iss   # dist/KuraSetup-1.0.0.exe
```

**Android** (servono Android Studio e il suo SDK)

```powershell
node tools/build_android.js       # copia ui/, core/, platform/ in www/
npx cap sync android
cd android; $env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
.\gradlew.bat assembleDebug       # android/app/build/outputs/apk/debug/app-debug.apk
```

**Icone:** `npx electron tools/gen_icons.js` (icona dell'app, icone e splash
Android) e `npx electron tools/gen_ico.js` (il file `.ico` di Windows).

**Traduzioni:** `node tools/translate_batch.js` controlla che tutte le 24
lingue abbiano ogni chiave.

Variabili per lo sviluppo: `KURA_PROFILE=x` (cartella dati separata),
`KURA_ROUTE="#/stats"`, `KURA_MOBILE=1` (finestra stretta),
`KURA_SHOT=file.png` (screenshot e uscita), `KURA_PRO=1` e
`KURA_DEV_ACTION=scan|bulk|match` (solo in sviluppo).

---

<div align="center">
<sub>© 2026 Nobuscimmia. Tutti i diritti riservati.</sub>
</div>
