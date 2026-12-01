export type CreateLibraryFilter = 'all' | 'favorites';

export interface CreateLibrarySearchable {
  id: string;
  scenarioTitle: string;
  categoryName: string;
  promptUsed: string;
  favorite: boolean;
  status?: 'pending' | 'completed' | 'failed';
}

export function filterCreateLibraryItems<T extends CreateLibrarySearchable>(
  items: readonly T[],
  options: {
    filterTab: CreateLibraryFilter;
    query: string;
  }
): T[] {
  const normalizedQuery = options.query.trim().toLowerCase();

  return items.filter((item) => {
    if (item.status === 'failed') return false;
    if (options.filterTab === 'favorites' && !item.favorite) return false;
    if (!normalizedQuery) return true;

    const haystack = `${item.scenarioTitle} ${item.categoryName} ${item.promptUsed}`.toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}

export function countCustomizedSceneFields(params: {
  mode: 'preset' | 'free' | 'copy';
  outfit: string;
  environment: string;
  pose: string;
  lighting: string;
  style: string;
  defaults?: {
    defaultOutfit: string;
    defaultEnvironment: string;
    defaultPose: string;
    defaultLighting: string;
    defaultStyle: string;
  };
  defaultLightingFallback: string;
  defaultStyleFallback: string;
}): number {
  if (params.mode === 'free' || params.mode === 'copy') {
    let count = 0;
    if (params.lighting !== params.defaultLightingFallback) count += 1;
    if (params.style !== params.defaultStyleFallback) count += 1;
    return count;
  }

  if (!params.defaults) return 0;
  let count = 0;
  if (params.outfit !== params.defaults.defaultOutfit) count += 1;
  if (params.environment !== params.defaults.defaultEnvironment) count += 1;
  if (params.pose !== params.defaults.defaultPose) count += 1;
  if (params.lighting !== params.defaults.defaultLighting) count += 1;
  if (params.style !== params.defaults.defaultStyle) count += 1;
  return count;
}

export function formatShortCreationDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
  }).format(parsed);
}
