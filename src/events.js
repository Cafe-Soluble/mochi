// Random event system. Rolls at most once per load if the player has been
// away >= EVENT_HOURS_REQUIRED. Apply logic lives here (not in content.js)
// so `clamp` and the runtime state shape stay in scope.

import { EVENTS, EVENT_HOURS_REQUIRED } from './content.js';
import { clamp } from './formulas.js';

export function secondsSince(timestamp) {
  return Math.floor(Date.now() / 1000) - timestamp;
}
export function hoursSince(timestamp) {
  return secondsSince(timestamp) / 3600;
}

// Per-event apply effect (instant) or consume-flag marker (deferred).
function applyInstant(state, evId) {
  switch (evId) {
    case 'curious_morning':
      state.stats.mood = clamp(state.stats.mood + 8);
      return true;
    case 'tasty_find':
      state.foodInventory.soup = (state.foodInventory.soup || 0) + 1;
      return true;
    default:
      return false;
  }
}
function armDeferred(state, evId) {
  switch (evId) {
    case 'discount_stall': state.awaitExpendables.discountStall = true; return true;
    case 'cozy_weather':   state.awaitExpendables.cozyWeather   = true; return true;
    case 'quiet_focus':    state.awaitExpendables.quietFocus    = true; return true;
    case 'good_shift':     state.awaitExpendables.goodShift     = { secondsLeft: 300 }; return true;
    default: return false;
  }
}

export function maybeRollEvent(state) {
  if (!state.lastSavedAt) return null;
  const pausedHours = hoursSince(state.lastSavedAt);
  if (pausedHours < EVENT_HOURS_REQUIRED) return null;
  if (state.activeEvent) return null;

  const idx = Math.floor(Math.random() * EVENTS.length);
  const ev = EVENTS[idx];

  const isInstant = !!applyInstant(state, ev.id);
  if (!isInstant) armDeferred(state, ev.id);

  // Instant events consume immediately — no persistent banner.
  if (isInstant) {
    state.activeEvent = null;
    return { ...ev, kind: 'instant' };
  }
  state.activeEvent = {
    id: ev.id,
    name: ev.name,
    desc: ev.desc,
    rolledAt: Math.floor(Date.now() / 1000),
    kind: 'deferred',
  };
  return ev;
}
