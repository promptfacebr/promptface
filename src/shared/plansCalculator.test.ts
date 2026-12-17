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

test('getPlanCyclePricing computes monthly equivalent for the single Básico plan', () => {
  assert.equal(INITIAL_PLANS.length, 1);
  const basico = INITIAL_PLANS.find((p) => p.id === 'essencial')!;
  assert.equal(basico.name, 'Básico');
  assert.equal(getPlanCyclePricing(basico, 'monthly').monthlyEquivalentBrl, 9.9);
  assert.equal(getPlanCyclePricing(basico, 'monthly').totalPriceBrl, 9.9);
});

test('getPlanSavingsBadgeInfo returns null on monthly', () => {
  const basico = INITIAL_PLANS.find((p) => p.id === 'essencial')!;
  assert.equal(getPlanSavingsBadgeInfo(getPlanCyclePricing(basico, 'monthly')), null);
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
