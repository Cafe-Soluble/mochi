// Pure formula functions. No side effects, no DOM access.

export const MIN_GENERAL_LEVEL = 1;
export const MAX_GENERAL_LEVEL = 30;
export const MIN_DOMAIN_LEVEL  = 1;
export const MAX_DOMAIN_LEVEL  = 20;

// XP to next general level (per spec: 50 * level^1.4 rounded up).
export function xpToNextGeneral(level) {
  if (level >= MAX_GENERAL_LEVEL) return Infinity;
  return Math.ceil(50 * Math.pow(level, 1.4));
}

// XP to next domain level (per spec: 30 * level^1.5 rounded up).
export function xpToNextDomain(level) {
  if (level >= MAX_DOMAIN_LEVEL) return Infinity;
  return Math.ceil(30 * Math.pow(level, 1.5));
}

export function clamp(v, min = 0, max = 100) {
  if (v < min) return min;
  if (v > max) return max;
  return v;
}
export function round2(v) { return Math.round(v * 100) / 100; }

// Reading speed multipliers stack multiplicatively.
// Returns >=0 final multiplier; spec lists values, never 0.
export function readingSpeedMultiplier(stats, affection = 0, eventBonus = 1) {
  let m = 1.0;
  // negative penalties
  if (stats.hunger < 10) m *= 0.70;
  else if (stats.hunger < 20) m *= 0.85;
  if (stats.energy < 10) m *= 0.60;
  else if (stats.energy < 20) m *= 0.80;
  if (stats.mood < 10) m *= 0.75;
  else if (stats.mood < 20) m *= 0.90;
  // positive care bonus
  if (stats.hunger >= 80 && stats.energy >= 80 && stats.mood >= 80) m *= 1.10;
  // affection >= 50: reading speed +3%
  if (affection >= 50) m *= 1.03;
  // random event multipliers
  m *= eventBonus;
  return m;
}

// Work income multiplier (analogous).
export function workIncomeMultiplier(stats, affection = 0, eventBonus = 1) {
  let m = 1.0;
  if (stats.hunger < 10) m *= 0.65;
  else if (stats.hunger < 20) m *= 0.85;
  if (stats.energy < 10) m *= 0.50;
  else if (stats.energy < 20) m *= 0.80;
  if (stats.mood < 10) m *= 0.70;
  else if (stats.mood < 20) m *= 0.90;
  if (stats.hunger >= 80 && stats.energy >= 80 && stats.mood >= 80) m *= 1.10;
  if (affection >= 75) m *= 1.03;
  m *= eventBonus;
  return m;
}

// Effective idle mood decay reduction via affection >= 25 (10%).
export function idleMoodReduction(affection) {
  return affection >= 25 ? 0.9 : 1.0;
}

// Start restrictions per spec.
export function canStartReading(stats) {
  return stats.energy >= 10 && stats.hunger >= 10;
}
export function canStartWorking(stats) {
  return stats.energy >= 15 && stats.hunger >= 10;
}

// Stat clamp set used by readers/writers. Centralized here.
export function clampAll(stats) {
  stats.hunger = clamp(stats.hunger);
  stats.energy = clamp(stats.energy);
  stats.mood   = clamp(stats.mood);
  if (stats.affection != null) stats.affection = clamp(stats.affection);
}

// Time formatters: mm:ss under 1h, hh:mm:ss otherwise.
export function formatTime(totalSeconds) {
  totalSeconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}
export function formatSecondsLong(totalSeconds) {
  if (!totalSeconds || totalSeconds < 0) totalSeconds = 0;
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = Math.floor(totalSeconds % 60);
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
