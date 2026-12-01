export function formatCreditsPtBr(credits: number | null | undefined): string {
  const safe = Math.max(0, Math.floor(Number(credits) || 0));
  return new Intl.NumberFormat('pt-BR').format(safe);
}

export function computeCreditBarPercent(
  credits: number | null | undefined,
  monthlyQuotaCredits: number | null | undefined
): number {
  const safeCredits = Math.max(0, Number(credits) || 0);
  if (safeCredits === 0) return 0;

  const safeQuota = Math.max(1, Number(monthlyQuotaCredits) || 10);
  const ratio = Math.round((safeCredits / safeQuota) * 100);
  return Math.min(100, Math.max(8, ratio));
}
