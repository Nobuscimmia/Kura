// Minimal SVG line chart for value history. One series (the title names it,
// no legend), 2px line, recessive grid, area wash, crosshair + tooltip on
// hover, min/max direct labels in text ink - values never wear series color.
import { el } from './components.js';
import { fmtCurrency, fmtDate, locale } from '../core/i18n/i18n.js';

export function lineChart(series, { currency = 'EUR', height = 180 } = {}) {
  if (!series || series.length < 2) return null;
  const W = 720, H = height, PAD = { l: 10, r: 10, t: 14, b: 22 };

  const xs = series.map((p) => p.ts);
  const ys = series.map((p) => p.value);
  const xMin = Math.min(...xs), xMax = Math.max(...xs);
  const yMinRaw = Math.min(...ys), yMaxRaw = Math.max(...ys);
  const yPad = (yMaxRaw - yMinRaw) * 0.12 || yMaxRaw * 0.1 || 1;
  const yMin = Math.max(0, yMinRaw - yPad), yMax = yMaxRaw + yPad;

  const X = (ts) => PAD.l + ((ts - xMin) / (xMax - xMin || 1)) * (W - PAD.l - PAD.r);
  const Y = (v) => PAD.t + (1 - (v - yMin) / (yMax - yMin || 1)) * (H - PAD.t - PAD.b);

  const pts = series.map((p) => `${X(p.ts).toFixed(1)},${Y(p.value).toFixed(1)}`);
  const linePath = 'M' + pts.join(' L');
  const areaPath = `${linePath} L${X(xMax).toFixed(1)},${H - PAD.b} L${X(xMin).toFixed(1)},${H - PAD.b} Z`;

  // recessive grid: 3 horizontal lines
  const gridLines = [0.25, 0.5, 0.75].map((f) => {
    const y = PAD.t + f * (H - PAD.t - PAD.b);
    return `<line x1="${PAD.l}" y1="${y}" x2="${W - PAD.r}" y2="${y}" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>`;
  }).join('');

  const iMax = ys.indexOf(yMaxRaw), iMin = ys.indexOf(yMinRaw);
  const label = (i, anchor) => {
    const x = Math.min(Math.max(X(xs[i]), PAD.l + 30), W - PAD.r - 30);
    const y = anchor === 'top' ? Math.max(Y(ys[i]) - 8, 11) : Math.min(Y(ys[i]) + 16, H - PAD.b - 2);
    return `<text x="${x}" y="${y}" text-anchor="middle" font-size="11" fill="#A8A29A" font-family="inherit">${fmtCurrency(ys[i], currency)}</text>`;
  };

  const wrap = el('div', { class: 'chart-wrap' });
  wrap.innerHTML = `
  <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:${H}px;display:block">
    <defs>
      <linearGradient id="kura-area" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#C79B53" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="#C79B53" stop-opacity="0"/>
      </linearGradient>
    </defs>
    ${gridLines}
    <path d="${areaPath}" fill="url(#kura-area)"/>
    <path d="${linePath}" fill="none" stroke="#C79B53" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    ${label(iMax, 'top')}${iMin !== iMax ? label(iMin, 'bottom') : ''}
    <line class="ch-cross" x1="0" y1="${PAD.t}" x2="0" y2="${H - PAD.b}" stroke="rgba(245,242,234,0.35)" stroke-width="1" visibility="hidden"/>
    <circle class="ch-dot" r="4.5" fill="#C79B53" stroke="#14171D" stroke-width="2" visibility="hidden"/>
    <text x="${PAD.l}" y="${H - 6}" font-size="10" fill="#6E6A63">${fmtDate(xMin)}</text>
    <text x="${W - PAD.r}" y="${H - 6}" text-anchor="end" font-size="10" fill="#6E6A63">${fmtDate(xMax)}</text>
  </svg>`;

  const tooltip = el('div', { class: 'chart-tip hidden' });
  wrap.append(tooltip);

  const svg = wrap.querySelector('svg');
  const cross = wrap.querySelector('.ch-cross');
  const dot = wrap.querySelector('.ch-dot');

  svg.addEventListener('mousemove', (e) => {
    const rect = svg.getBoundingClientRect();
    const vx = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0, bestD = Infinity;
    series.forEach((p, i) => {
      const d = Math.abs(X(p.ts) - vx);
      if (d < bestD) { bestD = d; best = i; }
    });
    const p = series[best];
    cross.setAttribute('x1', X(p.ts)); cross.setAttribute('x2', X(p.ts));
    cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', X(p.ts)); dot.setAttribute('cy', Y(p.value));
    dot.setAttribute('visibility', 'visible');
    tooltip.classList.remove('hidden');
    tooltip.textContent = `${fmtDate(p.ts)} · ${fmtCurrency(p.value, currency)}`;
    const px = (X(p.ts) / W) * rect.width;
    tooltip.style.left = `${Math.min(Math.max(px, 60), rect.width - 60)}px`;
  });
  svg.addEventListener('mouseleave', () => {
    cross.setAttribute('visibility', 'hidden');
    dot.setAttribute('visibility', 'hidden');
    tooltip.classList.add('hidden');
  });

  return wrap;
}
