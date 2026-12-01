import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CREATE_DRAFT_STORAGE_KEY,
  clearCreateDraft,
  readCreateDraft,
  resolveInitialCreateDraft,
  resolveModeFromUrlParams,
  writeCreateDraft,
  type CreateDraftData,
  type StorageLike,
} from './createDraft';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('writeCreateDraft and readCreateDraft round-trip valid draft', () => {
  const storage = createMemoryStorage();
  const sample: CreateDraftData = {
    mode: 'free',
    dockKind: 'free',
    selectedCategoryFilter: 'luxo',
    selectedScenarioId: 'luxo-2',
    outfit: 'Jaqueta preta',
    environment: 'Rua chuvosa em Tóquio',
    pose: 'Olhando de lado',
    lighting: 'Neon urbano',
    style: 'Cinematográfico',
    aspectRatio: '9:16',
    freePrompt: 'Retrato editorial na chuva em Tóquio com luz neon violeta',
    hasCustomizedScenarioFields: true,
    updatedAt: 1700000000000,
  };

  assert.equal(writeCreateDraft(sample, storage), true);
  const loaded = readCreateDraft(storage);
  assert.deepEqual(loaded, sample);

  clearCreateDraft(storage);
  assert.equal(readCreateDraft(storage), null);
});

test('readCreateDraft tolerates corrupt JSON without throwing', () => {
  const storage = createMemoryStorage({
    [CREATE_DRAFT_STORAGE_KEY]: '{invalid-json',
  });
  assert.equal(readCreateDraft(storage), null);
});

test('resolveModeFromUrlParams decides the mode from the URL alone', () => {
  assert.deepEqual(resolveModeFromUrlParams({ modo: 'copiar' }), {
    mode: 'copy',
    dockKind: 'copy',
  });
  assert.deepEqual(resolveModeFromUrlParams({ modo: 'livre' }), {
    mode: 'free',
    dockKind: 'free',
  });
  assert.deepEqual(resolveModeFromUrlParams({ prompt: 'um retrato' }), {
    mode: 'free',
    dockKind: 'free',
  });
  assert.deepEqual(resolveModeFromUrlParams({ cenario: 'luxo-1' }), {
    mode: 'preset',
    dockKind: 'preset',
  });
  assert.deepEqual(resolveModeFromUrlParams({}), { mode: 'preset', dockKind: 'preset' });
  assert.deepEqual(resolveModeFromUrlParams({ modo: 'copiar', cenario: 'luxo-1' }), {
    mode: 'copy',
    dockKind: 'copy',
  });
});

test('resolveInitialCreateDraft restores saved draft content, but the URL decides the mode', () => {
  const resolved = resolveInitialCreateDraft({
    savedDraft: {
      mode: 'free',
      dockKind: 'free',
      selectedCategoryFilter: 'viagem',
      selectedScenarioId: 'paris-1',
      outfit: 'Trench coat bege',
      environment: 'Café parisiense',
      pose: 'Segurando xícara',
      lighting: 'Luz natural suave',
      style: 'Editorial de moda',
      aspectRatio: '16:9',
      freePrompt: 'Retrato em café de Paris ao amanhecer',
      hasCustomizedScenarioFields: true,
      updatedAt: 123,
    },
    urlParams: {},
    validScenarioIds: ['luxo-1', 'paris-1'],
    fallbackScenarioId: 'luxo-1',
    defaultLighting: 'Estúdio suave',
    defaultStyle: 'Fotorrealismo natural',
    validAspectRatios: ['3:4', '1:1', '16:9', '9:16'],
  });

  // Sem ?modo= na URL, abrir /criar sempre abre a criação normal — o
  // rascunho salvo restaura o conteúdo, não o modo.
  assert.equal(resolved.mode, 'preset');
  assert.equal(resolved.dockKind, 'preset');
  assert.equal(resolved.selectedScenarioId, 'paris-1');
  assert.equal(resolved.freePrompt, 'Retrato em café de Paris ao amanhecer');
  assert.equal(resolved.aspectRatio, '16:9');
  assert.equal(resolved.hasCustomizedScenarioFields, true);
  assert.equal(resolved.outfit, 'Trench coat bege');
});

test('resolveInitialCreateDraft gives URL parameters precedence over saved draft', () => {
  const resolved = resolveInitialCreateDraft({
    savedDraft: {
      mode: 'free',
      dockKind: 'free',
      selectedScenarioId: 'paris-1',
      outfit: 'Custom outfit',
      hasCustomizedScenarioFields: true,
      aspectRatio: '1:1',
      freePrompt: 'Prompt antigo salvo',
    },
    urlParams: {
      cenario: 'luxo-1',
      formato: '9:16',
    },
    validScenarioIds: ['luxo-1', 'paris-1'],
    fallbackScenarioId: 'luxo-1',
    defaultLighting: 'Estúdio suave',
    defaultStyle: 'Fotorrealismo natural',
    validAspectRatios: ['3:4', '1:1', '16:9', '9:16'],
  });

  assert.equal(resolved.mode, 'preset');
  assert.equal(resolved.dockKind, 'preset');
  assert.equal(resolved.selectedScenarioId, 'luxo-1');
  assert.equal(resolved.aspectRatio, '9:16');
  assert.equal(resolved.hasCustomizedScenarioFields, false);
  assert.equal(resolved.outfit, '');
});

test('resolveInitialCreateDraft falls back cleanly when saved scenario or aspectRatio is invalid', () => {
  const resolved = resolveInitialCreateDraft({
    savedDraft: {
      selectedScenarioId: 'removed-scenario',
      aspectRatio: '99:1',
    },
    urlParams: {},
    validScenarioIds: ['luxo-1', 'luxo-2'],
    fallbackScenarioId: 'luxo-1',
    defaultLighting: 'Estúdio suave',
    defaultStyle: 'Fotorrealismo natural',
    validAspectRatios: ['3:4', '1:1', '16:9', '9:16'],
  });

  assert.equal(resolved.selectedScenarioId, 'luxo-1');
  assert.equal(resolved.aspectRatio, '3:4');
});
