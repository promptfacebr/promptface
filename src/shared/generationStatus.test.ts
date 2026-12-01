import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeGenerationProgress,
  hasVisualProfileChanges,
  resolveHistoryGenerationStatus,
} from './generationStatus';
import type { VisualProfileData } from './rules';

test('resolveHistoryGenerationStatus maps processing, failed, and completed statuses accurately', () => {
  assert.equal(resolveHistoryGenerationStatus('pending').kind, 'processing');
  assert.equal(resolveHistoryGenerationStatus('processing').label, 'Processando');
  assert.equal(resolveHistoryGenerationStatus('queued').kind, 'processing');
  assert.equal(resolveHistoryGenerationStatus('failed').kind, 'failed');
  assert.equal(resolveHistoryGenerationStatus('error').label, 'Falhou');
  assert.equal(resolveHistoryGenerationStatus('completed').kind, 'completed');
  assert.equal(resolveHistoryGenerationStatus('completed').label, 'Concluído');
  assert.equal(resolveHistoryGenerationStatus(undefined).label, 'Concluído');
});

test('computeGenerationProgress steps forward between 24% and 94%', () => {
  const msgs = ['Analisando rosto...', 'Montando cenário...', 'Ajustando luz...', 'Finalizando...'];
  const first = computeGenerationProgress(0, msgs);
  const mid = computeGenerationProgress(1, msgs);
  const last = computeGenerationProgress(3, msgs);

  assert.equal(first.stepNumber, 1);
  assert.equal(first.percent, 24);
  assert.ok(mid.percent > first.percent && mid.percent < last.percent);
  assert.equal(last.stepNumber, 4);
  assert.equal(last.percent, 94);
  assert.equal(last.label, 'Finalizando...');
});

test('hasVisualProfileChanges detects edited fields and matches clean baseline', () => {
  const base: VisualProfileData = {
    eyeColor: 'Castanhos',
    hairColorStyle: 'Curto escuro',
    hairType: 'Ondulado',
    beardMustache: 'Sem barba',
    skinTone: 'Oliva',
    facialFeatures: '',
    heightBodyType: '1,78m',
    otherCharacteristics: '',
    preferredModel: 'auto',
  };

  assert.equal(hasVisualProfileChanges({ ...base }, base), false);
  assert.equal(hasVisualProfileChanges({ ...base, eyeColor: 'Verdes' }, base), true);
  assert.equal(
    hasVisualProfileChanges({ ...base, preferredModel: 'gemini-nano-banana-pro' }, base),
    true
  );
  assert.equal(hasVisualProfileChanges(base, null), false);
});
