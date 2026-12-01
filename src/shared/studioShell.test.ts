import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCreditBarPercent, formatCreditsPtBr } from './studioShell';

test('formatCreditsPtBr formats thousands in pt-BR and clamps negatives', () => {
  assert.equal(formatCreditsPtBr(1600), '1.600');
  assert.equal(formatCreditsPtBr(10), '10');
  assert.equal(formatCreditsPtBr(0), '0');
  assert.equal(formatCreditsPtBr(-25), '0');
  assert.equal(formatCreditsPtBr(undefined), '0');
});

test('computeCreditBarPercent computes bounded bar fill width', () => {
  assert.equal(computeCreditBarPercent(0, 100), 0);
  assert.equal(computeCreditBarPercent(1, 1000), 8);
  assert.equal(computeCreditBarPercent(50, 100), 50);
  assert.equal(computeCreditBarPercent(1600, 1200), 100);
});
