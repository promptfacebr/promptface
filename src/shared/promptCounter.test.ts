import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPromptCounterText } from './promptCounter';

test('formatPromptCounterText renders exact count below 50 and rounded-down multiple of 50 at 50+', () => {
  assert.equal(formatPromptCounterText(0), 'São 0 prompts prontos para usar');
  assert.equal(formatPromptCounterText(49), 'São 49 prompts prontos para usar');
  assert.equal(formatPromptCounterText(50), 'São mais de 50 prompts prontos para usar');
  assert.equal(formatPromptCounterText(84), 'São mais de 50 prompts prontos para usar');
  assert.equal(formatPromptCounterText(100), 'São mais de 100 prompts prontos para usar');
  assert.equal(formatPromptCounterText(148), 'São mais de 100 prompts prontos para usar');
  assert.equal(formatPromptCounterText(215), 'São mais de 200 prompts prontos para usar');
  assert.equal(formatPromptCounterText(84).toLowerCase().includes('gratuit'), false);
});
