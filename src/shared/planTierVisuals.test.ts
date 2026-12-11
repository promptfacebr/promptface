import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getPlanTierVisualConfig,
  normalizePlanVisualTier,
} from './planTierVisuals';

test('normalizePlanVisualTier falls back unknown values to free_trial', () => {
  assert.equal(normalizePlanVisualTier(undefined), 'free_trial');
  assert.equal(normalizePlanVisualTier(null), 'free_trial');
  assert.equal(normalizePlanVisualTier('unknown'), 'free_trial');
  assert.equal(normalizePlanVisualTier('essencial'), 'essencial');
  assert.equal(normalizePlanVisualTier('pro'), 'pro');
  assert.equal(normalizePlanVisualTier('premium'), 'premium');
});

test('getPlanTierVisualConfig returns distinct wrapper classes and labels per plan', () => {
  const free = getPlanTierVisualConfig('free_trial');
  const essencial = getPlanTierVisualConfig('essencial');
  const pro = getPlanTierVisualConfig('pro');
  const premium = getPlanTierVisualConfig('premium');

  const tiers = [free, essencial, pro, premium];
  const uniqueWrappers = new Set(tiers.map((t) => t.wrapperTierClass));
  const uniqueLabels = new Set(tiers.map((t) => t.label));

  assert.equal(uniqueWrappers.size, 4);
  assert.equal(uniqueLabels.size, 4);

  assert.equal(free.hasNeonHalo, false);
  assert.equal(essencial.hasNeonHalo, true);
  assert.equal(pro.showSheen, true);
  assert.equal(premium.showSheen, true);
});
