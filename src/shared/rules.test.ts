import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, CREDIT_PACKS, FREE_PLAN_DEFINITION, INITIAL_PLANS, INITIAL_SCENARIOS } from './catalog';
import {
  CREDIT_COSTS,
  INITIAL_SIGNUP_CREDITS,
  buildGenerationPrompt,
  canAffordOperation,
  filterScenarios,
  moderatePrompt,
  refundCredits,
  reserveCredits,
} from './rules';

test('catalog has 14 categories, 84 active scenarios (6 per category), 5 free scenarios, and 1 prompt of the day', () => {
  assert.equal(CATEGORIES.length, 14);
  assert.equal(INITIAL_SCENARIOS.length, 84);
  for (const cat of CATEGORIES) {
    const count = INITIAL_SCENARIOS.filter((s) => s.categoryId === cat.id).length;
    assert.equal(count, 6, `Category ${cat.id} should have 6 scenarios, got ${count}`);
  }
  assert.equal(INITIAL_SCENARIOS.filter((s) => s.isFree).length, 5);
  assert.equal(INITIAL_SCENARIOS.filter((s) => s.isPromptOfTheDay).length, 1);
});

test('Prompt Library plans and standalone credit packs match specified values without bundling credits in plans', () => {
  assert.equal(FREE_PLAN_DEFINITION.priceBrl, 0);
  const essencial = INITIAL_PLANS.find((p) => p.id === 'essencial');
  const pro = INITIAL_PLANS.find((p) => p.id === 'pro');
  const premium = INITIAL_PLANS.find((p) => p.id === 'premium');
  assert.ok(essencial && pro && premium);

  assert.equal(essencial.priceBrl, 19.9);
  assert.equal(pro.priceBrl, 39.9);
  assert.equal(pro.highlighted, true);
  assert.equal(premium.priceBrl, 79.9);

  assert.equal(essencial.creditsMonthly, 0);
  assert.equal(pro.creditsMonthly, 0);
  assert.equal(premium.creditsMonthly, 0);
  assert.equal(INITIAL_SIGNUP_CREDITS, 10);

  assert.deepEqual(
    CREDIT_PACKS.map((p) => [p.credits, p.priceBrl]),
    [
      [10, 4.9],
      [30, 12.9],
      [100, 39.9],
    ]
  );
});

test('credit reservation, sufficiency, and refund logic work atomically', () => {
  assert.equal(canAffordOperation(10, 'generate'), true);
  assert.equal(canAffordOperation(9, 'generate'), false);
  assert.equal(CREDIT_COSTS.generate_pro, 20);
  assert.equal(canAffordOperation(20, 'generate_pro'), true);
  assert.equal(canAffordOperation(19, 'generate_pro'), false);
  assert.equal(canAffordOperation(1, 'enhance_prompt'), true);

  const res = reserveCredits(10, 'generate');
  assert.equal(res.ok, true);
  assert.equal(res.newBalance, 0);
  assert.equal(res.reservedAmount, 10);

  const insufficient = reserveCredits(5, 'studio_edit');
  assert.equal(insufficient.ok, false);
  assert.equal(insufficient.newBalance, 5);

  const refunded = refundCredits(res.newBalance, res.reservedAmount);
  assert.equal(refunded, 10);
});

test('content moderation blocks disallowed prompts and allows safe prompts', () => {
  assert.equal(moderatePrompt('Pôr do sol em Dubai com terno elegante').allowed, true);
  assert.equal(moderatePrompt('Foto com nudez na praia').allowed, false);
  assert.equal(moderatePrompt('Deepfake de documento falso').allowed, false);
  assert.equal(moderatePrompt('Foto de celebridade famosa').allowed, false);
  assert.equal(moderatePrompt('Propaganda política enganosa na urna').allowed, false);
});

test('generation prompt combines visual profile and mandatory realism instruction', () => {
  const prompt = buildGenerationPrompt({
    mode: 'free',
    baseDescription: 'Em Dubai ao pôr do sol',
    outfit: 'Terno escuro',
    visualProfile: {
      eyeColor: 'castanhos',
      beardMustache: 'barba curta',
    },
  });
  assert.match(prompt, /olhos castanhos/);
  assert.match(prompt, /barba curta/);
  assert.match(prompt, /preserve exatamente o rosto da referência/);
});

test('generation prompt includes the negative block by default and after the identity instruction', () => {
  const prompt = buildGenerationPrompt({
    mode: 'free',
    baseDescription: 'Em Dubai ao pôr do sol',
  });
  assert.match(prompt, /Evite: rosto deformado/);
  assert.match(prompt, /dedos extras/);
  assert.ok(
    prompt.indexOf('preserve exatamente o rosto da referência') <
      prompt.indexOf('Evite: rosto deformado')
  );
});

test('generation prompt omits the negative block when the user turns it off', () => {
  const prompt = buildGenerationPrompt({
    mode: 'free',
    baseDescription: 'Em Dubai ao pôr do sol',
    useNegativePrompt: false,
  });
  assert.doesNotMatch(prompt, /Evite:/);
  assert.match(prompt, /preserve exatamente o rosto da referência/);
});

test('filterScenarios filters by category and search query', () => {
  const dubai = filterScenarios(INITIAL_SCENARIOS, 'all', 'Dubai');
  assert.ok(dubai.length >= 1);
  const luxoOnly = filterScenarios(INITIAL_SCENARIOS, 'luxo', '');
  assert.equal(luxoOnly.length, 6);
});
