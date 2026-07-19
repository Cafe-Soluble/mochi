// All content is data-driven so the UI never hard-codes balance numbers.

// ============================ Reference data tables ============================
export const DOMAINS = ['language', 'science', 'craft', 'nature', 'commerce', 'culture'];
export const DOMAIN_LABEL = {
  language: 'Language',
  science: 'Science',
  craft: 'Craft',
  nature: 'Nature',
  commerce: 'Commerce',
  culture: 'Culture',
};
export const DOMAIN_EMOJI = {
  language: '🗣️',
  science: '🔬',
  craft: '🛠️',
  nature: '🌿',
  commerce: '🏪',
  culture: '🎭',
};

export const STATES = ['idle_home', 'reading', 'working', 'resting'];
export const STATE_LABEL = {
  idle_home: 'Idle at Home',
  reading: 'Reading',
  working: 'Working',
  resting: 'Resting',
};

// ============================ Foods ============================
export const FOODS = [
  { id: 'kibble',     name: 'Dry Kibble',     price: 5,  hunger: 20, mood: 0,  energy: 0,  affection: 0,  emoji: '🥣' },
  { id: 'soup',       name: 'Warm Soup',      price: 12, hunger: 35, mood: 5,  energy: 0,  affection: 0,  emoji: '🍲' },
  { id: 'berry',      name: 'Berry Snack',    price: 10, hunger: 10, mood: 12, energy: 0,  affection: 0,  emoji: '🍓' },
  { id: 'biscuit',    name: 'Energy Biscuit', price: 18, hunger: 15, mood: 0,  energy: 12, affection: 0,  emoji: '🍪' },
  { id: 'meal',       name: 'Balanced Meal',  price: 25, hunger: 40, mood: 8,  energy: 8,  affection: 0,  emoji: '🍱' },
  { id: 'feast',      name: 'Favorite Feast', price: 60, hunger: 60, mood: 20, energy: 15, affection: 3,  emoji: '🍰' },
];
export const FOOD_BY_ID = Object.fromEntries(FOODS.map(f => [f.id, f]));

// ============================ Books ============================
// Domain requirement is encoded by (domainId, level). null means open.
export const BOOKS = [
  { id: 'book_01', name: 'Alphabet Cards',        domain: 'language', unlockCost: 0,   reqLevel: 1,  reqDomainLevel: null, duration: 30,   xp: 8,  domainXp: 12 },
  { id: 'book_02', name: 'Picture Stories',       domain: 'language', unlockCost: 25,  reqLevel: 2,  reqDomainLevel: null, duration: 45,   xp: 12, domainXp: 16 },
  { id: 'book_03', name: 'Counting for Paws',     domain: 'science',  unlockCost: 40,  reqLevel: 3,  reqDomainLevel: null, duration: 60,   xp: 16, domainXp: 18 },
  { id: 'book_04', name: 'Tiny Garden Guide',     domain: 'nature',   unlockCost: 60,  reqLevel: 4,  reqDomainLevel: null, duration: 90,   xp: 20, domainXp: 22 },
  { id: 'book_05', name: 'Handy Little Tools',    domain: 'craft',    unlockCost: 90,  reqLevel: 5,  reqDomainLevel: null, duration: 120,  xp: 26, domainXp: 26 },
  { id: 'book_06', name: 'Market Basics',         domain: 'commerce', unlockCost: 130, reqLevel: 6,  reqDomainLevel: null, duration: 150,  xp: 30, domainXp: 30 },
  { id: 'book_07', name: 'Songs and Legends',     domain: 'culture',  unlockCost: 180, reqLevel: 7,  reqDomainLevel: null, duration: 210,  xp: 36, domainXp: 34 },
  { id: 'book_08', name: 'Lab Notes for Beginners', domain: 'science',  unlockCost: 250, reqLevel: 8,  reqDomainLevel: ['science', 3],  duration: 300,  xp: 44, domainXp: 42 },
  { id: 'book_09', name: 'Orchard Care Manual',   domain: 'nature',   unlockCost: 320, reqLevel: 10, reqDomainLevel: ['nature', 3],  duration: 420,  xp: 54, domainXp: 50 },
  { id: 'book_10', name: 'Trade and Bargaining',  domain: 'commerce', unlockCost: 420, reqLevel: 12, reqDomainLevel: ['commerce', 4], duration: 600, xp: 66, domainXp: 60 },
  { id: 'book_11', name: 'Precision Mechanisms', domain: 'craft',    unlockCost: 560, reqLevel: 14, reqDomainLevel: ['craft', 4],   duration: 900, xp: 82, domainXp: 74 },
  { id: 'book_12', name: 'Grand Encyclopedia',    domain: 'culture',  unlockCost: 750, reqLevel: 16, reqDomainLevel: ['culture', 5], duration: 1200, xp: 100, domainXp: 90 },
];
export const BOOK_BY_ID = Object.fromEntries(BOOKS.map(b => [b.id, b]));
export const BOOKS_BY_DOMAIN = (() => {
  const out = {};
  for (const d of DOMAINS) out[d] = [];
  for (const b of BOOKS) out[b.domain].push(b);
  for (const d of DOMAINS) out[d].sort((a, b) => a.duration - b.duration);
  return out;
})();

// ============================ Jobs ============================
// Job unlocks are functions of state (bookUnlocks + domain levels + general level)
export const JOBS = [
  { id: 'job_01', name: 'Market Helper',     payPerMinute: 2.0, unlock: () => true,
    req: { books: [], domains: [], general: 0 } },
  { id: 'job_02', name: 'Library Assistant', payPerMinute: 3.2, unlock: s => s.unlockedBooks.has('book_02') && s.domains.language.level >= 2,
    req: { books: ['book_02'], domains: [['language', 2]], general: 0 } },
  { id: 'job_03', name: 'Garden Helper',     payPerMinute: 4.1, unlock: s => s.unlockedBooks.has('book_04') && s.domains.nature.level >= 2,
    req: { books: ['book_04'], domains: [['nature', 2]], general: 0 } },
  { id: 'job_04', name: 'Workshop Apprentice', payPerMinute: 5.0, unlock: s => s.unlockedBooks.has('book_05') && s.domains.craft.level >= 2,
    req: { books: ['book_05'], domains: [['craft', 2]], general: 0 } },
  { id: 'job_05', name: 'Street Vendor',     payPerMinute: 6.2, unlock: s => s.unlockedBooks.has('book_06') && s.domains.commerce.level >= 2,
    req: { books: ['book_06'], domains: [['commerce', 2]], general: 0 } },
  { id: 'job_06', name: 'Museum Guide',      payPerMinute: 7.6, unlock: s => s.unlockedBooks.has('book_07') && s.domains.culture.level >= 3,
    req: { books: ['book_07'], domains: [['culture', 3]], general: 0 } },
  { id: 'job_07', name: 'Lab Assistant',      payPerMinute: 9.5, unlock: s => s.unlockedBooks.has('book_08') && s.domains.science.level >= 4,
    req: { books: ['book_08'], domains: [['science', 4]], general: 0 } },
  { id: 'job_08', name: 'Archive Curator',   payPerMinute: 12.0,
    unlock: s => s.unlockedBooks.has('book_12') && s.domains.language.level >= 5 && s.domains.culture.level >= 5 && s.generalLevel >= 16,
    req: { books: ['book_12'], domains: [['language', 5], ['culture', 5]], general: 16 } },
];
export const JOB_BY_ID = Object.fromEntries(JOBS.map(j => [j.id, j]));

// ============================ Rest options ============================
export const REST_OPTIONS = [
  { id: 'short', name: 'Short Nap', duration: 300, moodBonus: 4,  affectionBonus: (s) => 0 },
  { id: 'full',  name: 'Full Rest',  duration: 900, moodBonus: 10, affectionBonus: (s) => (s.stats.hunger >= 30 ? 1 : 0) },
];

// ============================ Achievements ============================
export const ACHIEVEMENTS = [
  { id: 'first_meal',     name: 'First Meal',         desc: 'Feed your pet once.' },
  { id: 'first_lesson',   name: 'First Lesson',       desc: 'Complete 1 book.' },
  { id: 'first_wage',     name: 'First Wage',         desc: 'Earn 10 money total.' },
  { id: 'busy_paws',      name: 'Busy Paws',          desc: 'Work for 600 total seconds.' },
  { id: 'bookworm',       name: 'Bookworm',           desc: 'Complete 10 books.' },
  { id: 'scholar_cub',    name: 'Scholar Cub',        desc: 'Reach General Level 5.' },
  { id: 'junior_sci',     name: 'Junior Scientist',   desc: 'Reach Science Level 3.' },
  { id: 'green_friend',   name: 'Green Friend',       desc: 'Reach Nature Level 3.' },
  { id: 'tiny_merchant',  name: 'Tiny Merchant',      desc: 'Reach Commerce Level 3.' },
  { id: 'crafty_hands',   name: 'Crafty Hands',       desc: 'Reach Craft Level 3.' },
  { id: 'culture_lover',  name: 'Culture Lover',      desc: 'Reach Culture Level 3.' },
  { id: 'silver_tongue',  name: 'Silver Tongue',      desc: 'Reach Language Level 3.' },
  { id: 'well_fed',       name: 'Well Fed',           desc: 'Reach Hunger 100.' },
  { id: 'bright_mood',    name: 'Bright Mood',        desc: 'Reach Mood 100.' },
  { id: 'full_energy',    name: 'Full of Energy',     desc: 'Reach Energy 100.' },
  { id: 'caring_friend',  name: 'Caring Friend',      desc: 'Reach Affection 50.' },
  { id: 'specialist',     name: 'Specialist Worker',  desc: 'Unlock 4 jobs.' },
  { id: 'librarian',      name: 'Librarian',          desc: 'Unlock 8 books.' },
  { id: 'tireless',       name: 'Tireless',           desc: 'Accumulate 3600 total work seconds.' },
  { id: 'learned_fox',    name: 'Learned Fox',        desc: 'Reach General Level 12.' },
];

// ============================ Random events ============================
// Catalog only. Apply/consume logic lives in events.js so `clamp` and the
// runtime state shape are available without leaking module-level imports.
export const EVENTS = [
  { id: 'curious_morning', name: 'Curious Morning',  desc: 'Mood rose by 8.',                    kind: 'instant' },
  { id: 'discount_stall',  name: 'Discount Stall',   desc: 'Next book unlock cost reduced by 15%.', kind: 'deferred' },
  { id: 'cozy_weather',    name: 'Cozy Weather',     desc: 'Resting energy gain +25% for the next rest.', kind: 'deferred' },
  { id: 'tasty_find',      name: 'Tasty Find',       desc: 'Received 1 free Warm Soup.',         kind: 'instant' },
  { id: 'quiet_focus',     name: 'Quiet Focus',      desc: 'Next reading completion grants +10% general XP.', kind: 'deferred' },
  { id: 'good_shift',      name: 'Good Shift',       desc: 'Next 300 seconds of work pay +15%.', kind: 'deferred' },
];

export const EVENT_HOURS_REQUIRED = 6;     // first-load gap to trigger a roll
export const OFFLINE_CAP_SECONDS = 12 * 60 * 60; // 43200
export const AUTOSAVE_INTERVAL_MS = 10000;
