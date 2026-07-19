// UI rendering. Pure presentation layer. Receives state and renders DOM.

import {
  FOODS, FOOD_BY_ID, BOOKS, BOOK_BY_ID, BOOKS_BY_DOMAIN,
  JOBS, JOB_BY_ID, REST_OPTIONS, ACHIEVEMENTS, EVENTS,
  DOMAINS, DOMAIN_LABEL, DOMAIN_EMOJI, STATE_LABEL,
} from './content.js';
import {
  xpToNextGeneral, xpToNextDomain, clamp, round2,
  formatTime, formatSecondsLong,
  canStartReading, canStartWorking,
} from './formulas.js';
import { readingSpeedMultiplier, workIncomeMultiplier } from './formulas.js';

// ============================ Helpers ============================
function el(tag, attrs = {}, children = []) {
  const e = document.createElement(tag);
  for (const k in attrs) {
    if (k === 'class') e.className = attrs[k];
    else if (k === 'dataset') Object.assign(e.dataset, attrs[k]);
    else if (k === 'style') Object.assign(e.style, attrs[k]);
    else if (k.startsWith('on') && typeof attrs[k] === 'function')
      e.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
    else if (attrs[k] === false || attrs[k] == null) {/* skip */}
    else e.setAttribute(k, attrs[k]);
  }
  for (const c of (Array.isArray(children) ? children : [children])) {
    if (c == null || c === false) continue;
    e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return e;
}
function fmtMoney(v) { return round2(v).toFixed(2); }

// ============================ Portrait expression ============================
export function pickExpression(state) {
  if (state.stats.hunger < 20) return 'hungry';
  if (state.stats.energy < 20) return 'tired';
  if (state.stats.mood >= 70) return 'happy';
  return 'normal';
}

// ============================ Top bar / pulse updates ============================
export function updateTopbar(state) {
  document.getElementById('brand-name').textContent = state.animalName || '—';
  document.getElementById('money-display').textContent = fmtMoney(state.money);

  const expr = pickExpression(state);
  const portrait = document.getElementById('brand-portrait');
  if (portrait.dataset.expr !== expr) {
    portrait.textContent = expr === 'happy' ? '🦊✨' : expr === 'tired' ? '🦊💤' : expr === 'hungry' ? '🦊🍖' : '🦊';
    portrait.dataset.expr = expr;
  }
}

// ============================ Home panel ============================
export function renderHome(state) {
  // Portrait + state label + task timer
  const portrait = document.getElementById('big-portrait');
  const expr = pickExpression(state);
  portrait.className = `big-portrait ${expr}`;

  const stateLabel = document.getElementById('state-label');
  stateLabel.textContent = STATE_LABEL[state.state];
  if (state.state !== 'idle_home') {
    stateLabel.appendChild(el('span', { class: `state-pill ${state.state}` }, state.state));
  }

  const timer = document.getElementById('task-timer');
  timer.textContent = taskTimerText(state);

  // Stats
  renderStat('hunger', state.stats.hunger);
  renderStat('energy', state.stats.energy);
  renderStat('mood', state.stats.mood);
  renderStat('affection', state.stats.affection);

  // Level
  document.getElementById('gen-level').textContent = state.generalLevel;
  document.getElementById('total-books').textContent = state.totalBooksRead;
  const xpNeeded = xpToNextGeneral(state.generalLevel);
  const pct = xpNeeded === Infinity ? 100 : Math.min(100, Math.round((state.generalXP / xpNeeded) * 100));
  const bar = document.getElementById('gen-xp-bar');
  bar.style.width = pct + '%';
  document.getElementById('gen-xp-detail').textContent = xpNeeded === Infinity
    ? 'Max level reached'
    : `${state.generalXP} / ${xpNeeded} XP`;

  // Action context messaging
  document.getElementById('action-context').textContent = actionContextFor(state);

  // Inline context buttons — visible only while the pet is in that state.
  toggleInline('#cancel-rest-btn', state.state === 'resting');
  toggleInline('#bring-home-btn', state.state === 'working');
  toggleInline('#cancel-reading-home-btn', state.state === 'reading');
}
function toggleInline(sel, show) {
  const el = document.querySelector(sel);
  if (!el) return;
  el.classList.toggle('hidden', !show);
}
function statePill(state) {
  return state === 'idle_home' ? '' : `<span class="state-pill ${state}">${state}</span>`;
}
function renderStat(key, value) {
  const v = clamp(value);
  document.getElementById(`${key}-val`).textContent = v;
  document.getElementById(`${key}-bar`).style.width = v + '%';
  // Warning highlight
  const row = document.querySelector(`.stat-row[data-stat="${key}"]`);
  if (row) {
    if ((key === 'hunger' || key === 'energy' || key === 'mood') && v < 20) row.classList.add('warn');
    else row.classList.remove('warn');
  }
}
function taskTimerText(state) {
  if (state.state === 'reading') {
    return `📖 ${state.currentBookId ? BOOK_BY_ID[state.currentBookId].name : ''}  (${readingProgressFmt(state)})`;
  }
  if (state.state === 'working') {
    const job = JOB_BY_ID[state.currentJobId];
    const effSec = job && job.payPerMinute ? job.payPerMinute / 60 * 0 + 1 : 1;
    return `💼 ${job ? job.name : ''} — earning…`;
  }
  if (state.state === 'resting') {
    const remain = Math.max(0, (state.currentRestEndAt || 0) - Math.floor(Date.now()/1000));
    return `🛌 Resting… ${formatTime(remain)} remaining`;
  }
  return '— available —';
}
function readingProgressFmt(state) {
  const b = BOOK_BY_ID[state.currentBookId];
  if (!b) return '—';
  const left = Math.max(0, b.duration - (state.currentReadingProgress || 0));
  return `${formatTime(Math.ceil(left))} left`;
}
function actionContextFor(state) {
  if (state.state === 'idle_home') {
    return 'Pet is home. You can feed, read a book, work, or rest.';
  }
  if (state.state === 'reading') {
    return 'Pet is reading. Cancel from the Library tab to stop early.';
  }
  if (state.state === 'working') {
    return 'Pet is working. Use the Jobs tab to bring them home.';
  }
  if (state.state === 'resting') {
    return 'Pet is resting. Use the Rest modal to wake them up early.';
  }
  return '';
}

// ============================ Library ============================
export function renderLibrary(state) {
  const grid = document.getElementById('book-grid');
  grid.innerHTML = '';
  for (const b of BOOKS) {
    const isUnlocked = state.unlockedBooks.has(b.id);
    const canRead = canReadBook(state, b);
    const isReading = state.state === 'reading' && state.currentBookId === b.id;
    const completedCount = state.completedBookCounts[b.id] || 0;
    const cardClass = isReading ? 'reading' : isUnlocked ? 'unlocked' : 'locked';

    const card = el('div', { class: `book-card ${cardClass}` });
    card.appendChild(el('div', { class: 'book-title' }, `${DOMAIN_EMOJI[b.domain]} ${b.name}`));
    card.appendChild(el('div', { class: 'book-meta' }, `${DOMAIN_LABEL[b.domain]} • ${formatTime(b.duration)}`));
    card.appendChild(renderReqs(b, state));
    card.appendChild(el('div', { class: 'book-rewards' }, `+${b.xp} General XP · +${b.domainXp} ${DOMAIN_LABEL[b.domain]} XP`));

    if (completedCount > 0) {
      card.appendChild(el('div', { class: 'book-meta' }, `Read ${completedCount}×`));
    }
    if (isReading) {
      const pct = Math.min(100, Math.round(((state.currentReadingProgress || 0) / b.duration) * 100));
      card.appendChild(el('div', { class: 'book-progress' }, `Reading… ${pct}%`));
    }
    const actions = el('div', { class: 'book-actions' });
    if (!isUnlocked) {
      const discount = state.awaitExpendables.discountStall ? 0.85 : 1.0;
      const cost = Math.ceil(b.unlockCost * discount);
      const label = discount < 1
        ? `Unlock — ⛁ ${cost} (–15%)`
        : `Unlock — ⛁ ${b.unlockCost}`;
      const btn = el('button', { class: 'btn primary',
        onclick: () => buyBook(b.id) }, label);
      if (state.money < cost) btn.disabled = true;
      actions.appendChild(btn);
    } else if (isReading) {
      actions.appendChild(el('button', { class: 'btn danger',
        onclick: () => cancelReading() }, 'Cancel'));
    } else if (state.state === 'reading') {
      actions.appendChild(el('button', { class: 'btn', disabled: true }, 'Busy…'));
    } else if (state.state === 'working') {
      actions.appendChild(el('button', { class: 'btn', disabled: true }, 'Working…'));
    } else if (state.state === 'resting') {
      actions.appendChild(el('button', { class: 'btn', disabled: true }, 'Resting…'));
    } else {
      const btn = el('button', { class: 'btn primary',
        onclick: () => startReading(b.id), disabled: !canRead }, 'Read');
      actions.appendChild(btn);
    }
    card.appendChild(actions);
    grid.appendChild(card);
  }
}
function renderReqs(b, state) {
  const parts = [];
  if (b.unlockCost > 0) parts.push(`⛁ ${b.unlockCost}`);
  if (b.reqLevel > 1) {
    const ok = state.generalLevel >= b.reqLevel;
    parts.push(`Lv ${b.reqLevel}${ok ? ' ✓' : ''}`);
  }
  if (b.reqDomainLevel) {
    const [dId, need] = b.reqDomainLevel;
    const ok = state.domains[dId].level >= need;
    parts.push(`${DOMAIN_LABEL[dId]} Lv ${need}${ok ? ' ✓' : ` (have ${state.domains[dId].level})`}`);
  }
  return el('div', { class: 'book-meta' }, parts.join(' · '));
}
function canReadBook(state, b) {
  if (!state.unlockedBooks.has(b.id)) return false;
  if (state.generalLevel < b.reqLevel) return false;
  if (b.reqDomainLevel) {
    const [dId, need] = b.reqDomainLevel;
    if (state.domains[dId].level < need) return false;
  }
  if (!canStartReading(state.stats)) return false;
  if (state.state !== 'idle_home') return false;
  return true;
}

// ============================ Jobs ============================
export function renderJobs(state) {
  const current = document.getElementById('job-current');
  if (state.state === 'working' && state.currentJobId) {
    const job = JOB_BY_ID[state.currentJobId];
    const effMult = workIncomeMultiplier(state.stats, state.stats.affection || 0, 1);
    const effPay = job.payPerMinute * effMult;
    current.classList.remove('job-empty');
    current.innerHTML = `Currently working as <strong>${job.name}</strong>. Earned so far: <strong>⛁ ${fmtMoney(state.money)}</strong>. Effective pay rate: <strong>${effPay.toFixed(2)} / min</strong>.`;
  } else {
    current.classList.add('job-empty');
    current.textContent = 'No pet is working right now.';
  }

  const grid = document.getElementById('job-grid');
  grid.innerHTML = '';
  for (const j of JOBS) {
    const unlocked = jobUnlocked(state, j);
    const working = state.state === 'working' && state.currentJobId === j.id;
    const cls = working ? 'working' : unlocked ? '' : 'locked';
    const card = el('div', { class: `job-card ${cls}` });
    card.appendChild(el('div', { class: 'job-title' }, j.name));
    card.appendChild(el('div', { class: 'job-pay' }, `⛁ ${j.payPerMinute.toFixed(2)} / min`));
    card.appendChild(el('div', { class: 'job-meta' }, j.req.books.length === 0 && j.req.domains.length === 0 && j.req.general === 0
      ? 'Available from the start.' : reqsText(j, state)));
    if (unlocked && !working) {
      const inOtherState = state.state === 'reading' || state.state === 'resting' || state.state === 'working';
      const btn = el('button', { class: 'btn primary',
        onclick: () => startWorking(j.id),
        disabled: inOtherState || !canStartWorking(state.stats) }, 'Work');
      card.appendChild(el('div', { class: 'job-actions' }, btn));
    } else if (working) {
      const btn = el('button', { class: 'btn danger',
        onclick: () => bringHome() }, 'Bring Home');
      card.appendChild(el('div', { class: 'job-actions' }, btn));
    }
    grid.appendChild(card);
  }
}
function jobUnlocked(state, j) {
  if (state.unlockedJobs.has(j.id)) return true;
  if (j.unlock(state)) {
    state.unlockedJobs.add(j.id);
    return true;
  }
  return false;
}
function reqsText(j, state) {
  const bits = [];
  for (const bid of j.req.books) {
    const has = state.unlockedBooks.has(bid);
    bits.push(`${BOOK_BY_ID[bid].name}${has ? ' ✓' : ''}`);
  }
  for (const [dId, lv] of j.req.domains) {
    const have = state.domains[dId].level;
    bits.push(`${DOMAIN_LABEL[dId]} Lv ${lv}${have >= lv ? ' ✓' : ` (have ${have})`}`);
  }
  if (j.req.general) bits.push(`General Lv ${j.req.general}${state.generalLevel >= j.req.general ? ' ✓' : ` (have ${state.generalLevel})`}`);
  return 'Requires: ' + bits.join(' · ');
}

// ============================ Shop ============================
export function renderShop(state) {
  const foodGrid = document.getElementById('food-grid');
  foodGrid.innerHTML = '';
  for (const f of FOODS) {
    const owned = state.foodInventory[f.id] || 0;
    const cantBuy = state.money < f.price;
    const isHome = state.state === 'idle_home';
    const card = el('div', { class: 'food-card' });
    card.appendChild(el('div', { class: 'food-name' }, `${f.emoji} ${f.name}`.trim()));
    card.appendChild(el('div', { class: 'food-effects' }, effectsText(f)));
    card.appendChild(el('div', { class: 'food-owned' }, `Owned: ${owned}`));
    const actions = el('div', { class: 'food-actions' });
    actions.appendChild(el('button', { class: 'btn primary',
      onclick: () => buyFood(f.id), disabled: cantBuy }, `⛁ ${f.price}`));
    actions.appendChild(el('button', { class: 'btn',
      onclick: () => feedNow(f.id), disabled: !isHome || owned <= 0 }, 'Feed now'));
    card.appendChild(actions);
    foodGrid.appendChild(card);
  }

  const unlockGrid = document.getElementById('book-unlock-grid');
  unlockGrid.innerHTML = '';
  for (const b of BOOKS.filter(x => !state.unlockedBooks.has(x.id))) {
    const discount = state.awaitExpendables.discountStall ? 0.85 : 1.0;
    const cost = Math.ceil(b.unlockCost * discount);
    const affordable = state.money >= cost;
    const card = el('div', { class: 'food-card' });
    card.appendChild(el('div', { class: 'food-name' }, `📚 ${b.name}`));
    card.appendChild(el('div', { class: 'food-effects' }, reqsText({ req: { books: [], domains: b.reqDomainLevel ? [[b.reqDomainLevel[0], b.reqDomainLevel[1]]] : [], general: b.reqLevel } }, state)));
    card.appendChild(el('div', { class: 'food-meta muted' }, `${DOMAIN_LABEL[b.domain]} • ${formatTime(b.duration)}`));
    const btn = el('button', { class: 'btn primary',
      onclick: () => buyBook(b.id, true), disabled: !affordable }, `Unlock — ⛁ ${cost}`);
    card.appendChild(el('div', { class: 'food-actions' }, btn));
    unlockGrid.appendChild(card);
  }
  // Empty state if no books left to unlock
  if (unlockGrid.childElementCount === 0) {
    unlockGrid.appendChild(el('p', { class: 'muted' }, 'All books unlocked! 🎉'));
  }
}
function effectsText(f) {
  const out = [];
  if (f.hunger)   out.push(`+${f.hunger} Hunger`);
  if (f.mood)     out.push(`+${f.mood} Mood`);
  if (f.energy)   out.push(`+${f.energy} Energy`);
  if (f.affection) out.push(`+${f.affection} Affection`);
  return out.join(' · ');
}

// ============================ Stats Panel ============================
export function renderStats(state) {
  // Domains
  const dg = document.getElementById('domain-grid');
  dg.innerHTML = '';
  for (const d of DOMAINS) {
    const data = state.domains[d];
    const need = xpToNextDomain(data.level);
    const pct = need === Infinity ? 100 : Math.min(100, Math.round((data.xp / need) * 100));
    const row = el('div', { class: 'domain-row' });
    row.appendChild(el('div', { class: 'domain-head' }, [
      el('span', {}, `${DOMAIN_EMOJI[d]} ${DOMAIN_LABEL[d]} Lv ${data.level}`),
      el('span', { class: 'muted' }, need === Infinity ? 'Max' : `${data.xp}/${need}`),
    ]));
    const bar = el('div', { class: 'bar' }, el('div', { class: 'bar-fill purple', style: { width: pct + '%' } }));
    row.appendChild(bar);
    dg.appendChild(row);
  }

  // Achievements
  const ag = document.getElementById('achievement-grid');
  ag.innerHTML = '';
  for (const a of ACHIEVEMENTS) {
    const got = !!state.achievements[a.id];
    const card = el('div', { class: `ach-card ${got ? 'unlocked' : ''}` });
    card.appendChild(el('span', { class: 'ach-title' }, (got ? '🏆 ' : '🔒 ') + a.name));
    card.appendChild(el('span', { class: 'ach-desc' }, a.desc));
    ag.appendChild(card);
  }
  document.getElementById('ach-count').textContent = `(${Object.keys(state.achievements).length}/${ACHIEVEMENTS.length})`;

  // Totals
  document.getElementById('total-books-stat').textContent = state.totalBooksRead;
  document.getElementById('total-reading-time').textContent = formatSecondsLong(state.totalReadingSeconds);
  document.getElementById('total-work-time').textContent = formatSecondsLong(state.totalWorkSeconds);
  document.getElementById('total-money').textContent = fmtMoney(state.totalMoneyEarned);
}

// ============================ Modal helpers ============================
export function openModal(id) {
  const m = document.getElementById(id);
  if (m) m.classList.remove('hidden');
}
export function closeModal(id) {
  const m = document.getElementById(id);
  if (m) m.classList.add('hidden');
}
export function isModalOpen(id) {
  const m = document.getElementById(id);
  return m && !m.classList.contains('hidden');
}

// ============================ Feed modal (in-modal grid) ============================
export function renderFeedModal(state) {
  const grid = document.getElementById('feed-grid');
  grid.innerHTML = '';
  const isHome = state.state === 'idle_home';
  document.getElementById('feed-only-at-home').classList.toggle('hidden', isHome);
  for (const f of FOODS) {
    const owned = state.foodInventory[f.id] || 0;
    const cantBuy = state.money < f.price;
    const cantFeed = !isHome || owned <= 0;
    const card = el('div', { class: 'food-card' });
    card.appendChild(el('div', { class: 'food-name' }, `${f.emoji} ${f.name}`));
    card.appendChild(el('div', { class: 'food-effects' }, effectsText(f)));
    card.appendChild(el('div', { class: 'food-owned' }, `Owned: ${owned}`));
    const actions = el('div', { class: 'food-actions' });
    actions.appendChild(el('button', { class: 'btn',
      onclick: () => { buyFood(f.id); renderFeedModal(state); }, disabled: cantBuy }, `+1 (⛁ ${f.price})`));
    actions.appendChild(el('button', { class: 'btn primary',
      onclick: () => { if (!cantFeed) { feedNow(f.id); closeModal('feed-modal'); } },
      disabled: cantFeed }, 'Feed Now'));
    card.appendChild(actions);
    grid.appendChild(card);
  }
}

// ============================ Book pick modal ============================
export function renderBookPick(state) {
  const grid = document.getElementById('book-pick-grid');
  grid.innerHTML = '';
  document.getElementById('book-pick-restrictions').classList.add('hidden');
  if (state.state !== 'idle_home') {
    document.getElementById('book-pick-restrictions').textContent =
      `Pet must be home to start reading (currently ${STATE_LABEL[state.state]}).`;
    document.getElementById('book-pick-restrictions').classList.remove('hidden');
    return;
  }
  if (!canStartReading(state.stats)) {
    document.getElementById('book-pick-restrictions').textContent =
      `Pet is too tired or hungry to read (Energy ≥ 10, Hunger ≥ 10 required).`;
    document.getElementById('book-pick-restrictions').classList.remove('hidden');
    return;
  }
  for (const b of BOOKS) {
    const isUnlocked = state.unlockedBooks.has(b.id);
    const reqOk = state.generalLevel >= b.reqLevel
      && (!b.reqDomainLevel || state.domains[b.reqDomainLevel[0]].level >= b.reqDomainLevel[1]);
    const card = el('div', { class: `book-card ${isUnlocked && reqOk ? 'unlocked' : 'locked'}` });
    card.appendChild(el('div', { class: 'book-title' }, `${DOMAIN_EMOJI[b.domain]} ${b.name}`));
    card.appendChild(el('div', { class: 'book-meta' }, `${DOMAIN_LABEL[b.domain]} • ${formatTime(b.duration)}`));
    card.appendChild(el('div', { class: 'book-rewards' }, `+${b.xp} General XP · +${b.domainXp} Domain XP`));
    const btn = el('button', { class: 'btn primary',
      onclick: () => { startReading(b.id); closeModal('book-pick-modal'); },
      disabled: !(isUnlocked && reqOk) }, 'Read');
    card.appendChild(el('div', { class: 'book-actions' }, btn));
    grid.appendChild(card);
  }
}

// ============================ Read Progress modal ============================
export function renderReadProgressModal(state) {
  const wrap = document.getElementById('read-progress-content');
  wrap.innerHTML = '';
  const book = BOOK_BY_ID[state.currentBookId];
  if (!book) { wrap.textContent = 'No book in progress.'; return; }
  const pct = Math.min(100, Math.round(((state.currentReadingProgress || 0) / book.duration) * 100));
  wrap.appendChild(el('h3', {}, `${DOMAIN_EMOJI[book.domain]} ${book.name}`));
  wrap.appendChild(el('p', { class: 'muted' }, `${DOMAIN_LABEL[book.domain]} • Reading for ${formatSecondsLong(state.currentReadingProgress || 0)} effective.`));
  const bar = el('div', { class: 'bar' }, el('div', { class: 'bar-fill purple', style: { width: pct + '%' } }));
  wrap.appendChild(bar);
  wrap.appendChild(el('p', { class: 'muted', style: 'margin-top:8px' }, `Done: ${pct}% — rewards pending: +${book.xp} General XP · +${book.domainXp} Domain XP`));
}

// ============================ Achievement toasts ============================
const toastQueue = [];
let toastDraining = false;
export function pushToasts(achievements) {
  for (const a of achievements) {
    const t = el('div', { class: 'toast' });
    t.appendChild(el('strong', {}, `🏆 ${a.name}`));
    t.appendChild(el('small', {}, a.desc));
    toastQueue.push(t);
  }
  drainToastQueue();
}
function drainToastQueue() {
  if (toastDraining) return;
  toastDraining = true;
  const tick = () => {
    const container = document.getElementById('toast-container');
    const next = toastQueue.shift();
    if (next) {
      container.appendChild(next);
      setTimeout(() => { try { container.removeChild(next); } catch (_) {} }, 4200);
    }
    if (toastQueue.length === 0) { toastDraining = false; return; }
    setTimeout(tick, 900);
  };
  tick();
}
export function queueToasts(achievements) {
  pushToasts(achievements);
}

// ============================ Event banner ============================
export function renderEventBanner(state) {
  const banner = document.getElementById('event-banner');
  const text = document.getElementById('event-banner-text');
  if (!state.activeEvent) { banner.classList.add('hidden'); return; }
  const ev = state.activeEvent;
  const emoji = { curious_morning: '🌅', discount_stall: '🏷️', cozy_weather: '🌧️',
                  tasty_find: '🍲', quiet_focus: '🤫', good_shift: '💸' }[ev.id] || '✨';
  banner.classList.remove('hidden');
  text.textContent = `${emoji} ${ev.name}: ${ev.desc}`;
}

// ============================ Offline summary modal ============================
export function renderOfflineSummary(summary) {
  const root = document.getElementById('offline-summary');
  root.innerHTML = '';
  const heading = (text) => el('h3', { style: { marginTop: '14px' } }, text);
  const row = (k, v) => el('li', {}, [el('span', {}, k), el('strong', {}, String(v))]);
  if (summary.elapsedSeconds <= 0) {
    root.appendChild(el('p', { class: 'muted' }, 'You just opened the game. No time has elapsed to simulate.'));
    return;
  }
  root.appendChild(el('p', {}, `You were away for ${formatSecondsLong(summary.elapsedSeconds)}` + (summary.capped ? ' (capped at 12 hours of simulation)' : '') + '.'));
  const list = el('ul', { class: 'totals' });
  list.appendChild(row('📚 Books completed', summary.booksCompleted));
  list.appendChild(row('⛁ Money earned', fmtMoney(summary.moneyEarned)));
  list.appendChild(row('⭐ General XP gained', summary.xpGained));
  const domBits = [];
  for (const d in summary.domainXpGained) {
    if (summary.domainXpGained[d] > 0) {
      domBits.push(`${DOMAIN_LABEL[d]} +${summary.domainXpGained[d]}`);
    }
  }
  list.appendChild(row('📖 Reading time', formatSecondsLong(summary.readingSeconds)));
  list.appendChild(row('💼 Work time', formatSecondsLong(summary.workSeconds)));
  list.appendChild(row('🍖 Hunger Δ', summary.hungerDelta));
  list.appendChild(row('⚡ Energy Δ', summary.energyDelta));
  list.appendChild(row('💜 Mood Δ', summary.moodDelta));
  list.appendChild(row('💗 Affection Δ', summary.affectionDelta));
  root.appendChild(list);
  if (domBits.length) root.appendChild(el('p', { class: 'muted' }, `Domain XP: ${domBits.join(' · ')}`));
}

// ============================ Top-level render dispatch ============================
export function renderAll(state) {
  renderHome(state);
  renderLibrary(state);
  renderJobs(state);
  renderShop(state);
  renderStats(state);
  renderEventBanner(state);
  updateTopbar(state);
}
export function renderLive(state) {
  // Lightweight update called every tick.
  updateTopbar(state);
  renderHome(state);
  // Re-render the visible panel only.
  const active = document.querySelector('.tab.active')?.dataset.tab;
  if (active === 'library') renderLibrary(state);
  if (active === 'jobs') renderJobs(state);
  if (active === 'shop') renderShop(state);
  if (active === 'stats') renderStats(state);
  if (isModalOpen('read-progress-modal')) renderReadProgressModal(state);
}
