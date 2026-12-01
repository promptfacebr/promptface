import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canCompareStudioState,
  describeStudioActiveChanges,
  formatStudioVersionLabel,
} from './studioWorkspace.ts';

describe('studioWorkspace helpers', () => {
  it('canCompareStudioState allows comparing on either AI version changes or local grading adjustments', () => {
    assert.equal(
      canCompareStudioState({ hasVersionDiff: false, adjustmentsDirty: false }),
      false
    );
    assert.equal(
      canCompareStudioState({ hasVersionDiff: true, adjustmentsDirty: false }),
      true
    );
    assert.equal(
      canCompareStudioState({ hasVersionDiff: false, adjustmentsDirty: true }),
      true
    );
  });

  it('formatStudioVersionLabel formats original and versioned states cleanly', () => {
    assert.equal(formatStudioVersionLabel(0, -1), 'Versão original');
    assert.equal(formatStudioVersionLabel(3, -1), 'Versão original');
    assert.equal(formatStudioVersionLabel(3, 0), 'Edição v1 de 3');
    assert.equal(formatStudioVersionLabel(3, 2), 'Edição v3 de 3');
  });

  it('describeStudioActiveChanges summarizes mask strokes and local grading tags', () => {
    assert.deepEqual(
      describeStudioActiveChanges({ maskStrokeCount: 0, adjustmentsDirty: false }),
      []
    );
    assert.deepEqual(
      describeStudioActiveChanges({
        maskStrokeCount: 1,
        adjustmentsDirty: true,
        activeFilterLabel: 'Cinematográfico',
      }),
      ['Área pintada (1 traço)', 'Filtro Cinematográfico']
    );
    assert.deepEqual(
      describeStudioActiveChanges({
        maskStrokeCount: 3,
        adjustmentsDirty: true,
        activeFilterLabel: 'Original',
      }),
      ['Área pintada (3 traços)', 'Ajustes de cor e luz']
    );
  });
});
