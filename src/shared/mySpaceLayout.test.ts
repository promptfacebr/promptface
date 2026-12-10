import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MY_SPACE_PRIMARY_TABS,
  formatPlanDisplayName,
  normalizeMySpaceTab,
  resolveDefaultPromptSubTab,
} from './mySpaceLayout';

test('MY_SPACE_PRIMARY_TABS omits creditos and exposes 4 focused tabs', () => {
  const ids = MY_SPACE_PRIMARY_TABS.map((t) => t.id);
  assert.deepEqual(ids, ['prompts', 'assinatura', 'perfil', 'referencias']);
  assert.equal(ids.includes('creditos' as never), false);
});

test('normalizeMySpaceTab maps creditos to assinatura and favoritos to prompts', () => {
  assert.equal(normalizeMySpaceTab(null), 'prompts');
  assert.equal(normalizeMySpaceTab(undefined), 'prompts');
  assert.equal(normalizeMySpaceTab('unknown'), 'prompts');
  assert.equal(normalizeMySpaceTab('favoritos'), 'prompts');
  assert.equal(normalizeMySpaceTab('creditos'), 'assinatura');
  assert.equal(normalizeMySpaceTab('assinatura'), 'assinatura');
  assert.equal(normalizeMySpaceTab('perfil'), 'perfil');
  assert.equal(normalizeMySpaceTab('referencias'), 'referencias');
  assert.equal(normalizeMySpaceTab('fotos'), 'fotos');
});

test('resolveDefaultPromptSubTab focuses created prompts when saved is empty and created > 0', () => {
  assert.equal(resolveDefaultPromptSubTab({ savedCount: 0, createdCount: 3 }), 'criados');
  assert.equal(resolveDefaultPromptSubTab({ savedCount: 1, createdCount: 3 }), 'salvos');
  assert.equal(resolveDefaultPromptSubTab({ savedCount: 0, createdCount: 0 }), 'salvos');
  assert.equal(resolveDefaultPromptSubTab({ savedCount: 4, createdCount: 0 }), 'salvos');
});

test('formatPlanDisplayName returns consistent display labels', () => {
  assert.equal(formatPlanDisplayName('free'), 'Gratuito');
  assert.equal(formatPlanDisplayName('essencial'), 'Essencial');
  assert.equal(formatPlanDisplayName('pro'), 'PRO');
  assert.equal(formatPlanDisplayName('premium'), 'PREMIUM');
});
