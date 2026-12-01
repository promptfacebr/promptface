export function formatCreditsPtBr(credits: number | null | undefined): string {
  const safe = Math.max(0, Math.floor(Number(credits) || 0));
  return new Intl.NumberFormat('pt-BR').format(safe);
}

export function formatCompactCredits(credits: number | null | undefined): string {
  const safe = Math.max(0, Math.floor(Number(credits) || 0));
  if (safe >= 10000) {
    const thousands = Math.floor(safe / 100) / 10;
    return `${String(thousands).replace('.', ',')}k`;
  }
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

export interface SidebarNavStyleOptions {
  isActive: boolean;
  expanded: boolean;
}

export function getDesktopNavItemClasses({
  isActive,
  expanded,
}: SidebarNavStyleOptions): string {
  const layout = expanded
    ? 'w-full justify-start gap-3 px-3 py-2.5'
    : 'mx-auto h-11 w-11 justify-center px-0';
  const surface = isActive
    ? 'bg-[#22212E] text-white border-white/10 shadow-inner shadow-black/30'
    : 'border-transparent text-[#D4D4D8] hover:bg-white/[0.06] hover:text-white';
  return `group relative flex items-center rounded-2xl border text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${layout} ${surface}`;
}

export function getDesktopNavIconClasses(isActive: boolean): string {
  return `h-[18px] w-[18px] shrink-0 transition-colors duration-150 ${
    isActive ? 'text-[#7C3AED]' : 'text-[#A1A1AA] group-hover:text-[#7C3AED]'
  }`;
}

