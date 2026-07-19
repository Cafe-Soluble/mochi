// Offline simulation. Calls advanceOneSecond() in a deterministic loop for up
// to OFFLINE_CAP_SECONDS using the saved timestamp as the clock so results
// are reproducible independent of system clock jitter.
//
// Emits a Summary object the UI uses in the "While You Were Away" modal.

import { advanceOneSecond } from './simstep.js';
import { OFFLINE_CAP_SECONDS } from './content.js';
import { round2 } from './formulas.js';

// Helper: total general XP ever earned by player = sum of thresholds of all
// completed levels + current XP tank. Used for accurate XP delta tracking
// across level-ups.
function generalXPLifetime(state) {
  let sum = state.generalXP;
  for (let lvl = 1; lvl < state.generalLevel; lvl++) {
    sum += Math.ceil(50 * Math.pow(lvl, 1.4));
  }
  return sum;
}
function domainXPLifetime(state, domainId) {
  let sum = state.domains[domainId].xp;
  for (let lvl = 1; lvl < state.domains[domainId].level; lvl++) {
    sum += Math.ceil(30 * Math.pow(lvl, 1.5));
  }
  return sum;
}

export function simulateOffline(state, nowSecFromCaller = Math.floor(Date.now()/1000)) {
  const lastSavedAt = state.lastSavedAt || nowSecFromCaller;
  let elapsed = nowSecFromCaller - lastSavedAt;
  if (elapsed <= 0) {
    return emptySummary(elapsed, state);
  }
  if (elapsed > OFFLINE_CAP_SECONDS) elapsed = OFFLINE_CAP_SECONDS;

  const xpBefore = generalXPLifetime(state);
  const domainBefore = {};
  for (const d in state.domains) domainBefore[d] = domainXPLifetime(state, d);

  const moneyBefore = state.money;
  const booksBefore = state.totalBooksRead;
  const workBefore = state.totalWorkSeconds;
  const readBefore = state.totalReadingSeconds;
  const hungerBefore = state.stats.hunger;
  const energyBefore = state.stats.energy;
  const moodBefore   = state.stats.mood;
  const affectionBefore = state.stats.affection;

  for (let i = 0; i < elapsed; i++) {
    advanceOneSecond(state, lastSavedAt + i + 1);
  }

  const xpAfter = generalXPLifetime(state);
  const xpGainedTotal = xpAfter - xpBefore;
  const domainGained = {};
  for (const d in state.domains) {
    domainGained[d] = domainXPLifetime(state, d) - domainBefore[d];
  }

  return {
    elapsedSeconds: elapsed,
    capped: (nowSecFromCaller - lastSavedAt) > OFFLINE_CAP_SECONDS,
    booksCompleted: state.totalBooksRead - booksBefore,
    moneyEarned: round2(state.money - moneyBefore),
    xpGained: Math.max(0, xpGainedTotal),
    domainXpGained: domainGained,
    workSeconds: state.totalWorkSeconds - workBefore,
    readingSeconds: state.totalReadingSeconds - readBefore,
    hungerDelta: Math.round(state.stats.hunger - hungerBefore),
    energyDelta: Math.round(state.stats.energy - energyBefore),
    moodDelta: Math.round(state.stats.mood - moodBefore),
    affectionDelta: Math.round(state.stats.affection - affectionBefore),
    finalState: { ...state.stats },
  };
}

function emptySummary(elapsed, state) {
  return {
    elapsedSeconds: Math.max(0, elapsed),
    capped: false,
    booksCompleted: 0,
    moneyEarned: 0,
    xpGained: 0,
    domainXpGained: {},
    workSeconds: 0,
    readingSeconds: 0,
    hungerDelta: 0,
    energyDelta: 0,
    moodDelta: 0,
    affectionDelta: 0,
    finalState: { ...state.stats },
  };
}
