export function formatPromptCounterText(totalCount: number): string {
  const safeTotal = Number.isFinite(totalCount) ? Math.max(0, Math.floor(totalCount)) : 0;
  if (safeTotal < 50) {
    return `São ${safeTotal} prompts prontos para usar`;
  }
  const bucket = Math.floor(safeTotal / 50) * 50;
  return `São mais de ${bucket} prompts prontos para usar`;
}
