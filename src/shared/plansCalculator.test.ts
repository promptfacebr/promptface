import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_PLANS } from './catalog';
import {
  calculateMonthlyCreditNeeds,
  formatPlanFeature,
  getPlanCyclePricing,
  getPlanSavingsBadgeInfo,
} from './plansCalculator';

test('calculateMonthlyCreditNeeds computes credit estimates cleanly', () => {
  const free = calculateMonthlyCreditNeeds({
    photosPerMonth: 1,
    studioActionsPerMonth: 0,
    promptEnhancementsPerMonth: 0,
  });
  assert.equal(free.totalCredits, 10);

  const pro = calculateMonthlyCreditNeeds({
    photosPerMonth: 40,
    studioActionsPerMonth: 4,
    promptEnhancementsPerMonth: 10,
  });
  assert.equal(pro.totalCredits, 450);
});

test('getPlanCyclePricing computes exact monthly, quarterly (-10%), and yearly (-20%) equivalents', () => {
  const essencial = INITIAL_PLANS.find((p) => p.id === 'essencial')!;
  const pro = INITIAL_PLANS.find((p) => p.id === 'pro')!;
  const premium = INITIAL_PLANS.find((p) => p.id === 'premium')!;

  assert.equal(getPlanCyclePricing(essencial, 'monthly').monthlyEquivalentBrl, 19.9);
  assert.equal(getPlanCyclePricing(essencial, 'quarterly').monthlyEquivalentBrl, 17.9);
  assert.equal(getPlanCyclePricing(essencial, 'quarterly').totalPriceBrl, 53.7);
  assert.equal(getPlanCyclePricing(essencial, 'quarterly').discountPercent, 10);
  assert.equal(getPlanCyclePricing(essencial, 'yearly').monthlyEquivalentBrl, 15.9);
  assert.equal(getPlanCyclePricing(essencial, 'yearly').totalPriceBrl, 191.0);
  assert.equal(getPlanCyclePricing(essencial, 'yearly').discountPercent, 20);

  assert.equal(getPlanCyclePricing(pro, 'monthly').monthlyEquivalentBrl, 39.9);
  assert.equal(getPlanCyclePricing(pro, 'quarterly').monthlyEquivalentBrl, 35.9);
  assert.equal(getPlanCyclePricing(pro, 'quarterly').totalPriceBrl, 107.7);
  assert.equal(getPlanCyclePricing(pro, 'yearly').monthlyEquivalentBrl, 31.9);
  assert.equal(getPlanCyclePricing(pro, 'yearly').totalPriceBrl, 383.0);

  assert.equal(getPlanCyclePricing(premium, 'monthly').monthlyEquivalentBrl, 79.9);
  assert.equal(getPlanCyclePricing(premium, 'quarterly').monthlyEquivalentBrl, 71.9);
  assert.equal(getPlanCyclePricing(premium, 'quarterly').totalPriceBrl, 215.7);
  assert.equal(getPlanCyclePricing(premium, 'yearly').monthlyEquivalentBrl, 63.9);
  assert.equal(getPlanCyclePricing(premium, 'yearly').totalPriceBrl, 767.0);
});

test('getPlanSavingsBadgeInfo returns null on monthly and highlights exact BRL savings on quarterly and yearly', () => {
  const essencial = INITIAL_PLANS.find((p) => p.id === 'essencial')!;
  const premium = INITIAL_PLANS.find((p) => p.id === 'premium')!;

  assert.equal(getPlanSavingsBadgeInfo(getPlanCyclePricing(essencial, 'monthly')), null);

  const essencialQuarterly = getPlanSavingsBadgeInfo(getPlanCyclePricing(essencial, 'quarterly'));
  assert.ok(essencialQuarterly);
  assert.equal(essencialQuarterly.interval, 'quarterly');
  assert.ok(essencialQuarterly.headline.includes('6,00'));
  assert.equal(essencialQuarterly.discountTag, '-10%');

  const premiumYearly = getPlanSavingsBadgeInfo(getPlanCyclePricing(premium, 'yearly'));
  assert.ok(premiumYearly);
  assert.equal(premiumYearly.interval, 'yearly');
  assert.ok(premiumYearly.headline.includes('191,80'));
  assert.equal(premiumYearly.discountTag, '-20%');
  assert.equal(premiumYearly.retentionTag, 'Maior economia');
});

test('formatPlanFeature updates scenario/prompt counts dynamically while keeping unrelated items intact', () => {
  assert.equal(
    formatPlanFeature('Acesso completo aos 84 cenários prontos', 69),
    'Acesso completo aos 69 cenários prontos'
  );
  assert.equal(
    formatPlanFeature('Criar prompt a partir de foto (10 por mês)', 69),
    'Criar prompt a partir de foto (10 por mês)'
  );
});
