// Compatibility scoring between two roommate profiles. Pure functions, easy to test.

const WEIGHTS = {
  budget: 25,
  sleep: 15,
  cleanliness: 15,
  smoking: 10,
  drinking: 5,
  pets: 5,
  guests: 5,
  noise: 10,
  interests: 10,
};

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

// Overlap of two budget ranges relative to the smaller range (0..1)
function budgetScore(a, b) {
  const aMin = Number(a.budget_min) || 0;
  const aMax = Number(a.budget_max) || 0;
  const bMin = Number(b.budget_min) || 0;
  const bMax = Number(b.budget_max) || 0;
  if (!aMax || !bMax) return 0.5; // unknown -> neutral
  const overlap = Math.min(aMax, bMax) - Math.max(aMin, bMin);
  if (overlap >= 0) {
    const smaller = Math.max(1, Math.min(aMax - aMin, bMax - bMin));
    return clamp(0.7 + 0.3 * (overlap / smaller), 0, 1);
  }
  // No overlap: decay with the gap relative to the larger max
  const gap = -overlap;
  return clamp(0.7 - gap / Math.max(aMax, bMax), 0, 0.7) * 0.5;
}

function sleepScore(a, b) {
  if (!a.sleep_schedule || !b.sleep_schedule) return 0.5;
  if (a.sleep_schedule === b.sleep_schedule) return 1;
  if (a.sleep_schedule === 'flexible' || b.sleep_schedule === 'flexible') return 0.75;
  return 0.2; // early bird vs night owl
}

function scaleScore(x, y, range) {
  if (x == null || y == null) return 0.5;
  return clamp(1 - Math.abs(x - y) / range, 0, 1);
}

function smokingScore(a, b) {
  if (!a.smoking || !b.smoking) return 0.5;
  if (a.smoking === b.smoking) return 1;
  const set = [a.smoking, b.smoking].sort().join('|');
  if (set === 'no|outside') return 0.6;
  if (set === 'outside|yes') return 0.6;
  return 0.05; // no vs yes
}

function drinkingScore(a, b) {
  if (!a.drinking || !b.drinking) return 0.5;
  if (a.drinking === b.drinking) return 1;
  const order = { no: 0, social: 1, often: 2 };
  return clamp(1 - Math.abs(order[a.drinking] - order[b.drinking]) * 0.45, 0, 1);
}

function petsScore(a, b) {
  if (!a.pets || !b.pets) return 0.5;
  // "no" means the person doesn't want pets around
  if ((a.pets === 'no' && b.pets === 'have') || (b.pets === 'no' && a.pets === 'have')) return 0;
  if (a.pets === b.pets) return 1;
  return 0.8;
}

function guestsScore(a, b) {
  if (!a.guests || !b.guests) return 0.5;
  const order = { rarely: 0, sometimes: 1, often: 2 };
  return clamp(1 - Math.abs(order[a.guests] - order[b.guests]) * 0.5, 0, 1);
}

function interestsScore(a, b) {
  const x = new Set((a.interests || []).map((s) => s.toLowerCase()));
  const y = new Set((b.interests || []).map((s) => s.toLowerCase()));
  if (!x.size || !y.size) return 0.4;
  let common = 0;
  x.forEach((i) => y.has(i) && common++);
  const union = x.size + y.size - common;
  return common / union; // Jaccard
}

function computeMatch(a, b) {
  const parts = {
    budget: budgetScore(a, b),
    sleep: sleepScore(a, b),
    cleanliness: scaleScore(a.cleanliness, b.cleanliness, 4),
    smoking: smokingScore(a, b),
    drinking: drinkingScore(a, b),
    pets: petsScore(a, b),
    guests: guestsScore(a, b),
    noise: scaleScore(a.noise, b.noise, 4),
    interests: interestsScore(a, b),
  };

  let total = 0;
  let max = 0;
  for (const key of Object.keys(WEIGHTS)) {
    total += parts[key] * WEIGHTS[key];
    max += WEIGHTS[key];
  }
  const score = Math.round((total / max) * 100);

  const breakdown = {};
  for (const key of Object.keys(parts)) breakdown[key] = Math.round(parts[key] * 100);

  return { score, breakdown };
}

module.exports = { computeMatch, WEIGHTS };
