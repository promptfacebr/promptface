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

export type StudioFolderId = 'criacao' | 'espaco' | 'comunidade';

const STANDALONE_AUTH_PATHS = new Set(['/lista-de-espera', '/login', '/256987456']);

export function shouldUseStudioShell(pathname: string, isAuthenticated: boolean): boolean {
  if (!isAuthenticated) return false;
  if (STANDALONE_AUTH_PATHS.has(pathname)) return false;
  if (pathname.startsWith('/minha-fila/')) return false;
  if (pathname.startsWith('/convite/')) return false;
  return true;
}

export function isProtectedStudioRoute(pathname: string, search = ''): boolean {
  if (
    pathname === '/meu-espaco' ||
    pathname === '/perfil-visual' ||
    pathname === '/admin'
  ) {
    return true;
  }
  if (pathname === '/criar') {
    const modo = new URLSearchParams(search).get('modo');
    return modo === 'copiar' || modo === 'copy';
  }
  return false;
}

export function hasStoredAuthSessionHint(storage?: Pick<Storage, 'length' | 'key'> | null): boolean {
  try {
    const target =
      storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!target) return false;
    for (let i = 0; i < target.length; i++) {
      const k = target.key(i);
      if (k && /^sb-.*-auth-token/.test(k)) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export function shouldHoldStudioShellChrome(options: {
  pathname: string;
  search?: string;
  authLoading: boolean;
  isAuthenticated: boolean;
  hasSessionHint: boolean;
}): boolean {
  if (!options.authLoading || options.isAuthenticated) return false;
  if (STANDALONE_AUTH_PATHS.has(options.pathname)) return false;
  if (options.pathname.startsWith('/minha-fila/')) return false;
  if (options.pathname.startsWith('/convite/')) return false;
  return (
    isProtectedStudioRoute(options.pathname, options.search) ||
    options.hasSessionHint
  );
}

export function getActiveFolderForPath(pathname: string): StudioFolderId | null {
  if (
    pathname === '/criar' ||
    pathname === '/prompts' ||
    pathname === '/studio'
  ) {
    return 'criacao';
  }
  if (
    pathname === '/meu-espaco' ||
    pathname === '/perfil-visual' ||
    pathname === '/convites' ||
    pathname === '/planos'
  ) {
    return 'espaco';
  }
  if (pathname === '/galeria') {
    return 'comunidade';
  }
  return null;
}

export function getInitialOpenFolders(
  activeFolder: StudioFolderId | null
): Record<StudioFolderId, boolean> {
  if (activeFolder === 'espaco') {
    return { criacao: false, espaco: true, comunidade: false };
  }
  if (activeFolder === 'comunidade') {
    return { criacao: false, espaco: false, comunidade: true };
  }
  return { criacao: true, espaco: false, comunidade: false };
}

export interface SidebarNavStyleOptions {
  isActive: boolean;
  expanded: boolean;
  nested?: boolean;
}

export function getDesktopNavItemClasses({
  isActive,
  expanded,
  nested = false,
}: SidebarNavStyleOptions): string {
  const layout = expanded
    ? nested
      ? 'w-full justify-start gap-2.5 px-2.5 py-1.5 rounded-xl'
      : 'w-full justify-start gap-3 px-3 py-2 rounded-2xl'
    : 'mx-auto h-9 w-9 justify-center px-0 rounded-xl';
  const surface = isActive
    ? 'bg-[#22212E] text-white border-white/10 shadow-inner shadow-black/30'
    : 'border-transparent text-[#D4D4D8] hover:bg-white/[0.06] hover:text-white';
  return `group relative flex items-center border text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${layout} ${surface}`;
}

export function getDesktopNavIconClasses(isActive: boolean, nested = false): string {
  const size = nested ? 'h-[16px] w-[16px]' : 'h-[18px] w-[18px]';
  return `${size} shrink-0 transition-colors duration-150 ${
    isActive ? 'text-[#7C3AED]' : 'text-[#A1A1AA] group-hover:text-[#7C3AED]'
  }`;
}


