import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPlanOverrideLabel,
  isValidPlanId,
  PLAN_OVERRIDE_OPTIONS,
  resolveEffectivePlanId,
} from './planOverride';

test('plan override oferece os 4 planos da biblioteca', () => {
  assert.deepEqual(
    PLAN_OVERRIDE_OPTIONS.map((option) => option.id),
    ['free_trial', 'essencial', 'pro', 'premium']
  );
});

test('isValidPlanId aceita só os ids de plano conhecidos', () => {
  assert.equal(isValidPlanId('free_trial'), true);
  assert.equal(isValidPlanId('essencial'), true);
  assert.equal(isValidPlanId('pro'), true);
  assert.equal(isValidPlanId('premium'), true);
  assert.equal(isValidPlanId('enterprise'), false);
  assert.equal(isValidPlanId(''), false);
  assert.equal(isValidPlanId(null), false);
  assert.equal(isValidPlanId(undefined), false);
});

test('resolveEffectivePlanId usa o override só para admin', () => {
  const admin = { role: 'admin', planId: 'premium' as const };
  const user = { role: 'user', planId: 'essencial' as const };

  // Admin testando outro plano: vale o override.
  assert.equal(resolveEffectivePlanId(admin, 'free_trial'), 'free_trial');
  assert.equal(resolveEffectivePlanId(admin, 'pro'), 'pro');
  // Admin sem override: vale o plano real.
  assert.equal(resolveEffectivePlanId(admin, null), 'premium');
  // Usuário comum com chave no navegador: a chave é ignorada.
  assert.equal(resolveEffectivePlanId(user, 'premium'), 'essencial');
  assert.equal(resolveEffectivePlanId(user, null), 'essencial');
  // Deslogado: gratuito.
  assert.equal(resolveEffectivePlanId(null, 'premium'), 'free_trial');
  assert.equal(resolveEffectivePlanId(undefined, null), 'free_trial');
});

test('getPlanOverrideLabel devolve o nome de cada plano', () => {
  assert.equal(getPlanOverrideLabel('free_trial'), 'Gratuito');
  assert.equal(getPlanOverrideLabel('essencial'), 'Essencial');
  assert.equal(getPlanOverrideLabel('pro'), 'PRO');
  assert.equal(getPlanOverrideLabel('premium'), 'PREMIUM');
});
