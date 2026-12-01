import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCreditBarPercent,
  formatCompactCredits,
  formatCreditsPtBr,
  getDesktopNavIconClasses,
  getDesktopNavItemClasses,
} from './studioShell';

test('formatCreditsPtBr formats thousands in pt-BR and clamps negatives', () => {
  assert.equal(formatCreditsPtBr(1600), '1.600');
  assert.equal(formatCreditsPtBr(10), '10');
  assert.equal(formatCreditsPtBr(0), '0');
  assert.equal(formatCreditsPtBr(-25), '0');
  assert.equal(formatCreditsPtBr(undefined), '0');
});

test('formatCompactCredits keeps small numbers full and compacts 10k+', () => {
  assert.equal(formatCompactCredits(240), '240');
  assert.equal(formatCompactCredits(1600), '1.600');
  assert.equal(formatCompactCredits(12500), '12,5k');
  assert.equal(formatCompactCredits(-10), '0');
});

test('computeCreditBarPercent computes bounded bar fill width', () => {
  assert.equal(computeCreditBarPercent(0, 100), 0);
  assert.equal(computeCreditBarPercent(1, 1000), 8);
  assert.equal(computeCreditBarPercent(50, 100), 50);
  assert.equal(computeCreditBarPercent(1600, 1200), 100);
});

test('desktop pill sidebar styles highlight active route with #7C3AED icon and dark gray rounded bg', () => {
  const activeCollapsed = getDesktopNavItemClasses({ isActive: true, expanded: false });
  assert.ok(activeCollapsed.includes('bg-[#22212E]'));
  assert.ok(activeCollapsed.includes('rounded-2xl'));
  assert.ok(activeCollapsed.includes('w-11'));

  const inactiveExpanded = getDesktopNavItemClasses({ isActive: false, expanded: true });
  assert.ok(inactiveExpanded.includes('w-full'));
  assert.ok(inactiveExpanded.includes('justify-start'));

  assert.ok(getDesktopNavIconClasses(true).includes('text-[#7C3AED]'));
  const inactiveIcon = getDesktopNavIconClasses(false);
  assert.ok(inactiveIcon.includes('text-[#A1A1AA]'));
  assert.ok(inactiveIcon.includes('group-hover:text-[#7C3AED]'));
});

