import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Camera,
  Clapperboard,
  Coins,
  Crown,
  FolderOpen,
  Home,
  Images,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Shield,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getThemeToggleLabel } from '../shared/theme';
import { getPlanDisplayInfo } from '../shared/mySpaceAnalytics';
import { useCatalog } from '../shared/useCatalog';
import { CREDIT_COSTS } from '../shared/rules';
import { computeCreditBarPercent, formatCreditsPtBr } from '../shared/studioShell';
import { BrandLogo } from './BrandLogo';
import { CreditIndicator } from './CreditIndicator';
import { WelcomeTour } from './WelcomeTour';

const PRIMARY_NAV_ITEMS = [
  {
    to: '/',
    label: 'Início',
    end: true,
    icon: Home,
    tour: undefined as string | undefined,
    badge: undefined as string | undefined,
  },
  {
    to: '/criar',
    label: 'Criar foto',
    end: false,
    icon: Camera,
    tour: 'geracao',
    badge: undefined,
  },
  {
    to: '/cenarios',
    label: 'Cenários',
    end: false,
    icon: LayoutGrid,
    tour: undefined,
    badge: 'count' as const,
  },
  {
    to: '/studio',
    label: 'Studio',
    end: false,
    icon: SlidersHorizontal,
    tour: 'estudio',
    badge: 'BETA',
  },
] as const;

const SPACE_NAV_ITEMS = [
  {
    to: '/meu-espaco',
    label: 'Meu Espaço',
    end: false,
    icon: FolderOpen,
    tour: 'perfil' as string | undefined,
  },
  {
    to: '/galeria',
    label: 'Galeria',
    end: false,
    icon: Images,
    tour: undefined,
  },
  {
    to: '/planos',
    label: 'Planos',
    end: false,
    icon: Crown,
    tour: undefined,
  },
] as const;

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth();
  const { theme, isDark, toggleTheme } = useTheme();
  const { scenarios } = useCatalog();
  const navigate = useNavigate();

  const planInfo = getPlanDisplayInfo(user?.planId);
  const credits = user?.credits ?? 0;
  const formattedCredits = formatCreditsPtBr(credits);
  const creditBarPercent = computeCreditBarPercent(credits, planInfo.monthlyQuotaCredits);
  const initial = (user?.name || user?.email || '?').trim().charAt(0).toUpperCase();
  const activeScenarioCount = scenarios.filter((s) => s.active !== false).length;

  const handleLogout = async () => {
    onNavigate?.();
    await logout();
    navigate('/');
  };

  const navItemClass = ({ isActive }: { isActive: boolean }) =>
    `group flex items-center gap-2.5 rounded-xl border px-3 py-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700 dark:focus-visible:ring-[#8B5CF6] ${
      isActive
        ? 'border-violet-600/30 bg-violet-50 text-violet-950 shadow-xs dark:border-[#8B5CF6]/45 dark:bg-[#191628] dark:text-white'
        : 'border-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:bg-white/[0.04] dark:hover:text-white'
    }`;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Cabeçalho da marca */}
      <div className="flex h-16 shrink-0 items-center border-b border-slate-200/80 px-4 pr-14 dark:border-white/10 lg:pr-4">
        <Link
          to="/"
          onClick={onNavigate}
          aria-label="PromptFace Studio — Página inicial"
          className="inline-flex min-w-0 flex-col rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700 dark:focus-visible:ring-[#8B5CF6]"
        >
          <BrandLogo size="sm" />
          <span className="mt-0.5 pl-[43px] text-[10px] font-medium tracking-wide text-slate-500 dark:text-[#A1A1AA]">
            Studio
          </span>
        </Link>
      </div>

      {/* Navegação */}
      <nav
        aria-label="Navegação do estúdio"
        className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 space-y-1"
      >
        {PRIMARY_NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            {...(item.tour ? { 'data-welcome-tour': item.tour } : {})}
            className={navItemClass}
          >
            {({ isActive }) => (
              <>
                <item.icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    isActive
                      ? 'text-violet-700 dark:text-[#A855F7]'
                      : 'text-slate-500 group-hover:text-slate-800 dark:text-[#71717A] dark:group-hover:text-white'
                  }`}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {item.badge === 'count' && (
                  <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono-num text-[11px] font-medium text-slate-600 dark:bg-white/[0.06] dark:text-[#A1A1AA]">
                    {activeScenarioCount}
                  </span>
                )}
                {item.badge === 'BETA' && (
                  <span className="shrink-0 rounded-md border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    Beta
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}

        {/* Vídeo — em breve (apenas visual, alinhado dentro da coluna) */}
        <span
          aria-disabled="true"
          title="Criação de vídeos com o seu rosto — em breve"
          className="flex cursor-default items-center gap-2.5 rounded-xl border border-transparent px-3 py-2 text-[13px] font-medium text-slate-400 dark:text-[#71717A]"
        >
          <Clapperboard className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">Vídeo</span>
          <span className="shrink-0 rounded-md border border-violet-500/30 bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:border-[#8B5CF6]/35 dark:bg-[#8B5CF6]/15 dark:text-[#C4B5FD]">
            Em breve
          </span>
        </span>

        {/* Divisor de seção */}
        <p className="px-3 pt-4 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-[#71717A]">
          Meu espaço
        </p>

        {SPACE_NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            {...(item.tour ? { 'data-welcome-tour': item.tour } : {})}
            className={navItemClass}
          >
            {({ isActive }) => (
              <>
                <item.icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    isActive
                      ? 'text-violet-700 dark:text-[#A855F7]'
                      : 'text-slate-500 group-hover:text-slate-800 dark:text-[#71717A] dark:group-hover:text-white'
                  }`}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
              </>
            )}
          </NavLink>
        ))}

        {user?.role === 'admin' && (
          <NavLink to="/admin" onClick={onNavigate} className={navItemClass}>
            {({ isActive }) => (
              <>
                <Shield
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    isActive
                      ? 'text-violet-700 dark:text-[#A855F7]'
                      : 'text-slate-500 group-hover:text-slate-800 dark:text-[#71717A] dark:group-hover:text-white'
                  }`}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate">Painel Admin</span>
              </>
            )}
          </NavLink>
        )}
      </nav>

      {/* Cartão de créditos (saldo real + barra de progresso) */}
      <div className="shrink-0 px-3 pb-3">
        <Link
          to="/planos"
          onClick={onNavigate}
          className="block rounded-2xl border border-violet-300/75 bg-violet-50/75 p-3.5 transition-colors hover:border-violet-500 dark:border-white/10 dark:bg-[#13121B] dark:hover:border-[#8B5CF6]/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-violet-700 dark:text-[#A855F7]">
              {planInfo.label}
            </p>
            <span
              aria-hidden="true"
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-violet-300/80 text-violet-700 dark:border-white/10 dark:text-[#A855F7]"
            >
              <Coins className="h-3 w-3" />
            </span>
          </div>

          <p className="mt-1.5 flex items-baseline gap-1.5 leading-none">
            <span className="font-display text-xl font-bold tabular-nums text-slate-950 dark:text-white">
              {formattedCredits}
            </span>
            <span className="text-xs font-medium text-slate-600 dark:text-[#A1A1AA]">
              créditos
            </span>
          </p>

          <div
            aria-hidden="true"
            className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] transition-all duration-300"
              style={{ width: `${creditBarPercent}%` }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
            <span className="truncate text-slate-600 dark:text-[#A1A1AA]">
              Foto padrão: {CREDIT_COSTS.generate} cr
            </span>
            <span className="shrink-0 font-semibold text-violet-700 dark:text-[#C4B5FD]">
              Planos →
            </span>
          </div>
        </Link>
      </div>

      {/* Usuário + tema + sair */}
      <div className="shrink-0 border-t border-slate-200/80 px-3 py-3 dark:border-white/10">
        <div className="flex items-center gap-2 px-0.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7C3AED] to-[#EC4899] text-xs font-bold text-white"
          >
            {initial}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold text-slate-950 dark:text-white">
              {user?.name || 'Minha conta'}
            </span>
            <span className="block truncate text-[11px] text-slate-500 dark:text-[#A1A1AA]">
              {user?.email || planInfo.label}
            </span>
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            data-testid="theme-toggle-button"
            aria-pressed={!isDark}
            aria-label={getThemeToggleLabel(theme)}
            title={getThemeToggleLabel(theme)}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-white dark:hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
          >
            {isDark ? (
              <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-violet-800" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            aria-label="Sair da conta"
            title="Sair da conta"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-white dark:hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Shell do estúdio (área logada): sidebar fixa à esquerda no desktop e
 * gaveta com hambúrguer no celular. Substitui a Navbar de topo nas rotas
 * logadas (Início, Cenários, Criar, Studio, Planos, Galeria, Meu Espaço).
 */
export function StudioShell({ children }: { children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="flex min-h-screen items-start">
      {/* Sidebar fixa no desktop */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-white/10 dark:bg-[#0B0B10]/95 lg:flex">
        <SidebarContent />
      </aside>

      {/* Conteúdo + barra superior enxuta no celular */}
      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-40 flex h-14 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 sm:px-4 backdrop-blur-md dark:border-white/10 dark:bg-[#08080C]/90 lg:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-expanded={drawerOpen}
              aria-label="Abrir menu"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-300 text-slate-950 hover:bg-slate-100 dark:border-white/10 dark:text-white dark:hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <Link
              to="/"
              aria-label="PromptFace — Página inicial"
              className="inline-flex min-w-0 items-center"
            >
              <BrandLogo size="sm" />
            </Link>
          </div>

          <span className="max-[340px]:hidden inline-flex shrink-0">
            <CreditIndicator compact />
          </span>
        </div>
        {children}
      </div>

      {/* Gaveta no celular */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu do estúdio"
        >
          <button
            type="button"
            aria-label="Fechar menu"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
          />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#0B0B10]">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Fechar menu"
              className="absolute right-3 top-3.5 z-10 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-white dark:hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            <SidebarContent onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}

      <WelcomeTour />
    </div>
  );
}
