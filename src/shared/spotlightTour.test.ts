import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSpotlightCutout,
  computeSpotlightPopoverPosition,
  isDedicatedTourOrAuthRoute,
  isDesktopTourViewport,
  shouldSuppressWelcomeTour,
} from './spotlightTour';

test('isDesktopTourViewport blocks auto-open on mobile widths (< 768px) and allows desktop', () => {
  assert.equal(isDesktopTourViewport(390), false);
  assert.equal(isDesktopTourViewport(767), false);
  assert.equal(isDesktopTourViewport(768), true);
  assert.equal(isDesktopTourViewport(1440), true);
});

test('shouldSuppressWelcomeTour prevents WelcomeTour from colliding with page tours or dedicated routes', () => {
  assert.equal(isDedicatedTourOrAuthRoute('/criar'), true);
  assert.equal(isDedicatedTourOrAuthRoute('/meu-espaco'), true);
  assert.equal(isDedicatedTourOrAuthRoute('/minha-fila/abc123'), true);
  assert.equal(isDedicatedTourOrAuthRoute('/'), false);

  assert.equal(shouldSuppressWelcomeTour('/criar', null), true);
  assert.equal(shouldSuppressWelcomeTour('/meu-espaco', null), true);
  assert.equal(shouldSuppressWelcomeTour('/', 'create'), true);
  assert.equal(shouldSuppressWelcomeTour('/', 'myspace'), true);
  assert.equal(shouldSuppressWelcomeTour('/', 'welcome'), false);
  assert.equal(shouldSuppressWelcomeTour('/', null), false);
});

test('buildSpotlightCutout pads target cleanly and clamps inside viewport bounds', () => {
  const cutout = buildSpotlightCutout(
    { top: 100, left: 200, width: 160, height: 40 },
    1440,
    900,
    8
  );
  assert.deepEqual(cutout, {
    top: 92,
    left: 192,
    width: 176,
    height: 56,
  });

  const clamped = buildSpotlightCutout(
    { top: 2, left: 2, width: 400, height: 30 },
    390,
    844,
    10
  );
  assert.equal(clamped.top, 4);
  assert.equal(clamped.left, 4);
  assert.ok(clamped.left + clamped.width <= 386);
});

test('computeSpotlightPopoverPosition places popover below or above cutout without overlapping', () => {
  const below = computeSpotlightPopoverPosition({
    cutout: { top: 80, left: 900, width: 180, height: 52 },
    viewportWidth: 1440,
    viewportHeight: 900,
    popoverWidth: 360,
    popoverHeight: 240,
  });
  assert.equal(below.placement, 'bottom');
  assert.ok(below.top >= 80 + 52);

  const above = computeSpotlightPopoverPosition({
    cutout: { top: 720, left: 820, width: 280, height: 54 },
    viewportWidth: 1440,
    viewportHeight: 900,
    popoverWidth: 360,
    popoverHeight: 240,
  });
  assert.equal(above.placement, 'top');
  assert.ok(above.top + 240 <= 720);
});

test('computeSpotlightPopoverPosition adapts cleanly on mobile so it does not cover bottom targets', () => {
  const mobileTop = computeSpotlightPopoverPosition({
    cutout: { top: 740, left: 16, width: 358, height: 56 },
    viewportWidth: 390,
    viewportHeight: 844,
    popoverWidth: 360,
    popoverHeight: 240,
  });
  assert.equal(mobileTop.placement, 'mobile-top');
  assert.ok(mobileTop.top + 240 <= 740);

  const mobileBottom = computeSpotlightPopoverPosition({
    cutout: { top: 120, left: 20, width: 200, height: 48 },
    viewportWidth: 390,
    viewportHeight: 844,
    popoverWidth: 360,
    popoverHeight: 240,
  });
  assert.equal(mobileBottom.placement, 'mobile-bottom');
  assert.ok(mobileBottom.top >= 120 + 48);
});
