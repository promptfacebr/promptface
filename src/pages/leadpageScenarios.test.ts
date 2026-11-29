import test from 'node:test';
import assert from 'node:assert/strict';
import { HERO_SHOWCASE_POOL, INITIAL_SCENARIOS } from '../shared/catalog';
import { filterLeadpageScenarios, getHeroFilmstripItems } from './leadpageScenarios';

test('filterLeadpageScenarios retorna destaques variados de categorias distintas', () => {
  const items = filterLeadpageScenarios(INITIAL_SCENARIOS, 'destaques', 6);
  assert.equal(items.length, 6);
  const categories = new Set(items.map((item) => item.categoryId));
  assert.equal(categories.size, 6);
});

test('filterLeadpageScenarios filtra corretamente por estilo Luxo & Motores', () => {
  const items = filterLeadpageScenarios(INITIAL_SCENARIOS, 'luxo', 6);
  assert.equal(items.length, 6);
  for (const item of items) {
    assert.ok(['luxo', 'carros', 'festas'].includes(item.categoryId));
  }
});

test('filterLeadpageScenarios ignora cenários inativos', () => {
  const cloned = INITIAL_SCENARIOS.map((s) => ({ ...s, active: false }));
  assert.deepEqual(filterLeadpageScenarios(cloned, 'viagens', 6), []);
});

test('getHeroFilmstripItems mantém até maxItems e inclui a foto ativa quando vem além da janela inicial', () => {
  const last = HERO_SHOWCASE_POOL[HERO_SHOWCASE_POOL.length - 1];
  const strip = getHeroFilmstripItems(HERO_SHOWCASE_POOL, last.id, 6);
  assert.equal(strip.length, 6);
  assert.ok(strip.some((item) => item.id === last.id));
});
