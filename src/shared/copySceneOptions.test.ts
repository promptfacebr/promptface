import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCopyMoodAndCameraToFields,
  composeCopySceneFieldsForPrompt,
  createCopyIncludeFlagsForChoice,
  DEFAULT_COPY_INCLUDE_FLAGS,
  filterUserScenarios,
  inferPreGoalFromFlags,
  MAX_COPY_PHOTO_BYTES,
  resolveFlagsForPreGoal,
  resolvePostDescribeCopyState,
  validateCopyPhotoFile,
  type CopySceneFields,
} from './copySceneOptions';

const sampleBase: CopySceneFields = {
  outfit: 'jaqueta de couro preta e camiseta branca',
  environment: 'mirante rural com colinas ao fundo',
  pose: 'olhando de perfil com postura relaxada',
  lighting: 'luz suave de fim de tarde',
  style: 'retrato natural em alta definição',
};

test('validateCopyPhotoFile rejects non-images, SVGs, empty files, and >6MB images', () => {
  assert.equal(validateCopyPhotoFile({ type: 'image/jpeg', size: 1024 }).ok, true);
  assert.equal(validateCopyPhotoFile({ type: 'image/webp', size: MAX_COPY_PHOTO_BYTES }).ok, true);

  const pdfRes = validateCopyPhotoFile({ type: 'application/pdf', size: 2048 });
  assert.equal(pdfRes.ok, false);

  const svgRes = validateCopyPhotoFile({ type: 'image/svg+xml', size: 500 });
  assert.equal(svgRes.ok, false);

  const emptyRes = validateCopyPhotoFile({ type: 'image/png', size: 0 });
  assert.equal(emptyRes.ok, false);

  const bigRes = validateCopyPhotoFile({ type: 'image/png', size: MAX_COPY_PHOTO_BYTES + 1 });
  assert.equal(bigRes.ok, false);
});

test('createCopyIncludeFlagsForChoice disables outfit and pose when copying only environment', () => {
  const onlyScene = createCopyIncludeFlagsForChoice(false);
  assert.deepEqual(onlyScene, {
    environment: true,
    lighting: true,
    style: true,
    outfit: false,
    pose: false,
  });

  const fullCopy = createCopyIncludeFlagsForChoice(true);
  assert.deepEqual(fullCopy, DEFAULT_COPY_INCLUDE_FLAGS);
});

test('resolveFlagsForPreGoal and inferPreGoalFromFlags round-trip cleanly', () => {
  const sceneOnly = resolveFlagsForPreGoal('scene_only', DEFAULT_COPY_INCLUDE_FLAGS);
  assert.equal(sceneOnly.outfit, false);
  assert.equal(sceneOnly.pose, false);
  assert.equal(sceneOnly.environment, true);
  assert.equal(inferPreGoalFromFlags(sceneOnly), 'scene_only');

  const full = resolveFlagsForPreGoal('full', sceneOnly);
  assert.deepEqual(full, DEFAULT_COPY_INCLUDE_FLAGS);
  assert.equal(inferPreGoalFromFlags(full), 'full');

  const custom = { ...DEFAULT_COPY_INCLUDE_FLAGS, lighting: false };
  assert.equal(inferPreGoalFromFlags(custom), 'custom');
});

test('resolvePostDescribeCopyState preserves pre-analysis choices after extraction', () => {
  const sceneOnlyResult = resolvePostDescribeCopyState({
    preGoal: 'scene_only',
    preIncludeFlags: { ...DEFAULT_COPY_INCLUDE_FLAGS, outfit: false, pose: false },
    hasPerson: true,
    baseFields: sampleBase,
    personOutfit: 'terno preto',
    personPose: 'sentado',
    personStyle: 'editorial',
  });
  assert.equal(sceneOnlyResult.withPersonStyle, false);
  assert.equal(sceneOnlyResult.includeFlags.outfit, false);
  assert.equal(sceneOnlyResult.fields.outfit, sampleBase.outfit);

  const fullResult = resolvePostDescribeCopyState({
    preGoal: 'full',
    preIncludeFlags: DEFAULT_COPY_INCLUDE_FLAGS,
    hasPerson: true,
    baseFields: sampleBase,
    personOutfit: 'terno preto',
    personPose: 'sentado',
    personStyle: 'editorial 85mm',
  });
  assert.equal(fullResult.withPersonStyle, true);
  assert.equal(fullResult.fields.outfit, 'terno preto');
  assert.equal(fullResult.fields.pose, 'sentado');
  assert.equal(fullResult.fields.style, 'editorial 85mm');

  const autoResult = resolvePostDescribeCopyState({
    preGoal: 'auto',
    preIncludeFlags: DEFAULT_COPY_INCLUDE_FLAGS,
    hasPerson: true,
    baseFields: sampleBase,
    personOutfit: 'terno preto',
    personPose: 'sentado',
    personStyle: 'editorial',
  });
  assert.equal(autoResult.withPersonStyle, null);
});

test('applyCopyMoodAndCameraToFields updates lighting, rain suffix, and camera style cleanly', () => {
  const withRain = applyCopyMoodAndCameraToFields(sampleBase, sampleBase, {
    moodId: 'chuva',
    cameraId: 'cinema',
  });

  assert.match(withRain.lighting, /chuvoso/i);
  assert.match(withRain.environment, /sob chuva leve/);
  assert.match(withRain.style, /anamórfica/i);
  assert.equal(withRain.outfit, sampleBase.outfit);
  assert.equal(withRain.pose, sampleBase.pose);

  const resetAll = applyCopyMoodAndCameraToFields(sampleBase, withRain, {
    moodId: null,
    cameraId: null,
  });
  assert.equal(resetAll.lighting, sampleBase.lighting);
  assert.equal(resetAll.environment, sampleBase.environment);
  assert.equal(resetAll.style, sampleBase.style);
});

test('composeCopySceneFieldsForPrompt respects include flags, framing, modifiers, and extra notes', () => {
  const result = composeCopySceneFieldsForPrompt({
    baseDescription: 'Pessoa em uma estrada rural ao entardecer',
    fields: sampleBase,
    includeFlags: {
      environment: true,
      lighting: true,
      style: true,
      outfit: false,
      pose: false,
    },
    framingId: 'meio-corpo',
    modifierIds: ['olhar-camera', 'fundo-bokeh'],
    extraNote: 'usando relógio discreto no pulso',
    aspectRatio: '3:4',
    useNegativePrompt: true,
  });

  assert.equal(result.effectiveFields.outfit, '');
  assert.equal(result.effectiveFields.pose, '');
  assert.equal(result.effectiveFields.environment, sampleBase.environment);

  assert.doesNotMatch(result.prompt, /Roupa e estilo de vestir:/);
  assert.doesNotMatch(result.prompt, /Pose e expressão:/);
  assert.match(result.prompt, /Ambiente e fundo: mirante rural/);
  assert.match(result.prompt, /plano médio da cintura para cima/);
  assert.match(result.prompt, /olhar direto para a câmera/);
  assert.match(result.prompt, /usando relógio discreto no pulso/);
  assert.match(result.prompt, /Enquadramento \/ proporção: 3:4/);
});

test('filterUserScenarios matches title, environment, lighting, and style', () => {
  const items = [
    { id: '1', title: 'Pôr do sol rural', environment: 'colinas verdes', lighting: 'dourada', style: 'editorial' },
    { id: '2', title: 'Balada Neoclub', environment: 'boate escura', lighting: 'neon roxo', style: 'cinema' },
  ];

  assert.equal(filterUserScenarios(items, '').length, 2);
  assert.deepEqual(filterUserScenarios(items, 'neon').map((i) => i.id), ['2']);
  assert.deepEqual(filterUserScenarios(items, 'colinas').map((i) => i.id), ['1']);
  assert.deepEqual(filterUserScenarios(items, 'cinema').map((i) => i.id), ['2']);
});
