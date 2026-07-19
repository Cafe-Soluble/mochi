// Bootstrap: load save, simulate offline, run online tick, wire all UI.

import { makeFreshState, toRuntime } from './state.js';
import { saveState, loadState, startAutosave } from './persistence.js';
import { advanceOneSecond, stopWork } from './simstep.js';
import { simulateOffline } from './offline.js';
import { maybeRollEvent } from './events.js';
import { checkAchievements } from './achievements.js';
import {
  FOODS, FOOD_BY_ID, BOOKS, BOOK_BY_ID, JOBS, JOB_BY_ID, REST_OPTIONS, EVENTS,
} from './content.js';
import {
  clamp, round2, formatTime, formatSecondsLong,
  canStartReading, canStartWorking,
} from './formulas.js';
import {
  renderAll, renderLive, renderHome, renderLibrary, renderJobs, renderShop, renderStats,
  renderEventBanner, renderFeedModal, renderBookPick, renderReadProgressModal,
  renderOfflineSummary, pushToasts,
  openModal, closeModal, isModalOpen,
} from './ui.js';

// ------------------------- Runtime state -------------------------
let state = null;
const nowSec = () => Math.floor(Date.now() / 1000);

// ------------------------- Bootstrap -------------------------
function bootstrap() {
  const loaded = loadState();
  if (loaded) {
    state = toRuntime(loaded);
    state.moneyAccum = state.moneyAccum ?? state.money ?? 0;
    state.money = round2(state.moneyAccum);
    state.stats.affection = state.stats.affection ?? 50;
    state.awaitExpendables = state.awaitExpendables ?? {};
    state.completedBookCounts = state.completedBookCounts ?? {};
    state.feedCount = state.feedCount ?? 0;
    state.lastInteractionAt = state.lastInteractionAt ?? nowSec();
    state.lastSavedAt = state.lastSavedAt ?? nowSec();
    state._timers = null;

    // Run offline simulation.
    const summary = simulateOffline(state, nowSec());
    const achievements = checkAchievements(state);
    if (achievements.length) pushToasts(achievements);

    const rolled = maybeRollEvent(state);
    if (rolled && rolled.kind === 'instant') {
      pushActionToast(`${rolled.name}: ${rolled.desc}`);
    }
    checkAchievements(state);

    if (summary.elapsedSeconds > 0) {
      setTimeout(() => {
        renderOfflineSummary(summary);
        openModal('offline-modal');
      }, 250);
    }
    saveState(state);
    enterGame();
  } else {
    state = makeFreshState();
    state.unlockedBooks = new Set(state.unlockedBooks);
    state.unlockedJobs = new Set(state.unlockedJobs);
    state.awaitExpendables = {};
    state._timers = null;
    showCreation();
  }
}

function showCreation() {
  const screen = document.getElementById('creation-screen');
  screen.classList.remove('hidden');
  const input = document.getElementById('name-input');
  const btn = document.getElementById('name-confirm');
  input.value = input.value || 'Mochi';
  input.focus();
  input.select();
  const submit = () => {
    const raw = (input.value || '').trim();
    if (raw.length < 2) { alert('Please enter at least 2 characters.'); return; }
    if (raw.length > 18) { alert('Name must be 18 characters or fewer.'); return; }
    if (!/^[A-Za-z \-']+$/.test(raw)) { alert('Only letters, spaces, hyphens, and apostrophes allowed.'); return; }
    state.animalName = raw;
    state.createdAt = nowSec();
    state.lastSavedAt = nowSec();
    saveState(state);
    screen.classList.add('hidden');
    enterGame();
  };
  btn.onclick = submit;
  input.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
}

function enterGame() {
  wireTabs();
  wireActions();
  wireModals();
  wireRestButtons();
  renderAll(state);
  startTickLoop();
  startAutosave(() => state);
  window.addEventListener('beforeunload', () => saveState(state));
}

// ------------------------- Tabs -------------------------
function wireTabs() {
  const tabs = document.querySelectorAll('#tabs .tab');
  tabs.forEach(t => t.addEventListener('click', () => {
    document.querySelectorAll('#tabs .tab').forEach(x => x.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(x => x.classList.remove('active'));
    t.classList.add('active');
    const panel = document.querySelector(`.panel[data-panel="${t.dataset.tab}"]`);
    if (panel) panel.classList.add('active');
    renderAll(state);
  }));
}

// ------------------------- Actions -------------------------
function wireActions() {
  document.querySelectorAll('[data-action]').forEach(btn => {
    btn.addEventListener('click', () => {
      const a = btn.dataset.action;
      if (a === 'open-feed') {
        if (state.state !== 'idle_home') { openModal('feed-modal'); renderFeedModal(state); /* banner was shown earlier */ ; return; }
        openModal('feed-modal'); renderFeedModal(state);
      }
      else if (a === 'open-read') {
        openModal('book-pick-modal'); renderBookPick(state);
      }
      else if (a === 'open-work') {
        switchToTab('jobs');
      }
      else if (a === 'open-rest') {
        openModal('rest-modal');
      }
      saveState(state);
    });
  });
}

function switchToTab(tab) {
  const t = document.querySelector(`.tab[data-tab="${tab}"]`);
  if (t) t.click();
}

// ------------------------- Modals -------------------------
function wireModals() {
  document.querySelectorAll('[data-close]').forEach(el =>
    el.addEventListener('click', (e) => {
      const m = el.closest('.modal') || el.closest('.modal-screen');
      if (m) m.classList.add('hidden');
    })
  );
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal:not(.hidden)').forEach(m => m.classList.add('hidden'));
    }
  });

  document.getElementById('cancel-reading').addEventListener('click', () => {
    if (state.state !== 'reading') return;
    cancelReading(true);
    closeModal('read-progress-modal');
    saveState(state);
    renderAll(state);
  });

  // Tap on active reading book card (in library) shows progress modal.
  // Library cards already have the cancel button, so that's redundant.
}

// ------------------------- Rest buttons -------------------------
function wireRestButtons() {
  document.getElementById('rest-short').addEventListener('click', () => startRest('short'));
  document.getElementById('rest-full').addEventListener('click', () => startRest('full'));
  document.getElementById('cancel-rest-btn').addEventListener('click', () => cancelRestInline());
  document.getElementById('bring-home-btn').addEventListener('click', () => bringHomeInline());
  document.getElementById('cancel-reading-home-btn').addEventListener('click', () => cancelReadingInline());
}
function cancelRestInline() {
  if (state.state !== 'resting') return;
  completeRestCancelled(state);
  saveState(state);
  renderAll(state);
}
function bringHomeInline() {
  if (state.state !== 'working') return;
  bringHome();
}
function cancelReadingInline() {
  if (state.state !== 'reading') return;
  cancelReading(true);
  saveState(state);
  renderAll(state);
}

// ------------------------- Reading -------------------------
function startReading(bookId) {
  if (state.state !== 'idle_home') return;
  if (!canStartReading(state.stats)) return;
  const book = BOOK_BY_ID[bookId];
  if (!book || !state.unlockedBooks.has(bookId)) return;
  if (state.generalLevel < book.reqLevel) return;
  if (book.reqDomainLevel && state.domains[book.reqDomainLevel[0]].level < book.reqDomainLevel[1]) return;

  state.state = 'reading';
  state.stateStartedAt = nowSec();
  state.currentBookId = bookId;
  state.currentReadingProgress = 0;
  state._timers = null; // reset decay timers
  saveState(state);
  renderAll(state);
}
function cancelReading(userInitiated = true) {
  // Per spec: zero rewards on cancel regardless of progress.
  state.state = 'idle_home';
  state.stateStartedAt = nowSec();
  state.currentBookId = null;
  state.currentReadingProgress = 0;
  state._timers = null;
  if (userInitiated) pushActionToast('Reading cancelled — no rewards granted.');
}

// ------------------------- Work -------------------------
function startWorking(jobId) {
  if (state.state !== 'idle_home') return;
  if (!canStartWorking(state.stats)) return;
  if (!state.unlockedJobs.has(jobId)) return;
  state.state = 'working';
  state.stateStartedAt = nowSec();
  state.currentJobId = jobId;
  state._timers = null;
  saveState(state);
  renderAll(state);
}
function bringHome() {
  stopWork(state);
  saveState(state);
  renderAll(state);
}

// ------------------------- Rest -------------------------
function startRest(kind) {
  if (state.state !== 'idle_home') return;
  const opt = REST_OPTIONS.find(o => o.id === kind);
  if (!opt) return;
  state.state = 'resting';
  state.stateStartedAt = nowSec();
  state.currentRestId = opt.id;
  state.currentRestDuration = opt.duration;
  state.currentRestEndAt = nowSec() + opt.duration;
  state._timers = null;
  closeModal('rest-modal');
  saveState(state);
  renderAll(state);
}
function cancelRest() {
  // No completion bonus; just return home.
  completeRestCancelled(state);
  saveState(state);
  renderAll(state);
}
function completeRestCancelled(state) {
  state.state = 'idle_home';
  state.stateStartedAt = nowSec();
  state.currentRestEndAt = null;
  state.currentRestDuration = null;
  state.currentRestId = null;
  state._timers = null;
}

// ------------------------- Feed -------------------------
window.feedNow = function(foodId) {
  feedNowInner(foodId, /*costMoney*/ false);
};
window.buyFood = function(foodId) {
  const f = FOOD_BY_ID[foodId];
  if (!f) return;
  if (state.money < f.price) { pushActionToast("Not enough money."); return; }
  state.moneyAccum -= f.price;
  state.money = round2(state.moneyAccum);
  state.foodInventory[foodId] = (state.foodInventory[foodId] || 0) + 1;
  saveState(state);
  renderLive(state);
};
window.buyBook = function(bookId, fromShop = false) {
  const b = BOOK_BY_ID[bookId];
  if (!b || state.unlockedBooks.has(bookId)) return;
  const discount = state.awaitExpendables.discountStall ? 0.85 : 1.0;
  const cost = Math.ceil(b.unlockCost * discount);
  if (state.money < cost) { pushActionToast("Not enough money to unlock."); return; }
  state.moneyAccum -= cost;
  state.money = round2(state.moneyAccum);
  state.unlockedBooks.add(bookId);
  if (state.awaitExpendables.discountStall) delete state.awaitExpendables.discountStall;
  saveState(state);
  renderAll(state);
};
window.startReading = startReading;
window.startWorking = startWorking;
window.bringHome = bringHome;
window.startRest = startRest;
window.cancelReading = () => { cancelReading(true); closeModal('read-progress-modal'); saveState(state); renderAll(state); };
window.feedNowOnHome = (id) => feedNowInner(id, true);

// Called when the user wants to feed their pet directly from inventory or market.
function feedNowInner(foodId, fromMarket = false) {
  if (state.state !== 'idle_home') { pushActionToast('Pet must be at home to eat.'); return; }
  const f = FOOD_BY_ID[foodId];
  if (!f) return;
  let usedMoney = false;
  if ((state.foodInventory[foodId] || 0) <= 0) {
    if (state.money < f.price) { pushActionToast('No food in inventory and not enough money.'); return; }
    state.moneyAccum -= f.price;
    state.money = round2(state.moneyAccum);
    state.foodInventory[foodId] -= 1;
    usedMoney = true;
  } else {
    state.foodInventory[foodId] -= 1;
  }
  state.stats.hunger = clamp(state.stats.hunger + f.hunger);
  state.stats.mood   = clamp(state.stats.mood   + f.mood);
  state.stats.energy = clamp(state.stats.energy + f.energy);
  if (f.affection) state.stats.affection = clamp(state.stats.affection + f.affection);
  state.feedCount = (state.feedCount || 0) + 1;
  // Also unlock refresh: achievement check
  const newAch = checkAchievements(state);
  if (newAch.length) pushToasts(newAch);
  pushActionToast(`${f.name} served.${usedMoney ? ' (bought + used)' : ''}`);
  saveState(state);
  renderLive(state);
}

// ------------------------- Toast for non-achievement feedback -------------------------
function pushActionToast(text) {
  const container = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = `<strong>ℹ️ Info</strong><small>${text}</small>`;
  container.appendChild(t);
  setTimeout(() => { try { container.removeChild(t); } catch (_) {} }, 2800);
}

// ------------------------- Tick loop -------------------------
function startTickLoop() {
  setInterval(() => {
    // 1. Advance simulation
    advanceOneSecond(state, nowSec());

    // 2. Achievement check (queue-style so multiple unlocks don't pile up)
    const newAch = checkAchievements(state);
    if (newAch.length) queueToasts(newAch);

    // 3. UI repaint (only what is visible)
    renderLive(state);

    // 4. Auto-save on important transitions is handled by the 10s autosave + critical-path saves.
    // Per-second money/progress changes are tolerable to lose in a tab close.
  }, 1000);
}

// Expose for debugging in browser console
window._state = () => state;

// Run
bootstrap();
