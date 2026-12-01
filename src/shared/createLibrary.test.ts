import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countCustomizedSceneFields,
  filterCreateLibraryItems,
  formatShortCreationDate,
  type CreateLibrarySearchable,
} from './createLibrary';

const SAMPLE_ITEMS: CreateLibrarySearchable[] = [
  {
    id: '1',
    scenarioTitle: 'Noite Urbana com Carro Dourado',
    categoryName: 'Luxo e riqueza',
    promptUsed: 'Retrato em rua noturna movimentada',
    favorite: true,
    status: 'completed',
  },
  {
    id: '2',
    scenarioTitle: 'Café em Paris ao amanhecer',
    categoryName: 'Viagens',
    promptUsed: 'Xícara de café em bistrô parisiense',
    favorite: false,
    status: 'completed',
  },
  {
    id: '3',
    scenarioTitle: 'Falha antiga',
    categoryName: 'Estúdio',
    promptUsed: 'Teste',
    favorite: false,
    status: 'failed',
  },
];

test('filterCreateLibraryItems excludes failed items and filters by tab and query', () => {
  const all = filterCreateLibraryItems(SAMPLE_ITEMS, { filterTab: 'all', query: '' });
  assert.equal(all.length, 2);

  const favs = filterCreateLibraryItems(SAMPLE_ITEMS, { filterTab: 'favorites', query: '' });
  assert.deepEqual(
    favs.map((item) => item.id),
    ['1']
  );

  const paris = filterCreateLibraryItems(SAMPLE_ITEMS, { filterTab: 'all', query: 'parisiense' });
  assert.deepEqual(
    paris.map((item) => item.id),
    ['2']
  );
});

test('countCustomizedSceneFields counts modified preset and free-mode fields accurately', () => {
  const defaults = {
    defaultOutfit: 'Terno',
    defaultEnvironment: 'Dubai',
    defaultPose: 'Sorriso',
    defaultLighting: 'Golden hour',
    defaultStyle: 'Fotorrealista',
  };

  assert.equal(
    countCustomizedSceneFields({
      mode: 'preset',
      outfit: 'Terno',
      environment: 'Dubai',
      pose: 'Sorriso',
      lighting: 'Golden hour',
      style: 'Fotorrealista',
      defaults,
      defaultLightingFallback: 'Golden hour',
      defaultStyleFallback: 'Fotorrealista',
    }),
    0
  );

  assert.equal(
    countCustomizedSceneFields({
      mode: 'preset',
      outfit: 'Jaqueta preta',
      environment: 'Dubai',
      pose: 'De perfil',
      lighting: 'Golden hour',
      style: 'Editorial',
      defaults,
      defaultLightingFallback: 'Golden hour',
      defaultStyleFallback: 'Fotorrealista',
    }),
    3
  );

  assert.equal(
    countCustomizedSceneFields({
      mode: 'free',
      outfit: '',
      environment: '',
      pose: '',
      lighting: 'Noturna',
      style: 'Fotorrealista',
      defaultLightingFallback: 'Golden hour',
      defaultStyleFallback: 'Fotorrealista',
    }),
    1
  );
});

test('formatShortCreationDate handles valid and invalid dates safely', () => {
  assert.ok(formatShortCreationDate('2026-11-30T12:00:00.000Z').length > 0);
  assert.equal(formatShortCreationDate('not-a-date'), '');
});
