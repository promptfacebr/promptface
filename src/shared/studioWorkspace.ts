export function canCompareStudioState(params: {
  hasVersionDiff: boolean;
  adjustmentsDirty: boolean;
}): boolean {
  return params.hasVersionDiff || params.adjustmentsDirty;
}

export function formatStudioVersionLabel(
  versionsCount: number,
  activeVersionIndex: number
): string {
  if (activeVersionIndex < 0 || versionsCount === 0) {
    return 'Versão original';
  }
  return `Edição v${activeVersionIndex + 1} de ${versionsCount}`;
}

export function describeStudioActiveChanges(params: {
  maskStrokeCount: number;
  adjustmentsDirty: boolean;
  activeFilterLabel?: string;
}): string[] {
  const tags: string[] = [];
  if (params.maskStrokeCount > 0) {
    tags.push(
      `Área pintada (${params.maskStrokeCount} ${
        params.maskStrokeCount === 1 ? 'traço' : 'traços'
      })`
    );
  }
  if (params.adjustmentsDirty) {
    tags.push(
      params.activeFilterLabel && params.activeFilterLabel !== 'Original'
        ? `Filtro ${params.activeFilterLabel}`
        : 'Ajustes de cor e luz'
    );
  }
  return tags;
}
