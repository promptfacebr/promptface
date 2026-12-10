export type MySpaceTabId =
  | 'prompts'
  | 'assinatura'
  | 'perfil'
  | 'referencias'
  | 'fotos'
  | 'resumo'
  | 'historico';

export interface MySpacePrimaryTab {
  id: 'prompts' | 'assinatura' | 'perfil' | 'referencias';
  label: string;
}

/**
 * Primary navigation tabs visible in Meu Espaço.
 * Créditos and legacy photo-generation tabs stay hidden ("em breve")
 * so mobile and desktop stay uncluttered and easy to scan.
 */
export const MY_SPACE_PRIMARY_TABS: readonly MySpacePrimaryTab[] = [
  { id: 'prompts', label: 'Meus prompts' },
  { id: 'assinatura', label: 'Meu plano' },
  { id: 'perfil', label: 'Perfil visual' },
  { id: 'referencias', label: 'Referências' },
] as const;

/**
 * Normalizes query `?tab=` values into supported MySpace tabs.
 * Legacy `?tab=creditos` resolves to `'assinatura'` (Meu plano) because
 * credits are not active yet ("em breve").
 */
export function normalizeMySpaceTab(rawTab: string | null | undefined): MySpaceTabId {
  switch (rawTab) {
    case 'prompts':
    case 'assinatura':
    case 'perfil':
    case 'referencias':
    case 'fotos':
    case 'resumo':
    case 'historico':
      return rawTab;
    case 'creditos':
      return 'assinatura';
    case 'favoritos':
      return 'prompts';
    default:
      return 'prompts';
  }
}

export type PromptLibrarySubTab = 'salvos' | 'criados' | 'exclusivo';

/**
 * Picks the most useful initial sub-tab inside "Meus prompts"
 * so a user with photo-created prompts and zero saved catalog prompts
 * lands directly on their content instead of an empty state.
 */
export function resolveDefaultPromptSubTab(counts: {
  savedCount: number;
  createdCount: number;
}): PromptLibrarySubTab {
  if (counts.savedCount === 0 && counts.createdCount > 0) {
    return 'criados';
  }
  return 'salvos';
}

export function formatPlanDisplayName(tier: 'free' | 'essencial' | 'pro' | 'premium'): string {
  switch (tier) {
    case 'premium':
      return 'PREMIUM';
    case 'pro':
      return 'PRO';
    case 'essencial':
      return 'Essencial';
    default:
      return 'Gratuito';
  }
}
