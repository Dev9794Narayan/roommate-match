const test = require('node:test');
const assert = require('node:assert');
const { computeMatch } = require('../server/matching');

const base = {
  budget_min: 8000, budget_max: 12000, sleep_schedule: 'early_bird', cleanliness: 4,
  smoking: 'no', drinking: 'social', pets: 'ok', guests: 'sometimes', noise: 2,
  interests: ['music', 'cricket', 'cooking'],
};

test('identical profiles score very high', () => {
  const { score } = computeMatch(base, { ...base });
  assert.ok(score >= 95, `expected >=95, got ${score}`);
});

test('opposite lifestyles score low', () => {
  const other = {
    budget_min: 30000, budget_max: 40000, sleep_schedule: 'night_owl', cleanliness: 1,
    smoking: 'yes', drinking: 'often', pets: 'no', guests: 'often', noise: 5, interests: ['gaming'],
  };
  const { score } = computeMatch(base, other);
  assert.ok(score < 40, `expected <40, got ${score}`);
});

test('smoker vs non-smoker lowers smoking score', () => {
  const { breakdown } = computeMatch(base, { ...base, smoking: 'yes' });
  assert.ok(breakdown.smoking <= 10);
});

test('pet owner vs no-pets person scores zero on pets', () => {
  const { breakdown } = computeMatch({ ...base, pets: 'no' }, { ...base, pets: 'have' });
  assert.strictEqual(breakdown.pets, 0);
});

test('missing data gives neutral score, not a crash', () => {
  const { score } = computeMatch({}, {});
  assert.ok(score >= 30 && score <= 70);
});

test('score is always between 0 and 100', () => {
  const { score } = computeMatch(base, { budget_min: 1, budget_max: 2 });
  assert.ok(score >= 0 && score <= 100);
});
