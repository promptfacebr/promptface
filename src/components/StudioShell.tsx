import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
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
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getThemeToggleLabel } from '../shared/theme';
import { getPlanDisplayInfo } from '../shared/mySpaceAnalytics';
import { BrandLogo } from './BrandLogo';
import { CreditIndicator } from './CreditIndicator';
import { WelcomeTour } from './WelcomeTour';

const NAV_ITEMS = [
  { to: '/', label: 'Início', end: true, icon: Home, tour: undefined as string | undefined },
  { to: '/cenarios', label: 'Cenários', end: false, icon: LayoutGrid, tour: undefined },
  { to: '/criar', label: 'Criar', end: false, icon: Sparkles, tour: 'geracao' },
  { to: '/studio', label: 'Studio', end: false, icon: SlidersHorizontal, tour: 'estudio' },
  { to: '/planos', label: 'Planos', end: false, icon: Crown, tour: undefined },
  { to: '/galeria', label: 'Galeria', end: false, icon: Images, tour: undefined },
  { to: '/meu-espaco', label: 'Meu Espaço', end: false, icon: FolderOpen, tour: 'perfil' },
] as const;

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth();
  const { theme, isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const planLabel = getPlanDisplayInfo(user?.planId).label;
  const credits = user?.credits ?? 0;
  const initial = (user?.name || user?.email || '?').trim().charAt(0).toUpperCase();

  const handleLogout = async () => {
    onNavigate?.();
    await logout();
    navigate('/');
  };

  return (
    <div className="flex h-full flex-col">
      {/* Logo */}
      <div className="flex h-16 shrink-0 items-center px-5">
        <Link
          to="/"
          onClick={onNavigate}
          aria-label="PromptFace — Página inicial"
          className="inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700 dark:focus-visible:ring-[#8B5CF6] rounded-lg"
        >
          <BrandLogo size="md" />
        </Link>
      </div>

      {/* Navegação */}
      <nav aria-label="Navegação do estúdio" className="mt-2 flex-1 space-y-1 overflow-y-auto px-3">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            {...(item.tour ? { 'data-welcome-tour': item.tour } : {})}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700 dark:focus-visible:ring-[#8B5CF6] ${
                isActive
                  ? 'bg-gradient-to-r from-[#7C3AED] to-[#A855F7] text-white shadow-md shadow-[#7C3AED]/25'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:bg-white/5 dark:hover:text-white'
              }`
            }
          >
            <item.icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
          </NavLink>
        ))}

        {/* Vídeo — em breve (só visual, sem rota) */}
        <span
          aria-disabled="true"
          title="Criação de vídeos com o seu rosto — em breve"
          className="flex cursor-default items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-400 dark:text-[#71717A]"
        >
          <Clapperboard className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">Vídeo</span>
          <span className="rounded-full bg-[#7C3AED] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
            Em breve
          </span>
        </span>
      </nav>

      {/* Cartão de créditos (saldo real) */}
      <div className="shrink-0 px-3 pb-3">
        <Link
          to="/planos"
          onClick={onNavigate}
          className="block rounded-2xl border border-violet-600/30 bg-gradient-to-br from-[#7C3AED]/15 via-[#17171F] to-[#17171F] p-3.5 transition-colors hover:border-[#8B5CF6]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] dark:border-[#8B5CF6]/30"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-700 dark:text-[#C4B5FD]">
            {planLabel}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-lg font-bold leading-none text-slate-950 dark:text-white">
            <Coins className="h-4 w-4 text-violet-700 dark:text-[#8B5CF6]" aria-hidden="true" />
            {credits} créditos
          </p>
          <p className="mt-1.5 text-xs font-medium text-violet-700 hover:text-violet-950 dark:text-[#A855F7] dark:hover:text-white">
            Ver planos →
          </p>
        </Link>
      </div>

      {/* Usuário + tema + sair */}
      <div className="shrink-0 border-t border-slate-200 px-3 py-3 dark:border-white/10">
        <div className="flex items-center gap-2.5 px-1">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7C3AED] to-[#EC4899] text-sm font-bold text-white"
          >
            {initial}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-slate-950 dark:text-white">
              {user?.name || 'Minha conta'}
            </span>
            <span className="block truncate text-xs text-slate-500 dark:text-[#A1A1AA]">
              {user?.email}
            </span>
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            data-testid="theme-toggle-button"
            aria-pressed={!isDark}
            aria-label={getThemeToggleLabel(theme)}
            title={getThemeToggleLabel(theme)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-white dark:hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 text-violet-800" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            aria-label="Sair da conta"
            title="Sair da conta"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-white dark:hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Shell do estúdio (área logada): sidebar escura à esquerda no desktop e
 * gaveta com hambúrguer no celular. Substitui a Navbar de topo nas rotas
 * logadas (Início, Cenários, Criar, Studio, Planos, Galeria, Meu Espaço);
 * as páginas públicas continuam com a Navbar normal.
 */
export function StudioShell({ children }: { children: ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="flex items-start">
      {/* Sidebar fixa no desktop */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-slate-200 bg-white dark:border-white/10 dark:bg-[#0B0B10] lg:flex xl:w-72">
        <SidebarContent />
      </aside>

      {/* Conteúdo + barra superior no celular */}
      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md dark:border-white/10 dark:bg-[#08080C]/90 lg:hidden">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-expanded={drawerOpen}
            aria-label="Abrir menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-300 text-slate-950 hover:bg-slate-100 dark:border-white/10 dark:text-white dark:hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <Link to="/" aria-label="PromptFace — Página inicial" className="inline-flex min-w-0 flex-1 items-center">
            <BrandLogo size="sm" />
          </Link>
          <span className="inline-flex shrink-0">
            <CreditIndicator compact />
          </span>
        </div>
        {children}
      </div>

      {/* Gaveta no celular */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu do estúdio">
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
              className="absolute right-3 top-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-white dark:hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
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
