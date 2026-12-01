import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSkeletonSlots,
  clampSkeletonCount,
  resolveImageRenderMode,
  shouldRenderSkeletonOverlay,
} from './imageLoaderState';

test('resolveImageRenderMode returns fallback when src is empty or failed', () => {
  assert.equal(
    resolveImageRenderMode({ src: '', failed: false, loaded: false, showSkeleton: true }),
    'fallback'
  );
  assert.equal(
    resolveImageRenderMode({ src: '   ', failed: false, loaded: true, showSkeleton: false }),
    'fallback'
  );
  assert.equal(
    resolveImageRenderMode({
      src: 'https://example.com/photo.png',
      failed: true,
      loaded: false,
      showSkeleton: true,
    }),
    'fallback'
  );
});

test('resolveImageRenderMode returns loading only when showSkeleton is enabled and not yet loaded', () => {
  assert.equal(
    resolveImageRenderMode({
      src: 'https://example.com/photo.png',
      failed: false,
      loaded: false,
      showSkeleton: true,
    }),
    'loading'
  );
  assert.equal(
    shouldRenderSkeletonOverlay({
      src: 'https://example.com/photo.png',
      failed: false,
      loaded: false,
      showSkeleton: true,
    }),
    true
  );
  assert.equal(
    resolveImageRenderMode({
      src: 'https://example.com/photo.png',
      failed: false,
      loaded: true,
      showSkeleton: true,
    }),
    'ready'
  );
  assert.equal(
    resolveImageRenderMode({
      src: 'https://example.com/photo.png',
      failed: false,
      loaded: false,
      showSkeleton: false,
    }),
    'ready'
  );
});

test('clampSkeletonCount and buildSkeletonSlots produce deterministic bounded indices', () => {
  assert.equal(clampSkeletonCount(0), 1);
  assert.equal(clampSkeletonCount(-5), 1);
  assert.equal(clampSkeletonCount(99), 12);
  assert.equal(clampSkeletonCount(Number.NaN), 1);
  assert.deepEqual(buildSkeletonSlots(4), [0, 1, 2, 3]);
  assert.deepEqual(buildSkeletonSlots(3.6), [0, 1, 2, 3]);
});
