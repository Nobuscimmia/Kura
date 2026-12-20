// Statistics: overview tiles, value trend, value-by-collection bars,
// top movers, top items.
import { el, emptyState, fmtEUR, toast } from '../components.js';
import { t } from '../../core/i18n/i18n.js';
import { Collections, Items } from '../../core/db/dao.js';
import { app } from '../app.js';
import { platform } from '../../platform/index.js';
import { lineChart } from '../chart.js';
import { buildCollectionSeries, topMovers } from '../../core/pricing/history.js';

export async function renderStats(view) {
  const [collections, totals] = await Promise.all([Collections.all(), Items.totals()]);

  view.append(
    el('div', { style: 'display:flex;align-items:center;gap:14px;flex-wrap:wrap' },
      el('div', { class: 'page-title' }, '📊 ' + t('stats.title')),
      el('span', { style: 'flex:1' }),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => exportPdf(e.target) }, '📄 ' + t('report.button'))),
    el('div', { class: 'page-sub' }, t('stats.overview')));

  async function exportPdf(btn) {
    const { isPro } = await import('../../core/licensing/gate.js');
    if (!isPro()) { toast(t('pro.feature'), { error: true }); return; }
    btn.disabled = true;
    try {
      const { buildInsuranceReport } = await import('../../core/reports/pdf.js');
      const { fmtDate } = await import('../../core/i18n/i18n.js');
      const cols = [];
      for (const c of await Collections.all()) {
        const items = await Items.byCollection(c.id);
        if (!items.length) continue;
        const subtotal = items.reduce((s, i) => s + ((i.current_value ?? i.purchase_price) || 0) * (i.quantity || 1), 0);
        cols.push({
          name: c.name,
          categoryName: t(app.categoryById(c.category_id)?.name || ''),
          subtotalText: fmtEUR(subtotal),
          items: items.map((i) => ({
            ...i,
            conditionText: i.condition ? t('condition.' + i.condition) : '',
            paidText: i.purchase_price != null ? fmtEUR(i.purchase_price, i.currency) : '',
            valueText: (i.current_value ?? i.purchase_price) != null ? fmtEUR(i.current_value ?? i.purchase_price, i.currency) : '',
          })),
        });
      }
      const tt = await Items.totals();
      const bytes = await buildInsuranceReport({
        dateText: fmtDate(Date.now()),
        collections: cols,
        totals: { items: tt.n, valueText: fmtEUR(tt.value), spentText: fmtEUR(tt.spent) },
        labels: {
          app: 'Kura', title: t('report.title'),
          totalItems: t('home.total_items'), totalValue: t('home.total_value'), totalSpent: t('home.total_spent'),
          item: t('item.name'), condition: t('item.condition'), qty: t('item.quantity'),
          paid: t('item.purchase_price'), value: t('item.current_value'),
          subtotal: t('report.subtotal'), note: t('report.note'),
        },
      });
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      }
      const path = await platform.files.saveBinary(
        `kura-report-${new Date().toISOString().slice(0, 10)}.pdf`, btoa(bin),
        [{ name: 'PDF', extensions: ['pdf'] }]);
      if (path) toast(t('tcg.exported', { path }));
    } catch (err) { toast(String(err.message || err), { error: true }); }
    btn.disabled = false;
  }

  if (!totals.n) {
    view.append(emptyState('統', t('stats.empty'), ''));
    return;
  }

  const gain = totals.value - totals.spent;
  view.append(el('div', { class: 'stat-row' },
    tile('📦', totals.n, t('stats.items')),
    tile('💰', fmtEUR(totals.value), t('home.total_value'), true),
    tile('📈', (gain >= 0 ? '+' : '') + fmtEUR(gain), t('item.gain')),
    tile('⚖️', fmtEUR(totals.n ? totals.value / totals.n : 0), t('stats.avg_value'))));

  // value trend + top movers, from price_history across all items
  const allItems = (await platform.db.all(
    `SELECT id, name, purchase_price, quantity, currency FROM items WHERE deleted_at IS NULL`));
  const historyRows = await platform.db.all(
    `SELECT item_id, value, checked_at FROM price_history WHERE deleted_at IS NULL ORDER BY checked_at`);
  const byItem = {};
  for (const r of historyRows) (byItem[r.item_id] ||= []).push(r);

  const series = buildCollectionSeries(allItems, byItem);
  if (series.length >= 2) {
    view.append(el('div', { class: 'section-title' }, t('price.trend')));
    const chart = lineChart(series, { currency: 'EUR' });
    if (chart) view.append(el('div', { class: 'panel' }, chart));
  }

  const movers = topMovers(allItems, byItem, 5);
  if (movers.length) {
    view.append(el('div', { class: 'section-title' }, t('price.movers')));
    const list = el('div', { class: 'row-list' });
    for (const m of movers) {
      list.append(el('div', { class: 'row', style: 'cursor:pointer', onclick: () => app.go('item/' + m.item.id) },
        el('div', { class: 'row-icon' }, m.delta >= 0 ? '▲' : '▼'),
        el('div', { class: 'row-main' },
          el('div', { class: 'row-title' }, m.item.name),
          el('div', { class: 'row-sub' }, `${fmtEUR(m.from, m.item.currency)} → ${fmtEUR(m.to, m.item.currency)}`)),
        el('span', { class: 'badge ' + (m.delta >= 0 ? 'green' : 'red') },
          `${m.delta >= 0 ? '+' : ''}${m.pct}%`)));
    }
    view.append(list);
  }

  // value by collection
  const withValue = collections.filter((c) => c.total_value > 0)
    .sort((a, b) => b.total_value - a.total_value);
  if (withValue.length) {
    view.append(el('div', { class: 'section-title' }, t('stats.by_collection')));
    const max = withValue[0].total_value;
    const bars = el('div', { class: 'bars panel' });
    withValue.forEach((c, i) => {
      bars.append(el('div', { class: 'bar-line' },
        el('div', { class: 'bar-name' }, `${app.categoryById(c.category_id)?.icon || ''} ${c.name}`),
        el('div', { class: 'bar-track' },
          el('div', { class: 'bar-fill', style: `width:${Math.max(3, (c.total_value / max) * 100)}%;animation-delay:${i * 90}ms` })),
        el('div', { class: 'bar-val' }, fmtEUR(c.total_value))));
    });
    view.append(bars);
  }

  // top 10 items by value
  const top = (await platform.db.all(
    `SELECT i.*, (SELECT filename FROM item_photos p WHERE p.item_id = i.id AND p.deleted_at IS NULL ORDER BY p.is_cover DESC LIMIT 1) AS cover
     FROM items i WHERE i.deleted_at IS NULL AND IFNULL(i.current_value, i.purchase_price) IS NOT NULL
     ORDER BY IFNULL(i.current_value, i.purchase_price) DESC LIMIT 10`));
  if (top.length) {
    view.append(el('div', { class: 'section-title' }, t('stats.top_items')));
    const list = el('div', { class: 'row-list' });
    top.forEach((it, idx) => {
      list.append(el('div', { class: 'row', style: 'cursor:pointer', onclick: () => app.go('item/' + it.id) },
        el('div', { class: 'row-icon' },
          it.cover ? el('img', { src: platform.photos.url(it.cover), style: 'width:100%;height:100%;object-fit:cover;border-radius:11px' }) : `#${idx + 1}`),
        el('div', { class: 'row-main' },
          el('div', { class: 'row-title' }, it.name),
          el('div', { class: 'row-sub' }, it.condition ? t('condition.' + it.condition) : '')),
        el('div', { class: 'row-end' }, fmtEUR(it.current_value ?? it.purchase_price, it.currency))));
    });
    view.append(list);
  }
}

function tile(icon, value, label, accent = false) {
  return el('div', { class: 'stat-tile' + (accent ? ' accent' : '') },
    el('div', { class: 'stat-icon' }, icon),
    el('div', { class: 'stat-value' }, String(value)),
    el('div', { class: 'stat-label' }, label));
}
