// Achievement evaluation. Each predicate maps the current state to a boolean.
// We return a list of newly-unlocked ids so callers can update unlocked set + fire toasts.

import { ACHIEVEMENTS } from './content.js';

export function checkAchievements(state) {
  const newly = [];
  for (const ach of ACHIEVEMENTS) {
    if (state.achievements[ach.id]) continue;
    if (predicates[ach.id] && predicates[ach.id](state)) {
      state.achievements[ach.id] = true;
      newly.push(ach);
    }
  }
  return newly;
}

const predicates = {
  first_meal:    (s) => (s.feedCount || 0) >= 1,
  first_lesson:  (s) => s.totalBooksRead >= 1,
  first_wage:    (s) => s.totalMoneyEarned >= 10,
  busy_paws:     (s) => s.totalWorkSeconds >= 600,
  bookworm:      (s) => s.totalBooksRead >= 10,
  scholar_cub:   (s) => s.generalLevel >= 5,
  junior_sci:    (s) => s.domains.science.level >= 3,
  green_friend:  (s) => s.domains.nature.level >= 3,
  tiny_merchant: (s) => s.domains.commerce.level >= 3,
  crafty_hands:  (s) => s.domains.craft.level >= 3,
  culture_lover: (s) => s.domains.culture.level >= 3,
  silver_tongue: (s) => s.domains.language.level >= 3,
  well_fed:      (s) => s.stats.hunger >= 100,
  bright_mood:   (s) => s.stats.mood >= 100,
  full_energy:   (s) => s.stats.energy >= 100,
  caring_friend: (s) => s.stats.affection >= 50,
  specialist:    (s) => s.unlockedJobs.size >= 4,
  librarian:     (s) => s.unlockedBooks.size >= 8,
  tireless:      (s) => s.totalWorkSeconds >= 3600,
  learned_fox:   (s) => s.generalLevel >= 12,
};

export function countUnlocked(state) {
  return Object.keys(state.achievements).length;
}
