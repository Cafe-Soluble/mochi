// localStorage-based persistence with version + autosave scheduler.
import { SAVE_VERSION } from './state.js';
import { AUTOSAVE_INTERVAL_MS } from './content.js';

const KEY = 'mochi-fox-save-v1';

export function saveState(runtimeState) {
  try {
    const stored = JSON.stringify({
      version: SAVE_VERSION,
      ...toStoredSafe(runtimeState),
    });
    localStorage.setItem(KEY, stored);
    runtimeState.lastSavedAt = Math.floor(Date.now() / 1000);
  } catch (e) {
    console.error('Save failed', e);
  }
}

export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (!obj || obj.version !== SAVE_VERSION) return null;
    return obj;
  } catch (e) {
    console.error('Load failed', e);
    return null;
  }
}

export function hasSave() {
  return !!localStorage.getItem(KEY);
}

export function clearSave() {
  localStorage.removeItem(KEY);
}

// Defensive: ensure Set fields are arrays in the stored snapshot.
function toStoredSafe(state) {
  const out = { ...state };
  if (state.unlockedBooks && !(state.unlockedBooks instanceof Set)) {
    out.unlockedBooks = Array.from(state.unlockedBooks);
  } else if (state.unlockedBooks instanceof Set) {
    out.unlockedBooks = Array.from(state.unlockedBooks);
  }
  if (state.unlockedJobs && !(state.unlockedJobs instanceof Set)) {
    out.unlockedJobs = Array.from(state.unlockedJobs);
  } else if (state.unlockedJobs instanceof Set) {
    out.unlockedJobs = Array.from(state.unlockedJobs);
  }
  delete out._neglectTimer; // recomputed on load
  return out;
}

// Autosave scheduler — single global timer, idempotent.
let autosaveTimer = null;
export function startAutosave(getState) {
  stopAutosave();
  autosaveTimer = setInterval(() => {
    try { saveState(getState()); } catch (_) {}
  }, AUTOSAVE_INTERVAL_MS);
}
export function stopAutosave() {
  if (autosaveTimer) { clearInterval(autosaveTimer); autosaveTimer = null; }
}
