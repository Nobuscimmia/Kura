// Insurance report (v1.5, Pro): a printable inventory of the whole storehouse,
// with per-collection tables and value totals. pdf-lib is pure JS (no native).
import { PDFDocument, StandardFonts, rgb } from '../../node_modules/pdf-lib/dist/pdf-lib.esm.js';

const GOLD = rgb(0.78, 0.61, 0.33);
const INK = rgb(0.12, 0.12, 0.12);
const MUTED = rgb(0.45, 0.45, 0.45);
const A4 = [595.28, 841.89];
const M = 46;                    // page margin
const COLS = [0.44, 0.12, 0.06, 0.19, 0.19]; // name, cond, qty, paid, value

// data: { owner, dateText, collections: [{name, categoryName, items:[...]}],
//         totals: {items, value, spent}, labels: {...i18n strings} }
export async function buildInsuranceReport(data) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = A4[0] - M * 2;

  let page, y;
  const newPage = () => { page = doc.addPage(A4); y = A4[1] - M; };
  const ensure = (h) => { if (y - h < M + 24) { footer(); newPage(); } };
  const text = (s, size, f, color, x, yy) =>
    page.drawText(String(s ?? ''), { x, y: yy, size, font: f, color });
  const clip = (s, size, f, maxW) => {
    let out = String(s ?? '');
    while (out && f.widthOfTextAtSize(out, size) > maxW) out = out.slice(0, -1);
    return out === String(s ?? '') ? out : out.slice(0, -1) + '…';
  };
  const footer = () => {
    const n = doc.getPageCount();
    text(`${data.labels.app} · ${data.dateText}`, 8, font, MUTED, M, M - 18);
    text(String(n), 8, font, MUTED, A4[0] - M - 10, M - 18);
  };

  // ---- cover header
  newPage();
  page.drawRectangle({ x: 0, y: A4[1] - 110, width: A4[0], height: 110, color: rgb(0.035, 0.043, 0.059) });
  text('KURA', 30, bold, GOLD, M, A4[1] - 62);
  text(data.labels.title, 13, font, rgb(0.92, 0.9, 0.86), M, A4[1] - 84);
  y = A4[1] - 140;

  text(data.dateText + (data.owner ? ` · ${data.owner}` : ''), 10, font, MUTED, M, y); y -= 26;
  const stat = (label, value, x) => {
    text(label.toUpperCase(), 8, font, MUTED, x, y);
    text(value, 15, bold, INK, x, y - 17);
  };
  stat(data.labels.totalItems, String(data.totals.items), M);
  stat(data.labels.totalValue, data.totals.valueText, M + W / 3);
  stat(data.labels.totalSpent, data.totals.spentText, M + (W / 3) * 2);
  y -= 48;

  // ---- per-collection tables
  for (const col of data.collections) {
    ensure(60);
    text(col.name, 13, bold, INK, M, y);
    text(col.categoryName || '', 9, font, MUTED, M + bold.widthOfTextAtSize(col.name, 13) + 8, y + 1);
    y -= 8;
    page.drawLine({ start: { x: M, y }, end: { x: A4[0] - M, y }, thickness: 1.2, color: GOLD });
    y -= 14;

    // table header
    const heads = [data.labels.item, data.labels.condition, data.labels.qty, data.labels.paid, data.labels.value];
    let x = M;
    heads.forEach((h, i) => { text(h.toUpperCase(), 7.5, bold, MUTED, x, y); x += COLS[i] * W; });
    y -= 13;

    let subtotal = 0;
    for (const it of col.items) {
      ensure(14);
      const value = it.current_value ?? it.purchase_price;
      subtotal += (value || 0) * (it.quantity || 1);
      const cells = [
        clip(it.name, 9, font, COLS[0] * W - 8),
        it.conditionText || '',
        String(it.quantity || 1),
        it.paidText || '',
        it.valueText || '',
      ];
      x = M;
      cells.forEach((c, i) => { text(c, 9, i === 4 ? bold : font, INK, x, y); x += COLS[i] * W; });
      y -= 13;
    }
    ensure(20);
    y -= 2;
    text(`${data.labels.subtotal}: ${col.subtotalText}`, 10, bold, rgb(0.55, 0.42, 0.2), M + COLS[0] * W, y);
    y -= 26;
  }

  // ---- closing note
  ensure(40);
  text(data.labels.note, 8, font, MUTED, M, y);
  footer();

  return doc.save(); // Uint8Array
}

// Helvetica is WinAnsi-only: drop characters it can't encode (e.g. Japanese)
// so export never throws - CSV/XLSX keep the full Unicode text.
const winAnsi = (s) => String(s ?? '').replace(/[^\x00-\xFF]/g, '?');

// Generic table -> PDF (collection/card list export). aoa = [[headers], ...rows].
export async function buildTablePdf(title, aoa, dateText = '') {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = A4[0] - M * 2;
  const headers = aoa[0] || [];
  const body = aoa.slice(1);
  const colW = W / Math.max(1, headers.length);

  let page, y;
  const newPage = () => { page = doc.addPage(A4); y = A4[1] - M; };
  const clip = (s, size, f) => {
    let out = winAnsi(s);
    while (out && f.widthOfTextAtSize(out, size) > colW - 6) out = out.slice(0, -1);
    return out === winAnsi(s) ? out : out.slice(0, -1) + '…';
  };
  const drawHead = () => {
    let x = M;
    headers.forEach((h) => { page.drawText(clip(h, 7.5, bold).toUpperCase(), { x, y, size: 7.5, font: bold, color: MUTED }); x += colW; });
    y -= 13;
  };

  newPage();
  page.drawRectangle({ x: 0, y: A4[1] - 84, width: A4[0], height: 84, color: rgb(0.035, 0.043, 0.059) });
  page.drawText('KURA', { x: M, y: A4[1] - 46, size: 22, font: bold, color: GOLD });
  page.drawText(winAnsi(title), { x: M, y: A4[1] - 66, size: 12, font, color: rgb(0.92, 0.9, 0.86) });
  y = A4[1] - 108;
  if (dateText) { page.drawText(winAnsi(dateText), { x: M, y, size: 9, font, color: MUTED }); y -= 20; }
  drawHead();
  page.drawLine({ start: { x: M, y: y + 6 }, end: { x: A4[0] - M, y: y + 6 }, thickness: 1, color: GOLD });

  for (const row of body) {
    if (y < M + 20) { newPage(); drawHead(); }
    let x = M;
    row.forEach((c, i) => {
      page.drawText(clip(c, 8.5, font), { x, y, size: 8.5, font: i === 0 ? bold : font, color: INK });
      x += colW;
    });
    y -= 12;
  }
  return doc.save();
}
