import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getActivePromptLibraryUser,
  getPromptLibraryStorageKey,
  setActivePromptLibraryUser,
} from './promptLibraryStorage';

test('getPromptLibraryStorageKey isolates storage per userId and guest', () => {
  assert.equal(getPromptLibraryStorageKey(null), 'pf_prompt_library_v1:guest');
  assert.equal(getPromptLibraryStorageKey(undefined), 'pf_prompt_library_v1:guest');
  assert.equal(getPromptLibraryStorageKey('   '), 'pf_prompt_library_v1:guest');
  assert.equal(getPromptLibraryStorageKey('user-123'), 'pf_prompt_library_v1:user-123');
  assert.notEqual(
    getPromptLibraryStorageKey('user-a'),
    getPromptLibraryStorageKey('user-b')
  );
});

test('setActivePromptLibraryUser tracks active account cleanly', () => {
  setActivePromptLibraryUser('user-abc');
  assert.equal(getActivePromptLibraryUser(), 'user-abc');
  setActivePromptLibraryUser('');
  assert.equal(getActivePromptLibraryUser(), null);
  setActivePromptLibraryUser(null);
  assert.equal(getActivePromptLibraryUser(), null);
});
