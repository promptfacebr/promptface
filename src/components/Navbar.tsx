import { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Gift, Menu, Moon, Sun, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getThemeShortLabel, getThemeToggleLabel } from '../shared/theme';
import { BrandLogo } from './BrandLogo';
import { CreditIndicator } from './CreditIndicator';
import { WelcomeTour } from './WelcomeTour';

export function Navbar() {
  const { user, logout } = useAuth();
  const { theme, isDark, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const isCopyMode =
    location.pathname === '/criar' &&
    new URLSearchParams(location.search).get('modo') === 'copiar';

  const navLinkClass = (isActive: boolean) =>
    `inline-flex items-center gap-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
      isActive
        ? 'text-slate-950 border-violet-700 dark:text-white dark:border-[#8B5CF6]'
        : 'text-slate-700 border-transparent hover:text-slate-950 hover:border-slate-400 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:border-white/30'
    }`;

  const handleLogout = async () => {
    setMobileOpen(false);
    await logout();
    navigate('/');
  };

  const toggleLabel = getThemeToggleLabel(theme);
  const toggleShort = getThemeShortLabel(theme);
  const veryLowCredits = user != null && user.credits < 10;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-300/90 bg-white/95 dark:border-white/10 dark:bg-[#08080C]/90 backdrop-blur-md transition-colors duration-200">
        <div className="mx-auto max-w-7xl px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Zone 1: Brand lockup */}
          <Link
            to="/"
            aria-label="PromptFace — Página inicial"
            className="inline-flex min-w-0 items-center whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700 dark:focus-visible:ring-[#8B5CF6] rounded-lg"
          >
            <span className="sm:hidden inline-flex items-center">
              <BrandLogo size="sm" animateEntrance />
            </span>
            <span className="hidden sm:inline-flex items-center">
              <BrandLogo size="md" animateEntrance />
            </span>
          </Link>

          {/* Zone 2: Single-line navigation links */}
          <nav aria-label="Navegação principal" className="hidden lg:flex items-center gap-5">
            <NavLink to="/" end className={({ isActive }) => navLinkClass(isActive)}>
              Início
            </NavLink>
            <NavLink
              to="/prompts"
              data-welcome-tour="prompts"
              className={({ isActive }) => navLinkClass(isActive)}
            >
              Prompts
            </NavLink>
            {user && (
              <>
                <Link
                  to="/criar?modo=copiar"
                  data-welcome-tour="criar-prompt"
                  className={navLinkClass(isCopyMode)}
                >
                  <span>Criar prompt</span>
                </Link>
                <Link
                  to="/criar"
                  data-welcome-tour="geracao"
                  className={navLinkClass(location.pathname === '/criar' && !isCopyMode)}
                >
                  <span>Criar</span>
                  <span className="rounded border border-violet-500/35 bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-violet-700 dark:border-[#8B5CF6]/40 dark:bg-[#8B5CF6]/15 dark:text-[#C4B5FD]">
                    Em breve
                  </span>
                </Link>
                <NavLink
                  to="/studio"
                  data-welcome-tour="estudio"
                  className={({ isActive }) => navLinkClass(isActive)}
                >
                  <span>Studio</span>
                  <span className="rounded border border-violet-500/35 bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-violet-700 dark:border-[#8B5CF6]/40 dark:bg-[#8B5CF6]/15 dark:text-[#C4B5FD]">
                    Em breve
                  </span>
                </NavLink>
              </>
            )}
            <NavLink to="/planos" className={({ isActive }) => navLinkClass(isActive)}>
              Planos
            </NavLink>
            {user && (
              <NavLink to="/galeria" className={({ isActive }) => navLinkClass(isActive)}>
                Galeria
              </NavLink>
            )}
          </nav>

          {/* Zone 3: Theme toggle + primary action */}
          <div className="hidden lg:flex items-center gap-3 shrink-0">
            <button
              type="button"
              data-testid="theme-toggle-button"
              onClick={toggleTheme}
              aria-pressed={!isDark}
              aria-label={toggleLabel}
              title={toggleLabel}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-300 bg-slate-100 text-slate-950 hover:bg-slate-200 hover:border-slate-500 dark:border-white/15 dark:bg-[#17171F] dark:text-white dark:hover:border-[#8B5CF6] dark:hover:bg-white/10 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700 dark:focus-visible:ring-[#8B5CF6]"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-violet-800 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden xl:inline">{toggleShort}</span>
            </button>

            {user ? (
              <>
                <CreditIndicator />
                {veryLowCredits && (
                  <Link
                    to="/convites"
                    aria-label="Ganhar créditos convidando amigos"
                    title="Ganhar créditos convidando amigos"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-violet-600/40 bg-violet-600/10 text-violet-700 hover:bg-violet-600/20 dark:border-[#8B5CF6]/40 dark:bg-[#8B5CF6]/10 dark:text-[#A855F7] dark:hover:bg-[#8B5CF6]/20 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
                  >
                    <Gift className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Convites</span>
                  </Link>
                )}
                <Link
                  to="/meu-espaco"
                  data-welcome-tour="perfil"
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider text-white bg-gradient-to-r from-[#A855F7] to-[#EC4899] shadow-lg shadow-[#7C3AED]/25 hover:brightness-110 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
                >
                  Meu Espaço
                </Link>
              </>
            ) : (
              <Link
                to="/login"
                className="px-5 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider text-white bg-gradient-to-r from-[#A855F7] to-[#EC4899] shadow-lg shadow-[#7C3AED]/25 hover:brightness-110 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
              >
                Entrar
              </Link>
            )}
          </div>

          {/* Mobile & Tablet controls */}
          <div className="lg:hidden flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="max-[359px]:hidden inline-flex">
              {user && <CreditIndicator compact />}
            </span>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
              className="inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 shrink-0 rounded-xl border border-slate-300 text-slate-950 hover:bg-slate-100 dark:border-white/10 dark:text-white dark:hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700 dark:focus-visible:ring-[#8B5CF6]"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile drawer */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-300 bg-white dark:border-white/10 dark:bg-[#08080C] px-4 py-4 space-y-2">
            <nav aria-label="Menu móvel" className="flex flex-col space-y-1">
              <Link
                to="/"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-3 rounded-xl text-sm font-medium text-slate-950 hover:bg-slate-100 dark:text-white dark:hover:bg-white/5"
              >
                Início
              </Link>
              <Link
                to="/prompts"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-3 rounded-xl text-sm font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5"
              >
                Prompts
              </Link>
              {user && (
                <>
                  <Link
                    to="/criar?modo=copiar"
                    onClick={() => setMobileOpen(false)}
                    className="px-3 py-3 rounded-xl text-sm font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5"
                  >
                    Criar prompt
                  </Link>
                  <Link
                    to="/criar"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-between px-3 py-3 rounded-xl text-sm font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5"
                  >
                    <span>Criar foto</span>
                    <span className="rounded border border-violet-500/35 bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:border-[#8B5CF6]/40 dark:bg-[#8B5CF6]/15 dark:text-[#C4B5FD]">
                      Em breve
                    </span>
                  </Link>
                  <Link
                    to="/studio"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center justify-between px-3 py-3 rounded-xl text-sm font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5"
                  >
                    <span>PromptFace Studio</span>
                    <span className="rounded border border-violet-500/35 bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:border-[#8B5CF6]/40 dark:bg-[#8B5CF6]/15 dark:text-[#C4B5FD]">
                      Em breve
                    </span>
                  </Link>
                </>
              )}
              <Link
                to="/planos"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-3 rounded-xl text-sm font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5"
              >
                Planos e Créditos
              </Link>
              {user && (
                <Link
                  to="/galeria"
                  onClick={() => setMobileOpen(false)}
                  className="px-3 py-3 rounded-xl text-sm font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5"
                >
                  Galeria da Comunidade
                </Link>
              )}
              <button
                type="button"
                onClick={toggleTheme}
                aria-pressed={!isDark}
                aria-label={toggleLabel}
                className="mt-1 flex w-full items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5"
              >
                {isDark ? (
                  <Sun className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
                ) : (
                  <Moon className="w-5 h-5 text-violet-800 shrink-0" aria-hidden="true" />
                )}
                <span>{toggleLabel}</span>
              </button>
              {user ? (
                <>
                  <Link
                    to="/perfil-visual"
                    onClick={() => setMobileOpen(false)}
                    className="px-3 py-3 rounded-xl text-sm font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5"
                  >
                    Meu Perfil Visual
                  </Link>
                  <Link
                    to="/meu-espaco"
                    onClick={() => setMobileOpen(false)}
                    className="mt-2 px-4 py-3 rounded-xl text-center text-xs font-semibold uppercase tracking-wider text-white bg-gradient-to-r from-[#A855F7] to-[#EC4899]"
                  >
                    Meu Espaço
                  </Link>
                  {veryLowCredits && (
                    <Link
                      to="/convites"
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-center text-sm font-semibold text-violet-700 bg-violet-600/10 border border-violet-600/40 dark:text-[#A855F7]"
                    >
                      <Gift className="w-4 h-4 shrink-0" aria-hidden="true" />
                      Indicar amigos
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="px-3 py-3 text-left rounded-xl text-sm font-medium text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5"
                  >
                    Sair da conta
                  </button>
                </>
              ) : (
                <Link
                  to="/login?modo=cadastro"
                  onClick={() => setMobileOpen(false)}
                  className="mt-2 px-4 py-3 rounded-xl text-center text-xs font-semibold uppercase tracking-wider text-white bg-gradient-to-r from-[#A855F7] to-[#EC4899]"
                >
                  Criar conta grátis
                </Link>
              )}
            </nav>
          </div>
        )}
      </header>
      <WelcomeTour />
    </>
  );
}
