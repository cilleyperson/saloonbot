/**
 * Saloon RPG rules. Pure functions: no database, no chat, no clock. Randomness
 * is passed in so results can be tested.
 */

const MAX_LEVEL = 50;
const SKILLS = ['grit', 'aim', 'luck', 'charm'];
const CLASS_BONUS = 2;

const CLASSES = {
  gunslinger: { name: 'Gunslinger', skill: 'aim' },
  outlaw: { name: 'Outlaw', skill: 'luck' },
  doc: { name: 'Doc', skill: 'grit' },
  prospector: { name: 'Prospector', skill: 'charm' }
};

const XP = {
  chat: 15,
  raid: 50,
  sub: 50,
  gift: 50,
  rps: 10,
  trivia: 20,
  duelWin: 15,
  duelLoss: 5,
  heistWin: 40,
  heistLoss: 10
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Total XP needed to reach a level: 0, 100, 300, 600, ... */
function xpForLevel(level) {
  return 50 * level * (level - 1);
}

function levelForXp(xp) {
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpForLevel(level + 1)) level++;
  return level;
}

/** Each level after the first gives one point. */
function pointsAvailable(player) {
  const spent = SKILLS.reduce((sum, skill) => sum + player[skill], 0);
  return Math.max(0, levelForXp(player.xp) - 1 - spent);
}

/** Skill value including the class bonus. */
function skillTotal(player, skill) {
  const bonus = CLASSES[player.class]?.skill === skill ? CLASS_BONUS : 0;
  return player[skill] + bonus;
}

/** Chance that player a beats player b, always between 20% and 80%. */
function duelChance(a, b) {
  const score = (p) => 2 * skillTotal(p, 'aim') + skillTotal(p, 'grit') + skillTotal(p, 'luck');
  return clamp(0.5 + (score(a) - score(b)) * 0.02, 0.2, 0.8);
}

/** Bigger and more skilled crews do better, always between 20% and 90%. */
function heistChance(crew) {
  const score = (p) => 2 * skillTotal(p, 'charm') + skillTotal(p, 'luck') + skillTotal(p, 'grit');
  const average = crew.reduce((sum, p) => sum + score(p), 0) / crew.length;
  return clamp(0.3 + (crew.length - 1) * 0.08 + average * 0.01, 0.2, 0.9);
}

/** True when random() lands inside the chance. */
function roll(chance, random = Math.random) {
  return random() < chance;
}

module.exports = {
  MAX_LEVEL, SKILLS, CLASSES, XP,
  xpForLevel, levelForXp, pointsAvailable, skillTotal, duelChance, heistChance, roll
};
