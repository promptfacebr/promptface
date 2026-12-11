const STORAGE_PREFIX = 'pf_prompt_library_v1';

let activePromptLibraryUserId: string | null = null;

/**
 * Returns the localStorage key scoped to the given user id so cached
 * favorites, created prompts, or admin overrides never flash across accounts
 * or guest sessions.
 */
export function getPromptLibraryStorageKey(userId?: string | null): string {
  const clean = typeof userId === 'string' ? userId.trim() : '';
  return clean ? `${STORAGE_PREFIX}:${clean}` : `${STORAGE_PREFIX}:guest`;
}

export function setActivePromptLibraryUser(userId?: string | null): void {
  const clean = typeof userId === 'string' ? userId.trim() : '';
  activePromptLibraryUserId = clean || null;
}

export function getActivePromptLibraryUser(): string | null {
  return activePromptLibraryUserId;
}
