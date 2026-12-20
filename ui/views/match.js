// TCG match mode (life counter): pick a game, track life points and
// per-game counters (poison, commander damage, prizes, lore...) per player.
// State lives in this module so navigating away and back resumes the match.
import { el, toast, confirmModal } from '../components.js';
import { t } from '../../core/i18n/i18n.js';
import { GAME_PRESETS, presetByKey, createMatch, adjust, halve, undo } from '../../core/domain/match.js';
import { app } from '../app.js';

let live = null;     // running match (survives route changes)
let flipped = false; // rotate the top panel for face-to-face play (mobile)

export async function renderMatch(view, collectionId) {
  if (!live && app.deviceInfo?.devAction === 'match') // dev screenshot aid
    live = createMatch(presetByKey('commander'), 2);
  const back = () => app.go(collectionId ? 'collection/' + collectionId : 'home');
  const paint = () => {
    view.replaceChildren();
    if (live) paintBoard(view, paint, back);
    else paintSetup(view, paint, back);
  };
  paint();
}

// ---- setup -------------------------------------------------------------------
function paintSetup(view, paint, back) {
  const state = { key: 'magic', players: 2, life: 20 };

  view.append(el('div', { class: 'back-link', html: '&#8592;', onclick: back }, ' ' + t('nav.home')));
  view.append(
    el('div', { class: 'page-title' }, '⚔️ ' + t('match.title')),
    el('div', { class: 'page-sub' }, t('match.sub')));

  const grid = el('div', { class: 'match-games' });
  const playersRow = el('div', { class: 'match-setup-row' });
  const lifeRow = el('div', { class: 'match-setup-row' });

  const refresh = () => {
    const preset = presetByKey(state.key);
    grid.querySelectorAll('.match-game').forEach((n) =>
      n.classList.toggle('active', n.dataset.key === state.key));

    playersRow.replaceChildren();
    const [min, max] = preset.players;
    state.players = Math.max(min, Math.min(max, state.players));
    if (max > min) {
      playersRow.append(el('label', {}, t('match.players')));
      for (let n = min; n <= max; n++) {
        playersRow.append(el('button', {
          class: 'chip' + (state.players === n ? ' active' : ''),
          onclick: () => { state.players = n; refresh(); },
        }, String(n)));
      }
    }
    lifeRow.replaceChildren();
    if (preset.key === 'custom') {
      lifeRow.append(
        el('label', {}, t('match.start_life')),
        el('input', {
          class: 'input', type: 'number', min: '1', value: state.life,
          style: 'max-width:120px',
          oninput: (e) => (state.life = Math.max(1, Number(e.target.value) || 20)),
        }));
    }
  };

  for (const p of GAME_PRESETS) {
    grid.append(el('div', {
      class: 'match-game glass', 'data-key': p.key,
      onclick: () => { state.key = p.key; refresh(); },
    },
      el('div', { class: 'mg-icon' }, p.icon),
      el('div', { class: 'mg-name' }, p.key === 'custom' ? t('match.custom') : p.name),
      el('div', { class: 'mg-sub' },
        p.countUp ? t('match.win_at', { n: p.target })
          : `${t(p.lifeLabel || 'match.life')}: ${p.life}`)));
  }

  view.append(el('div', { class: 'section-title' }, t('match.choose_game')), grid, playersRow, lifeRow);
  refresh();
  view.append(el('div', { style: 'margin-top:22px' },
    el('button', { class: 'btn btn-gold', onclick: () => {
      const preset = { ...presetByKey(state.key) };
      if (preset.key === 'custom') preset.life = state.life;
      live = createMatch(preset, state.players);
      paint();
    } }, '⚔️ ' + t('match.start'))));
}

// ---- board -------------------------------------------------------------------
function paintBoard(view, paint, back) {
  const m = live;
  const preset = m.preset;
  const two = m.players.length === 2;

  const bar = el('div', { class: 'match-bar' },
    el('div', { class: 'back-link', html: '&#8592;', style: 'margin:0',
      onclick: () => confirmModal(t('match.reset'), t('match.reset_confirm'), () => { live = null; paint(); }) },
      ' ' + (preset.key === 'custom' ? t('match.custom') : preset.name)),
    el('span', { style: 'flex:1' }),
    el('button', { class: 'icon-btn', html: '↩', title: t('match.undo'),
      onclick: () => { undo(m); paint(); } }),
    el('button', { class: 'icon-btn', onclick: () =>
      toast('🪙 ' + (Math.random() < 0.5 ? t('match.heads') : t('match.tails'))) }, '🪙'),
    el('button', { class: 'icon-btn', onclick: () =>
      toast('🎲 D6: ' + (1 + Math.floor(Math.random() * 6))) }, '🎲'),
    el('button', { class: 'icon-btn', onclick: () =>
      toast('🎲 D20: ' + (1 + Math.floor(Math.random() * 20))) }, '⚁'),
    two ? el('button', { class: 'icon-btn', html: '⇅',
      onclick: () => { flipped = !flipped; paint(); } }) : null,
    el('button', { class: 'icon-btn', html: '⟳', title: t('match.reset'),
      onclick: () => confirmModal(t('match.reset'), t('match.reset_confirm'), () => {
        live = createMatch(preset, m.players.length, m.players.map((p) => p.name));
        paint();
      }) }));

  const board = el('div', { class: 'match-board players-' + m.players.length });
  m.players.forEach((p, i) => board.append(playerPanel(m, i, paint, two && flipped && i === 0)));

  view.append(bar, board);

  if (m.winner !== null) {
    const name = m.players[m.winner].name || t('match.player', { n: m.winner + 1 });
    view.append(el('div', { class: 'match-winner glass' },
      el('div', { class: 'mw-kanji' }, '勝'),
      el('div', { class: 'mw-text' }, '🏆 ' + t('match.winner', { name })),
      el('div', { style: 'display:flex;gap:10px;justify-content:center' },
        el('button', { class: 'btn btn-sm', onclick: () => { undo(m); paint(); } }, '↩ ' + t('match.undo')),
        el('button', { class: 'btn btn-gold btn-sm', onclick: () => {
          live = createMatch(preset, m.players.length, m.players.map((pl) => pl.name));
          paint();
        } }, t('match.reset')))));
  }
}

function playerPanel(m, i, paint, flip) {
  const p = m.players[i];
  const preset = m.preset;
  const step = { value: preset.steps[0] || 1 };

  const lifeEl = el('div', { class: 'mp-life' }, String(p.life));
  const bump = (delta) => { adjust(m, i, 'life', delta); paint(); };

  const nameEl = el('input', {
    class: 'mp-name', value: p.name, placeholder: t('match.player', { n: i + 1 }),
    oninput: (e) => (p.name = e.target.value),
  });

  const stepsRow = preset.steps.length > 1
    ? el('div', { class: 'mp-steps' }, ...preset.steps.map((s) =>
        el('button', {
          class: 'chip' + (s === step.value ? ' active' : ''),
          onclick: (e) => {
            step.value = s;
            e.target.parentElement.querySelectorAll('.chip').forEach((c) =>
              c.classList.toggle('active', Number(c.textContent) === s));
          },
        }, String(s))))
    : null;

  const countersRow = preset.counters.length
    ? el('div', { class: 'mp-counters' }, ...preset.counters.map((c) =>
        el('div', { class: 'mp-counter' },
          el('span', { class: 'mpc-icon', title: t(c.label) }, c.icon),
          el('button', { class: 'mpc-btn', onclick: () => { adjust(m, i, c.key, -1); paint(); } }, '−'),
          el('b', {}, String(p.counters[c.key] || 0)),
          el('button', { class: 'mpc-btn', onclick: () => { adjust(m, i, c.key, +1); paint(); } }, '+'),
          c.lossAt ? el('span', { class: 'mpc-max' }, '/' + c.lossAt) : null)))
    : null;

  return el('div', { class: 'match-p glass' + (flip ? ' flip' : '') + (p.out ? ' out' : '') },
    el('div', { class: 'mp-head' }, nameEl,
      p.out ? el('span', { class: 'badge red' }, t('match.eliminated')) : null),
    el('div', { class: 'mp-label' }, t(preset.lifeLabel || 'match.life')),
    el('div', { class: 'mp-row' },
      el('button', { class: 'mp-btn minus', onclick: () => bump(-step.value) }, '−'),
      lifeEl,
      el('button', { class: 'mp-btn plus', onclick: () => bump(+step.value) }, '+')),
    stepsRow,
    preset.halve ? el('button', { class: 'btn btn-ghost btn-sm', style: 'margin-top:10px',
      onclick: () => { halve(m, i); paint(); } }, '½ ' + t('match.halve')) : null,
    countersRow);
}
