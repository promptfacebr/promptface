import assert from 'node:assert/strict';
import test from 'node:test';
import {
  consumePendingPhotoForPromptExtraction,
  imageUrlToFile,
  savePendingPhotoForPromptExtraction,
} from './communityPhotoHandoff';

test('savePendingPhotoForPromptExtraction and consumePendingPhotoForPromptExtraction round-trip once', () => {
  const store = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    sessionStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    },
  };

  try {
    savePendingPhotoForPromptExtraction({
      imageUrl: '/src/assets/images/hero_dubai_lambo_1795644049769.jpg',
      title: 'Pôr do sol em Dubai',
      categoryName: 'Luxo e riqueza',
    });

    const first = consumePendingPhotoForPromptExtraction();
    assert.deepEqual(first, {
      imageUrl: '/src/assets/images/hero_dubai_lambo_1795644049769.jpg',
      title: 'Pôr do sol em Dubai',
      categoryName: 'Luxo e riqueza',
    });

    // Consome apenas uma vez (não reaplica em reloads futuros)
    assert.equal(consumePendingPhotoForPromptExtraction(), null);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

test('imageUrlToFile creates a named image File from fetched image bytes', async () => {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(new Uint8Array([137, 80, 78, 71]), {
      status: 200,
      headers: { 'Content-Type': 'image/png' },
    })) as typeof fetch;

  try {
    const file = await imageUrlToFile('https://example.com/foto.png', 'Editorial Paris!');
    assert.equal(file.name, 'editorial-paris.png');
    assert.equal(file.type, 'image/png');
    assert.equal(file.size, 4);
  } finally {
    globalThis.fetch = prevFetch;
  }
});
