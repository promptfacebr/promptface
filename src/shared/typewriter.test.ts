import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getNextTypewriterStep,
  getVisibleTypewriterSlice,
  type TypewriterState,
} from './typewriter';

test('getNextTypewriterStep types character by character and pauses at end of phrase', () => {
  const phrases = ['Milão', 'Dubai'];
  let state: TypewriterState = { phraseIndex: 0, charCount: 0, phase: 'typing' };

  for (let i = 0; i < 4; i++) {
    const step = getNextTypewriterStep(phrases, state, { typeSpeedMs: 40, holdMs: 2000 });
    assert.ok(step);
    state = step.nextState;
    assert.equal(state.phase, 'typing');
    assert.equal(step.delayMs, 40);
  }

  const finalChar = getNextTypewriterStep(phrases, state, { typeSpeedMs: 40, holdMs: 2000 });
  assert.ok(finalChar);
  assert.equal(finalChar.nextState.charCount, 5);
  assert.equal(finalChar.nextState.phase, 'pausing');
  assert.equal(finalChar.delayMs, 2000);
  assert.equal(getVisibleTypewriterSlice(phrases, finalChar.nextState), 'Milão');
});

test('getNextTypewriterStep transitions from pausing to deleting and cycles to next phrase', () => {
  const phrases = ['A', 'B'];
  const paused: TypewriterState = { phraseIndex: 0, charCount: 1, phase: 'pausing' };

  const startDelete = getNextTypewriterStep(phrases, paused, { deleteSpeedMs: 25 });
  assert.ok(startDelete);
  assert.equal(startDelete.nextState.phase, 'deleting');

  const cleared = getNextTypewriterStep(phrases, startDelete.nextState, {
    deleteSpeedMs: 25,
    betweenMs: 200,
  });
  assert.ok(cleared);
  assert.equal(cleared.nextState.phraseIndex, 1);
  assert.equal(cleared.nextState.charCount, 0);
  assert.equal(cleared.nextState.phase, 'typing');
  assert.equal(cleared.delayMs, 200);
});

test('getNextTypewriterStep stops cleanly when loop is false on last phrase', () => {
  const phrases = ['PromptFace'];
  const state: TypewriterState = { phraseIndex: 0, charCount: 9, phase: 'typing' };
  const done = getNextTypewriterStep(phrases, state, { loop: false });
  assert.ok(done);
  assert.equal(done.nextState.charCount, 10);
  assert.equal(getNextTypewriterStep(phrases, done.nextState, { loop: false }), null);
});
