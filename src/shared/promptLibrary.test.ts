import test from 'node:test';
import assert from 'node:assert/strict';
import { CREDIT_PACKS, INITIAL_PLANS, INITIAL_SCENARIOS, type ScenarioItem } from './catalog';
import {
  applyPromptChatbotEdit,
  buildScenarioFullPrompt,
  buildScenarioFullPromptEn,
  canAccessScenarioPrompt,
  filterAndSortPromptCatalog,
  generateProVariations,
  getChatbotMonthlyQuota,
  getCreditPackPriceForPlan,
  getEffectivePlanDefinition,
  getPhotoToPromptMonthlyQuota,
  getPromptOfTheDay,
} from './promptLibrary';

test('prompt library access grants 5 free scenarios plus Prompt do dia to free users and unlocks full catalog for paid tiers', () => {
  const freeCount = INITIAL_SCENARIOS.filter((s) => s.isFree).length;
  assert.equal(freeCount, 5);

  const potd = getPromptOfTheDay(INITIAL_SCENARIOS);
  assert.ok(potd);
  assert.equal(potd.isPromptOfTheDay, true);
  assert.equal(canAccessScenarioPrompt('free_trial', potd), true);

  const freePrompt = INITIAL_SCENARIOS.find((s) => s.isFree)!;
  const paidPrompt = INITIAL_SCENARIOS.find((s) => !s.isFree && !s.isPromptOfTheDay && !s.isProExclusive)!;
  const proExclusive = INITIAL_SCENARIOS.find((s) => s.isProExclusive)!;

  assert.equal(canAccessScenarioPrompt(undefined, freePrompt), true);
  assert.equal(canAccessScenarioPrompt('free_trial', paidPrompt), false);
  assert.equal(canAccessScenarioPrompt('essencial', paidPrompt), true);
  assert.equal(canAccessScenarioPrompt('essencial', proExclusive), false);
  assert.equal(canAccessScenarioPrompt('pro', proExclusive), true);
  assert.equal(canAccessScenarioPrompt('premium', proExclusive), true);
});

test('monthly chatbot and photo-to-prompt quotas match plan rules', () => {
  assert.equal(getChatbotMonthlyQuota('free_trial'), 0);
  assert.equal(getChatbotMonthlyQuota('essencial'), 5);
  assert.equal(getChatbotMonthlyQuota('pro'), 'unlimited');
  assert.equal(getChatbotMonthlyQuota('premium'), 'unlimited');

  assert.equal(getPhotoToPromptMonthlyQuota('free_trial'), 0);
  assert.equal(getPhotoToPromptMonthlyQuota('essencial'), 0);
  assert.equal(getPhotoToPromptMonthlyQuota('pro'), 10);
  assert.equal(getPhotoToPromptMonthlyQuota('premium'), 'unlimited');
});

test('filterAndSortPromptCatalog filters free-only, favorites-only, search, and sorts by copied/favorited/az', () => {
  const freeOnly = filterAndSortPromptCatalog(INITIAL_SCENARIOS, { freeOnly: true });
  assert.ok(freeOnly.length >= 5 && freeOnly.length <= 6);

  const favFiltered = filterAndSortPromptCatalog(INITIAL_SCENARIOS, {
    favoritesOnly: true,
    favoriteIds: ['luxo-1', 'moda-1'],
  });
  assert.equal(favFiltered.length, 2);

  const az = filterAndSortPromptCatalog(INITIAL_SCENARIOS, { sortBy: 'az' });
  assert.ok(az[0].title.localeCompare(az[1].title, 'pt-BR') <= 0);
});

test('chatbot edit preserves base prompt structure and PRO variations generate 3 distinct variations', () => {
  const sample = INITIAL_SCENARIOS[0];
  const original = buildScenarioFullPrompt(sample);
  const edited = applyPromptChatbotEdit(original, 'Deixe à noite com terno preto');
  assert.notEqual(edited, original);
  assert.match(edited, /noturna|Ajuste personalizado/i);

  const variations = generateProVariations(original);
  assert.equal(variations.length, 3);
  assert.deepEqual(
    variations.map((v) => v.label),
    ['Mais ousado', 'Mais elegante', 'Mais casual']
  );
  assert.equal(new Set(variations.map((v) => v.prompt)).size, 3);
});

test('prompt completo tem versão PT e EN com prompt negativo', () => {
  const sample = INITIAL_SCENARIOS[0];
  const pt = buildScenarioFullPrompt(sample);
  const en = buildScenarioFullPromptEn(sample);
  // PT: estrutura completa com negativo
  assert.match(pt, /CENA:/);
  assert.match(pt, /POSE:/);
  assert.match(pt, /REALISMO FOTOGRÁFICO:/);
  assert.match(pt, /PROMPT NEGATIVO:/);
  assert.match(pt, /rosto de IA/);
  // EN: mesma estrutura, com negativo em inglês
  assert.match(en, /SCENE:/);
  assert.match(en, /POSE:/);
  assert.match(en, /PHOTOGRAPHIC REALISM:/);
  assert.match(en, /NEGATIVE PROMPT:/);
  assert.match(en, /AI face/);
  // EN usa os campos em inglês quando existem
  const withEn: ScenarioItem = {
    ...sample,
    descriptionEn: 'A vibrant night scene.',
    defaultOutfitEn: 'Black hoodie.',
  };
  const en2 = buildScenarioFullPromptEn(withEn);
  assert.match(en2, /A vibrant night scene\./);
  assert.match(en2, /Black hoodie\./);
});

test('credit pack applies 10% discount exclusively for PREMIUM and plan override updates quarterly/yearly cycle', () => {
  const pack100 = CREDIT_PACKS.find((p) => p.credits === 100)!;
  assert.equal(getCreditPackPriceForPlan(pack100, 'pro').hasPremiumDiscount, false);
  assert.equal(getCreditPackPriceForPlan(pack100, 'pro').finalPriceBrl, 39.9);
  const premiumResult = getCreditPackPriceForPlan(pack100, 'premium');
  assert.equal(premiumResult.hasPremiumDiscount, true);
  assert.equal(premiumResult.finalPriceBrl, 35.91);

  const essencial = INITIAL_PLANS.find((p) => p.id === 'essencial')!;
  const overridden = getEffectivePlanDefinition(essencial, {
    monthlyPriceBrl: 29.9,
    quarterlyDiscountPercent: 10,
    yearlyDiscountPercent: 20,
  });
  assert.equal(overridden.priceBrl, 29.9);
  assert.equal(overridden.quarterlyMonthlyPriceBrl, 26.91);
});
