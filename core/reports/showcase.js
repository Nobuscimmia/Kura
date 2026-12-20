// Public showcase (v2.0, Pro): a single self-contained HTML page of a
// collection - inline CSS, photos embedded as data URLs - shareable anywhere.
// Pure builder: the UI prepares the data, this returns the HTML string.

export const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// data: { title, categoryName, tagline, dateText,
//         totals: {count, valueText|null},
//         items: [{name, photoDataUrl|null, icon, conditionText, detailText, valueText|null, favorite}],
//         labels: {items, value, generatedWith} }
export function buildShowcaseHtml(data) {
  const e = escapeHtml;
  const cards = data.items.map((it) => `
    <div class="card">
      <div class="cover">${it.photoDataUrl
        ? `<img src="${it.photoDataUrl}" alt="${e(it.name)}" loading="lazy">`
        : `<span class="emoji">${e(it.icon || '📦')}</span>`}</div>
      ${it.favorite ? '<span class="fav">⭐</span>' : ''}
      <div class="body">
        <div class="name">${e(it.name)}</div>
        <div class="sub">${e([it.conditionText, it.detailText].filter(Boolean).join(' · '))}</div>
        ${it.valueText ? `<div class="value">${e(it.valueText)}</div>` : ''}
      </div>
    </div>`).join('\n');

  return `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${e(data.title)} · Kura</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: 'Segoe UI', system-ui, sans-serif; color: #F5F2EA;
    background: radial-gradient(900px 600px at 80% -10%, rgba(199,155,83,.12), transparent 60%), #090B0F;
    min-height: 100vh; padding: 40px 20px 60px;
  }
  .wrap { max-width: 1080px; margin: 0 auto; }
  header { text-align: center; margin-bottom: 34px; }
  .kanji {
    font-size: 64px; line-height: 1.2;
    background: linear-gradient(160deg, #F1C777, #C79B53 55%, #8A6A2F);
    -webkit-background-clip: text; background-clip: text; color: transparent;
    filter: drop-shadow(0 0 24px rgba(199,155,83,.35));
  }
  h1 { font-size: 30px; margin-top: 8px; letter-spacing: -.5px; }
  .cat { color: #A8A29A; font-size: 14px; margin-top: 4px; }
  .stats { display: flex; gap: 14px; justify-content: center; margin-top: 20px; flex-wrap: wrap; }
  .stat {
    padding: 12px 22px; border-radius: 14px;
    background: rgba(20,23,29,.8); border: 1px solid rgba(199,155,83,.18);
  }
  .stat b { display: block; font-size: 20px; color: #F1C777; }
  .stat span { font-size: 11px; color: #A8A29A; text-transform: uppercase; letter-spacing: .8px; }
  .grid {
    display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
    gap: 16px; margin-top: 34px;
  }
  .card {
    position: relative; border-radius: 16px; overflow: hidden;
    background: rgba(20,23,29,.85); border: 1px solid rgba(255,255,255,.06);
    transition: transform .2s, border-color .2s;
  }
  .card:hover { transform: translateY(-4px); border-color: rgba(199,155,83,.4); }
  .cover { height: 170px; display: grid; place-items: center; background: linear-gradient(160deg, rgba(199,155,83,.1), rgba(9,11,15,.4)); }
  .cover img { width: 100%; height: 100%; object-fit: cover; }
  .emoji { font-size: 46px; }
  .fav { position: absolute; top: 10px; right: 10px; filter: drop-shadow(0 2px 6px rgba(0,0,0,.6)); }
  .body { padding: 13px 15px 15px; }
  .name { font-size: 14.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sub { font-size: 12px; color: #A8A29A; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .value { font-size: 13px; font-weight: 700; color: #F1C777; margin-top: 8px; }
  footer { text-align: center; margin-top: 46px; font-size: 12px; color: #6E6A63; }
  footer a { color: #C79B53; text-decoration: none; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div class="kanji">蔵</div>
    <h1>${e(data.title)}</h1>
    <div class="cat">${e(data.categoryName || '')}${data.dateText ? ` · ${e(data.dateText)}` : ''}</div>
    <div class="stats">
      <div class="stat"><b>${data.totals.count}</b><span>${e(data.labels.items)}</span></div>
      ${data.totals.valueText ? `<div class="stat"><b>${e(data.totals.valueText)}</b><span>${e(data.labels.value)}</span></div>` : ''}
    </div>
  </header>
  <div class="grid">
${cards}
  </div>
  <footer>${e(data.labels.generatedWith)} <a href="https://artianova.gumroad.com">Kura 蔵</a> · Nobuscimmia</footer>
</div>
</body>
</html>`;
}
