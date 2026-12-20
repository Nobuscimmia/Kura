// Kura app shell: init, hash router, navigation.
import { platform } from '../platform/index.js';
import { migrate } from '../core/db/migrate.js';
import { Categories, Meta } from '../core/db/dao.js';
import { seedTemplates } from '../core/domain/templates.js';
import { initI18n, t } from '../core/i18n/i18n.js';
import { initLicense, isPro } from '../core/licensing/gate.js';
import { el, icons } from './components.js';

import { renderHome } from './views/home.js';
import { renderCollection } from './views/collection.js';
import { renderSeries } from './views/series.js';
import { renderItemDetail } from './views/item.js';
import { renderWishlist } from './views/wishlist.js';
import { renderTrade } from './views/trade.js';
import { renderTcgSets } from './views/tcg.js';
import { renderDecks, renderDeck } from './views/decks.js';
import { renderMatch } from './views/match.js';
import { renderStats } from './views/stats.js';
import { renderSync } from './views/sync.js';
import { renderSettings } from './views/settings.js';

const routes = [
  { path: 'home', icon: 'home', label: 'nav.home', render: renderHome },
  { path: 'wishlist', icon: 'heart', label: 'nav.wishlist', render: renderWishlist },
  { path: 'trade', icon: 'swap', label: 'nav.trade', render: renderTrade },
  { path: 'stats', icon: 'chart', label: 'nav.stats', render: renderStats },
  { path: 'sync', icon: 'sync', label: 'nav.sync', render: renderSync },
  { path: 'settings', icon: 'gear', label: 'nav.settings', render: renderSettings },
];

export const app = {
  deviceInfo: null,
  categories: [],
  async refreshCategories() { app.categories = await Categories.all(); },
  categoryById(id) { return app.categories.find((c) => c.id === id); },
  go(path) { location.hash = '#/' + path; },
};

function buildNav() {
  const make = (r) =>
    el('div', {
      class: 'nav-item', 'data-path': r.path,
      onclick: () => app.go(r.path),
      html: icons[r.icon],
    }, el('span', {}, t(r.label)));
  const desktop = document.getElementById('nav-desktop');
  const mobile = document.getElementById('nav-mobile');
  desktop.replaceChildren(...routes.map(make));
  mobile.replaceChildren(...routes.map(make));

  const foot = document.getElementById('sidebar-footer');
  foot.replaceChildren(
    isPro() ? el('div', { class: 'pro-badge' }, '蔵 PRO') : el('span', {}, 'Kura Free'),
    el('div', {}, t('settings.version', { v: app.deviceInfo?.version || '1.0.0' })));
}

function setActive(path) {
  document.querySelectorAll('.nav-item').forEach((n) => {
    n.classList.toggle('active', n.dataset.path === path.split('/')[0]);
  });
}

async function route() {
  const hash = location.hash.replace(/^#\//, '') || 'home';
  const [name, arg, ...rest] = hash.split('/');
  const view = document.getElementById('view');
  view.replaceChildren();
  view.style.animation = 'none';
  void view.offsetHeight; // restart the view-in animation
  view.style.animation = '';

  setActive(['collection', 'item', 'series', 'tcg-sets', 'tcg-decks', 'deck', 'match'].includes(name) ? 'home' : name);
  document.getElementById('fab').classList.add('hidden');

  try {
    if (name === 'collection' && arg) await renderCollection(view, arg);
    else if (name === 'series' && arg && rest.length) await renderSeries(view, arg, decodeURIComponent(rest.join('/')));
    else if (name === 'tcg-sets' && arg) await renderTcgSets(view, arg);
    else if (name === 'tcg-decks' && arg) await renderDecks(view, arg);
    else if (name === 'deck' && arg && rest.length) await renderDeck(view, arg, rest[0]);
    else if (name === 'match') await renderMatch(view, arg);
    else if (name === 'item' && arg) await renderItemDetail(view, arg);
    else {
      const r = routes.find((x) => x.path === name) || routes[0];
      await r.render(view);
    }
  } catch (err) {
    console.error(err);
    view.replaceChildren(el('div', { class: 'empty' },
      el('div', { class: 'empty-title' }, t('common.error')),
      el('div', { class: 'empty-sub' }, String(err?.message || err))));
  }
  document.getElementById('main').scrollTop = 0;
}

async function boot() {
  app.deviceInfo = await platform.device.info();
  await migrate();
  await seedTemplates(Categories);
  await app.refreshCategories();

  const savedLang = await Meta.get('language');
  await initI18n(savedLang || app.deviceInfo.locale);
  await initLicense();

  buildNav();
  window.addEventListener('hashchange', route);
  await route();

  // Android hardware back: navigate back inside the app, minimize from home
  platform.app?.onBack?.(() => {
    const name = location.hash.replace(/^#\//, '').split('/')[0];
    if (name && name !== 'home') history.back();
    else platform.app.minimize();
  });

  document.getElementById('app').classList.remove('hidden');
  setTimeout(() => {
    const splash = document.getElementById('splash');
    splash.classList.add('out');
    setTimeout(() => splash.remove(), 700);
  }, 900);

  // silent cloud-folder sync at boot (Pro, if configured)
  if (isPro()) {
    import('../core/sync/cloud.js').then(async ({ cloudSync, getCloudFolder }) => {
      if (await getCloudFolder()) {
        const r = await cloudSync().catch(() => null);
        if (r?.ok && (r.applied || r.pulled)) await route();
      }
    });
    // scheduled price refresh (v1.3): runs when stale, desktop only
    import('../core/pricing/refresh.js').then(({ maybeAutoRefresh }) =>
      maybeAutoRefresh().catch((e) => console.warn('[kura pricing]', e)));
  }
}

// language switch re-renders everything
export async function reload() {
  buildNav();
  await route();
}

boot().catch((err) => {
  console.error('[kura] boot failed:', err);
  document.getElementById('splash').innerHTML =
    `<div style="color:#F5F2EA;font-family:sans-serif;text-align:center;padding:20px">
       <h2 style="color:#D14A45">Kura non riesce ad avviarsi</h2>
       <pre style="color:#A8A29A;font-size:12px;white-space:pre-wrap">${String(err?.stack || err)}</pre>
     </div>`;
});
