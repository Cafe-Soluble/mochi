// One deterministic per-second step. Both the online tick and the offline
// simulator pass the current simulated `nowSec` (seconds since epoch), so
// every state transition is reproducible. The online ticker calls this once
// every seconds-of-real-time; offline simulation calls it N times in a loop.

import {
  BOOK_BY_ID, JOB_BY_ID, REST_OPTIONS,
} from './content.js';
import {
  readingSpeedMultiplier, workIncomeMultiplier, idleMoodReduction,
  clamp, round2,
} from './formulas.js';
import { applyGeneralXP, applyDomainXP } from './state.js';

// Per-state decay intervals (seconds between -1 / +1 ticks). Hunger/energy/mood
// tick counters accumulate within a state and reset on state transition.
const INTERVALS = {
  idle_home: { hunger: 180, energy: 120, mood: 300, energyGain: true,  moodSign: 'pos_if_fed' },
  reading:   { hunger: 120, energy: 150, mood: 240, energyGain: false, moodSign: 'pos_if_hunger30' },
  working:   { hunger: 90,  energy: 75,  mood: 180, energyGain: false, moodSign: 'neg' },
  resting:   { hunger: 150, energy: 45,  mood: 180, energyGain: true,  moodSign: 'pos' },
};

// Cozy Weather gives +25% energy gain during rest. The cleanest way to make
// that visible with integer stats is to compress the interval from 45s to
// 36s (45/1.25 ~= 36) — equivalent effective rate, observable effect.
function restEnergyInterval(cozy) { return cozy ? Math.round(45 / 1.25) : 45; }

// advanceOneSecond(state, nowSec) → mutates state, returns array of transition events.
export function advanceOneSecond(state, nowSec) {
  const events = [];

  // Reset per-state decay timers whenever the state changes.
  if (!state._timers || state._timers.state !== state.state) {
    state._timers = { state: state.state, hunger: 0, energy: 0, mood: 0 };
  }
  const t = state._timers;
  t.hunger += 1; t.energy += 1; t.mood += 1;
  const iv = INTERVALS[state.state] || INTERVALS.idle_home;

  // Energy interval compresses when Cozy Weather is active (~36s vs 45s)
  // so the +25% bonus is observably faster energy recovery during rest.
  const energyIv = (state.state === 'resting' && state.awaitExpendables.cozyWeather)
    ? restEnergyInterval(true) : iv.energy;

  // 1. Hunger
  if (t.hunger >= iv.hunger) { t.hunger = 0; state.stats.hunger = clamp(state.stats.hunger - 1); }

  // 2. Energy (Cozy bonus handled via interval compression above)
  if (t.energy >= energyIv) {
    t.energy = 0;
    const delta = iv.energyGain ? +1 : -1;
    state.stats.energy = clamp(state.stats.energy + delta);
  }

  // 3. Mood (sign per state)
  if (t.mood >= iv.mood) {
    t.mood = 0;
    let delta = 0;
    if (iv.moodSign === 'pos')                     delta = +1;
    else if (iv.moodSign === 'neg')                delta = -1;
    else if (iv.moodSign === 'pos_if_hunger30')    delta = (state.stats.hunger >= 30) ? +1 : -1;
    else if (iv.moodSign === 'pos_if_fed') {
      const affReduce = idleMoodReduction(state.stats.affection || 0);
      if (state.stats.hunger >= 40 && state.stats.energy >= 40) delta = +1 * affReduce;
      else delta = 0;
    }
    state.stats.mood = clamp(state.stats.mood + delta);
  }

  // 4. Affiliation-neglect timer (deterministic, uses nowSec).
  updateNeglect(state, nowSec);

  // 5. State-specific progress & completion.
  if (state.state === 'reading') {
    const book = BOOK_BY_ID[state.currentBookId];
    if (book) {
      const mult = readingSpeedMultiplier(state.stats, state.stats.affection || 0, 1);
      state.currentReadingProgress = (state.currentReadingProgress || 0) + mult;
      if (state.currentReadingProgress >= book.duration) {
        completeBook(state, nowSec);
        events.push({ type: 'book_completed', bookId: book.id });
      }
    } else {
      state.state = 'idle_home';
      state._timers = null;
    }
  } else if (state.state === 'working') {
    const job = JOB_BY_ID[state.currentJobId];
    if (job) {
      // Good Shift 15% bonus applies while its remaining seconds > 0.
      const goodShift = state.awaitExpendables.goodShift;
      const gsActive = !!(goodShift && (goodShift.secondsLeft || 0) > 0);
      const wMult = workIncomeMultiplier(state.stats, state.stats.affection || 0, 1) * (gsActive ? 1.15 : 1);

      const gain = (job.payPerMinute / 60) * wMult;
      state.moneyAccum += gain;
      state.totalMoneyEarned += gain;
      state.money = round2(state.moneyAccum);
      state.totalWorkSeconds += 1;
      if (goodShift && (goodShift.secondsLeft || 0) > 0) {
        goodShift.secondsLeft -= 1;
        if (goodShift.secondsLeft <= 0) delete state.awaitExpendables.goodShift;
      }
      if (state.stats.hunger <= 0 || state.stats.energy <= 0) {
        stopWork(state);
        events.push({ type: 'work_stopped', reason: 'depleted' });
      }
    } else {
      state.state = 'idle_home';
      state._timers = null;
    }
  } else if (state.state === 'resting') {
    if (state.currentRestEndAt && nowSec >= state.currentRestEndAt) {
      completeRest(state, nowSec);
      events.push({ type: 'rest_completed' });
    }
  }

  return events;
}

// Negative-affection neglect: timer accumulates only while the stat is below 10;
// every 600s we deduct 2 affection and reset the timer.
function updateNeglect(state, nowSec) {
  if (state.stats.hunger < 10) {
    if (state._hungerNeglectStart == null) state._hungerNeglectStart = nowSec;
    if (nowSec - state._hungerNeglectStart >= 600) {
      state.stats.affection = clamp(state.stats.affection - 2);
      state._hungerNeglectStart = nowSec;
    }
  } else state._hungerNeglectStart = null;

  if (state.stats.energy < 10) {
    if (state._energyNeglectStart == null) state._energyNeglectStart = nowSec;
    if (nowSec - state._energyNeglectStart >= 600) {
      state.stats.affection = clamp(state.stats.affection - 2);
      state._energyNeglectStart = nowSec;
    }
  } else state._energyNeglectStart = null;
}

export function completeBook(state, nowSec) {
  const book = BOOK_BY_ID[state.currentBookId];
  // Track actual wall-clock reading time (spec §12: totalReadingTime += actual reading duration).
  const startedAt = state.currentReadingStartedAt ?? state.stateStartedAt ?? nowSec;
  const actualElapsed = Math.max(0, nowSec - startedAt);
  state.totalReadingSeconds += actualElapsed;
  state.completedBookCounts[book.id] = (state.completedBookCounts[book.id] || 0) + 1;
  state.totalBooksRead += 1;
  state.domains[book.domain].booksCompleted = (state.domains[book.domain].booksCompleted || 0) + 1;
  applyDomainXP(state, book.domain, book.domainXp);
  applyGeneralXP(state, book.xp, /*fromEvent*/ true);
  if (state.stats.mood >= 70) state.stats.affection = clamp(state.stats.affection + 1);
  state.state = 'idle_home';
  state.stateStartedAt = nowSec;
  state.currentBookId = null;
  state.currentReadingProgress = 0;
  state.currentReadingStartedAt = null;
  state._timers = null;
}

export function completeRest(state, nowSec) {
  const opt = REST_OPTIONS.find(o => o.id === state.currentRestId) || REST_OPTIONS[0];
  // Award per-second mood gain during rest as well as final bonus (spec §7 + §11).
  if (state.awaitExpendables.cozyWeather) delete state.awaitExpendables.cozyWeather;
  state.stats.mood = clamp(state.stats.mood + opt.moodBonus);
  if (opt.affectionBonus) {
    const bonus = opt.affectionBonus(state);
    if (bonus) state.stats.affection = clamp(state.stats.affection + bonus);
  }
  state.state = 'idle_home';
  state.stateStartedAt = nowSec;
  state.currentRestEndAt = null;
  state.currentRestDuration = null;
  state.currentRestId = null;
  state._timers = null;
}

// Bring home / depletion / cancel.
export function stopWork(state) {
  // Returning-from-work affection bonus if hunger>=30 AND energy>=30.
  if (state.stats.hunger >= 30 && state.stats.energy >= 30) {
    state.stats.affection = clamp(state.stats.affection + 1);
  }
  state.state = 'idle_home';
  state.stateStartedAt = Math.floor(Date.now() / 1000);
  state.currentJobId = null;
  state._timers = null;
}

export function effectiveReadingMult(state) {
  return readingSpeedMultiplier(state.stats, state.stats.affection || 0, 1);
}
export function effectiveIncomeMult(state) {
  let m = workIncomeMultiplier(state.stats, state.stats.affection || 0, 1);
  const gs = state.awaitExpendables.goodShift;
  if (gs && (gs.secondsLeft || 0) > 0) m *= 1.15;
  return m;
}
