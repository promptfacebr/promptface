import { useEffect } from 'react';
import {
  clearCreateDraft,
  readCreateDraft,
  resolveInitialCreateDraft,
  writeCreateDraft,
  type CreateDraftData,
  type ResolveInitialCreateDraftInput,
} from './createDraft';

export function getInitialCreateDraftState(
  options: Omit<ResolveInitialCreateDraftInput, 'savedDraft'>
): CreateDraftData {
  const savedDraft = readCreateDraft();
  return resolveInitialCreateDraft({
    ...options,
    savedDraft,
  });
}

/**
 * Persists /criar creation form progress in real time into localStorage
 * whenever any configuration field changes, preventing lost work on reload.
 */
export function useCreateDraftPersistence(draft: Omit<CreateDraftData, 'updatedAt'>): {
  resetSavedDraft: () => void;
} {
  useEffect(() => {
    writeCreateDraft({
      ...draft,
      updatedAt: Date.now(),
    });
  }, [
    draft.mode,
    draft.dockKind,
    draft.selectedCategoryFilter,
    draft.selectedScenarioId,
    draft.outfit,
    draft.environment,
    draft.pose,
    draft.lighting,
    draft.style,
    draft.aspectRatio,
    draft.freePrompt,
    draft.hasCustomizedScenarioFields,
  ]);

  return {
    resetSavedDraft: () => clearCreateDraft(),
  };
}
