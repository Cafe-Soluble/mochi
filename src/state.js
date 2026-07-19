// Builds the initial state and exposes helpers used across the rest of the code.
// All mutation lives in dedicated handlers in simstep.js / offline.js / main.js.

import { DOMAINS } from './content.js';
import { clampAll, MAX_GENERAL_LEVEL, MAX_DOMAIN_LEVEL } from './formulas.js';

export const SAVE_VERSION = 1;

// ============================ Init ============================
export function makeFreshState() {
  const now = Math.floor(Date.now() / 1000);
  return {
    version: SAVE_VERSION,
    createdAt: now,
    lastSavedAt: now,
    animalName: null,

    stats: { hunger: 80, energy: 70, mood: 60, affection: 50 },

    // money state
    money: 0,          // stored 2-dec money
    moneyAccum: 0,     // hidden accumulator
    totalMoneyEarned: 0,

    generalXP: 0,
    generalLevel: 1,

    domains: makeFreshDomains(),

    unlockedBooks: ['book_01'],
    completedBookCounts: {},

    unlockedJobs: ['job_01'],

    // Active state
    state: 'idle_home',
    stateStartedAt: now,
    currentBookId: null,
    currentReadingProgress: 0,   // base-seconds completed
    currentJobId: null,
    currentRestEndAt: null,
    currentRestId: null,
    currentRestDuration: null,

    // Inventory
    foodInventory: { kibble: 0, soup: 0, berry: 0, biscuit: 0, meal: 0, feast: 0 },

    // Achievements (keyed map)
    achievements: {},

    // Active event (only set for *deferred* events awaiting consumption)
    activeEvent: null,
    // One-shot enhancement flags consumed by the next matching action.
    awaitExpendables: {},

    // cumulative totals
    totalBooksRead: 0,
    totalWorkSeconds: 0,
    totalReadingSeconds: 0,
    feedCount: 0,

    // Reading session tracking: real elapsed wall-clock seconds for stats.
    currentReadingStartedAt: null,

    // Internal: counters for decay timers (rebuilt on load).
    _timers: null,
    _hungerNeglectStart: null,
    _energyNeglectStart: null,
  };
}

function makeFreshDomains() {
  const out = {};
  for (const id of DOMAINS) {
    out[id] = { level: 1, xp: 0, booksCompleted: 0 };
  }
  return out;
}

// Convert plain array/object nominal state to runtime-friendly Sets.
export function toRuntime(state) {
  state.unlockedBooks = new Set(state.unlockedBooks || ['book_01']);
  state.unlockedJobs  = new Set(state.unlockedJobs  || ['job_01']);
  return state;
}

// ============================ Level-up helpers ============================
function xpRequiredLeftFor(state) {
  // 50 * level^1.4 rounded up; spec §14.
  return Math.ceil(50 * Math.pow(state.generalLevel, 1.4));
}

export function applyGeneralXP(state, rawXP, fromEvent = false) {
  let remaining = Math.max(0, rawXP);
  if (fromEvent && state.awaitExpendables.quietFocus) {
    remaining = Math.ceil(remaining * 1.10);
    delete state.awaitExpendables.quietFocus;
  }
  state.generalXP += remaining;
  let levels = 0;
  while (state.generalLevel < MAX_GENERAL_LEVEL && state.generalXP >= xpRequiredLeftFor(state)) {
    state.generalXP -= xpRequiredLeftFor(state);
    state.generalLevel += 1;
    levels += 1;
  }
  if (state.generalLevel >= MAX_GENERAL_LEVEL) state.generalXP = 0;
  // Each level-up: +3 Mood, +3 Energy, +1 Affection (spec §14).
  for (let i = 0; i < levels; i++) {
    state.stats.mood += 3;
    state.stats.energy += 3;
    state.stats.affection = (state.stats.affection || 0) + 1;
  }
  clampAll(state.stats);
  return levels;
}

export function applyDomainXP(state, domainId, rawXP) {
  const d = state.domains[domainId];
  if (!d) return 0;
  d.xp += rawXP;
  let levels = 0;
  while (d.level < MAX_DOMAIN_LEVEL && d.xp >= Math.ceil(30 * Math.pow(d.level, 1.5))) {
    d.xp -= Math.ceil(30 * Math.pow(d.level, 1.5));
    d.level += 1;
    levels += 1;
  }
  if (d.level >= MAX_DOMAIN_LEVEL) d.xp = 0;
  for (let i = 0; i < levels; i++) state.stats.mood += 1;
  clampAll(state.stats);
  return levels;
}
