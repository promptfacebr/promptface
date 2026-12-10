import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Camera,
  ChevronDown,
  Clapperboard,
  Copy,
  Crown,
  Folder,
  FolderOpen,
  Gift,
  Home,
  Images,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Shield,
  SlidersHorizontal,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getThemeToggleLabel } from '../shared/theme';
import { getPlanDisplayInfo } from '../shared/mySpaceAnalytics';
import { getPlanOverrideLabel } from '../shared/planOverride';
import { useCatalog } from '../shared/useCatalog';
import { CREDIT_COSTS } from '../shared/rules';
import { CREDIT_COIN_P_URL } from '../shared/catalog';
import {
  computeCreditBarPercent,
  formatCompactCredits,
  formatCreditsPtBr,
  getActiveFolderForPath,
  getDesktopNavIconClasses,
  getDesktopNavItemClasses,
  getInitialOpenFolders,
  type StudioFolderId,
} from '../shared/studioShell';
import { BrandLogo } from './BrandLogo';
import { CreditIndicator } from './CreditIndicator';
import { WelcomeTour } from './WelcomeTour';

const HOME_NAV_ITEM = {
  to: '/',
  label: 'Início',
  end: true,
  icon: Home,
} as const;

const CREATION_NAV_ITEMS = [
  {
    to: '/prompts',
    label: 'Prompts',
    end: false,
    icon: LayoutGrid,
    tour: 'prompts' as string | undefined,
    badge: 'count' as const,
  },
  {
    to: '/criar?modo=copiar',
    label: 'Criar prompt',
    end: false,
    icon: Copy,
    tour: 'criar-prompt' as string | undefined,
    badge: undefined as string | undefined,
  },
  {
    to: '/criar',
    label: 'Criar foto',
    end: false,
    icon: Camera,
    tour: 'geracao' as string | undefined,
    badge: 'EM_BREVE' as const,
  },
  {
    to: '/studio',
    label: 'Studio',
    end: false,
    icon: SlidersHorizontal,
    tour: 'estudio' as string | undefined,
    badge: 'EM_BREVE' as const,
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
    to: '/perfil-visual',
    label: 'Perfil Visual',
    end: false,
    icon: UserCheck,
    tour: undefined,
  },
  {
    to: '/convites',
    label: 'Convites',
    end: false,
    icon: Gift,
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

// Galeria da Comunidade: aba separada, fora de "Meu Espaço".
const COMMUNITY_NAV_ITEMS = [
  {
    to: '/galeria',
    label: 'Galeria',
    end: false,
    icon: Images,
    tour: undefined,
  },
] as const;

interface CollapsedTooltipState {
  label: string;
  top: number;
  left: number;
}

function DesktopFloatingSidebar({
  expanded,
  onToggleExpanded,
}: {
  expanded: boolean;
  onToggleExpanded: () => void;
}) {
  const { user, logout, planOverride, isPlanOverrideActive, effectivePlanId } = useAuth();
  const { theme, isDark, toggleTheme } = useTheme();
  const { scenarios } = useCatalog();
  const location = useLocation();
  const navigate = useNavigate();
  const [tooltip, setTooltip] = useState<CollapsedTooltipState | null>(null);
  /**
   * O modo Copiar vive em /criar?modo=copiar. O NavLink sozinho marcaria
   * 'Criar foto' e 'Copiar foto' como ativos ao mesmo tempo (só olha o
   * caminho e ignora a query), então o ativo real é resolvido aqui.
   */
  const isCopyMode =
    location.pathname === '/criar' &&
    new URLSearchParams(location.search).get('modo') === 'copiar';
  const resolveCreationNavActive = (to: string, navIsActive: boolean) =>
    to === '/criar?modo=copiar'
      ? isCopyMode
      : to === '/criar'
        ? navIsActive && !isCopyMode
        : navIsActive;
  const [hasToggled, setHasToggled] = useState(false);
  const [togglePulse, setTogglePulse] = useState(false);
  const activeFolder = getActiveFolderForPath(location.pathname);
  const [openFolders, setOpenFolders] = useState<Record<StudioFolderId, boolean>>(() =>
    getInitialOpenFolders(activeFolder),
  );

  useEffect(() => {
    if (!activeFolder) return;
    setOpenFolders((prev) => (prev[activeFolder] ? prev : { ...prev, [activeFolder]: true }));
  }, [activeFolder]);

  const toggleFolder = (folderId: StudioFolderId) => {
    setOpenFolders((prev) => ({ ...prev, [folderId]: !prev[folderId] }));
  };

  useEffect(() => {
    if (!togglePulse) return;
    const timer = window.setTimeout(() => setTogglePulse(false), 240);
    return () => window.clearTimeout(timer);
  }, [togglePulse]);

  const planInfo = getPlanDisplayInfo(user?.planId);
  // Rótulo do plano que o cartão mostra: o plano EFETIVO (o de teste, quando
  // o admin está testando outro plano), não o plano real — senão o cartão diz
  // "PLANO PREMIUM" ao mesmo tempo que o selo diz "Testando como Gratuito".
  // Os créditos e a barra continuam do plano real (o saldo não muda no teste).
  const displayPlanLabel = getPlanDisplayInfo(effectivePlanId).label;
  const credits = user?.credits ?? 0;
  const formattedCredits = formatCreditsPtBr(credits);
  const compactCredits = formatCompactCredits(credits);
  const creditBarPercent = computeCreditBarPercent(credits, planInfo.monthlyQuotaCredits);
  const initial = (user?.name || user?.email || '?').trim().charAt(0).toUpperCase();
  const activeScenarioCount = scenarios.filter((s) => s.active !== false).length;

  useEffect(() => {
    if (expanded) {
      setTooltip(null);
    }
  }, [expanded]);

  const showTooltip = (el: HTMLElement, label: string) => {
    if (expanded) return;
    const rect = el.getBoundingClientRect();
    setTooltip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 12,
    });
  };

  const hideTooltip = () => setTooltip(null);

  const handleLogout = async () => {
    hideTooltip();
    await logout();
    navigate('/');
  };

  return (
    <>
      <div
        data-testid="desktop-studio-sidebar"
        data-expanded={expanded ? 'true' : 'false'}
        className={`dark flex h-full flex-col border-r border-white/10 bg-[#0B0B10]/95 text-white backdrop-blur-md transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          expanded ? 'w-64' : 'w-[72px]'
        }`}
      >
        {/* Marca PromptFace no topo */}
        <div
          className={`flex h-12 shrink-0 items-center border-b border-white/[0.08] ${
            expanded ? 'px-4' : 'justify-center px-2'
          }`}
        >
          <Link
            to="/"
            aria-label="PromptFace — Página inicial"
            onMouseEnter={(e) => showTooltip(e.currentTarget, 'PromptFace')}
            onMouseLeave={hideTooltip}
            onFocus={(e) => showTooltip(e.currentTarget, 'PromptFace')}
            onBlur={hideTooltip}
            className="inline-flex min-w-0 items-center justify-center rounded-xl p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
          >
            <BrandLogo size="md" showWordmark={expanded} animateEntrance={!hasToggled} />
          </Link>
        </div>

        {/* Navegação com subpastas animadas */}
        <nav
          aria-label="Navegação do estúdio"
          onScroll={hideTooltip}
          className={`pf-sidebar-scroll flex-1 overflow-y-auto overflow-x-hidden py-1.5 ${
            expanded ? 'px-3 space-y-1' : 'px-2 space-y-0.5'
          }`}
        >
          {/* Início */}
          <NavLink
            to={HOME_NAV_ITEM.to}
            end={HOME_NAV_ITEM.end}
            aria-label={HOME_NAV_ITEM.label}
            onMouseEnter={(e) => showTooltip(e.currentTarget, HOME_NAV_ITEM.label)}
            onMouseLeave={hideTooltip}
            onFocus={(e) => showTooltip(e.currentTarget, HOME_NAV_ITEM.label)}
            onBlur={hideTooltip}
            className={({ isActive }) => getDesktopNavItemClasses({ isActive, expanded })}
          >
            {({ isActive }) => (
              <>
                <HOME_NAV_ITEM.icon className={getDesktopNavIconClasses(isActive)} aria-hidden="true" />
                {expanded && (
                  <span className="min-w-0 flex-1 truncate whitespace-nowrap">{HOME_NAV_ITEM.label}</span>
                )}
              </>
            )}
          </NavLink>

          {expanded ? (
            <>
              {/* Subpasta: Criação */}
              <div>
                <button
                  type="button"
                  data-testid="sidebar-folder-criacao"
                  aria-expanded={openFolders.criacao}
                  onClick={() => toggleFolder('criacao')}
                  className="group flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA] transition-colors hover:bg-white/[0.04] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
                >
                  {openFolders.criacao ? (
                    <FolderOpen
                      className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                        activeFolder === 'criacao'
                          ? 'text-[#7C3AED]'
                          : 'text-[#8B5CF6]/80 group-hover:text-[#A855F7]'
                      }`}
                      aria-hidden="true"
                    />
                  ) : (
                    <Folder
                      className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                        activeFolder === 'criacao'
                          ? 'text-[#7C3AED]'
                          : 'text-[#71717A] group-hover:text-[#A855F7]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate">Criação</span>
                  {!openFolders.criacao && activeFolder === 'criacao' && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-[#7C3AED] shrink-0"
                    />
                  )}
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 text-[#71717A] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                      openFolders.criacao ? 'rotate-0' : '-rotate-90'
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    openFolders.criacao
                      ? 'grid-rows-[1fr] opacity-100'
                      : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div
                      className={`ml-3.5 mt-0.5 space-y-0.5 border-l border-white/10 pl-2.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                        openFolders.criacao ? 'translate-y-0' : '-translate-y-1.5'
                      }`}
                    >
                      {CREATION_NAV_ITEMS.map((item) => (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.end}
                          aria-label={item.label}
                          tabIndex={openFolders.criacao ? 0 : -1}
                          {...(item.tour ? { 'data-welcome-tour': item.tour } : {})}
                          className={({ isActive }) =>
                            getDesktopNavItemClasses({
                              isActive: resolveCreationNavActive(item.to, isActive),
                              expanded: true,
                              nested: true,
                            })
                          }
                        >
                          {({ isActive }) => (
                            <>
                              <item.icon
                                className={getDesktopNavIconClasses(
                                  resolveCreationNavActive(item.to, isActive),
                                  true,
                                )}
                                aria-hidden="true"
                              />
                              <span className="min-w-0 flex-1 truncate whitespace-nowrap">
                                {item.label}
                              </span>
                              {item.badge === 'count' && (
                                <span className="shrink-0 rounded-md bg-white/[0.06] px-1.5 py-0.5 font-mono-num text-[10px] font-medium text-[#A1A1AA]">
                                  {activeScenarioCount}
                                </span>
                              )}
                              {item.badge === 'EM_BREVE' && (
                                <span className="shrink-0 rounded-md border border-[#8B5CF6]/35 bg-[#8B5CF6]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#C4B5FD]">
                                  Em breve
                                </span>
                              )}
                            </>
                          )}
                        </NavLink>
                      ))}

                      {/* Vídeo — em breve */}
                      <span
                        aria-disabled="true"
                        className="group flex w-full cursor-default items-center gap-2.5 rounded-xl border border-transparent px-2.5 py-1.5 text-[13px] font-medium text-[#71717A]"
                      >
                        <Clapperboard
                          className="h-[16px] w-[16px] shrink-0 text-[#A1A1AA]/70"
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 truncate whitespace-nowrap">Vídeo</span>
                        <span className="shrink-0 rounded-md border border-[#8B5CF6]/35 bg-[#8B5CF6]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#C4B5FD]">
                          Em breve
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Subpasta: Meu Espaço */}
              <div>
                <button
                  type="button"
                  data-testid="sidebar-folder-espaco"
                  aria-expanded={openFolders.espaco}
                  onClick={() => toggleFolder('espaco')}
                  className="group flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA] transition-colors hover:bg-white/[0.04] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
                >
                  {openFolders.espaco ? (
                    <FolderOpen
                      className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                        activeFolder === 'espaco'
                          ? 'text-[#7C3AED]'
                          : 'text-[#8B5CF6]/80 group-hover:text-[#A855F7]'
                      }`}
                      aria-hidden="true"
                    />
                  ) : (
                    <Folder
                      className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                        activeFolder === 'espaco'
                          ? 'text-[#7C3AED]'
                          : 'text-[#71717A] group-hover:text-[#A855F7]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate">Meu Espaço</span>
                  {!openFolders.espaco && activeFolder === 'espaco' && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-[#7C3AED] shrink-0"
                    />
                  )}
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 text-[#71717A] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                      openFolders.espaco ? 'rotate-0' : '-rotate-90'
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    openFolders.espaco
                      ? 'grid-rows-[1fr] opacity-100'
                      : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div
                      className={`ml-3.5 mt-0.5 space-y-0.5 border-l border-white/10 pl-2.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                        openFolders.espaco ? 'translate-y-0' : '-translate-y-1.5'
                      }`}
                    >
                      {SPACE_NAV_ITEMS.map((item) => (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.end}
                          aria-label={item.label}
                          tabIndex={openFolders.espaco ? 0 : -1}
                          {...(item.tour ? { 'data-welcome-tour': item.tour } : {})}
                          className={({ isActive }) =>
                            getDesktopNavItemClasses({ isActive, expanded: true, nested: true })
                          }
                        >
                          {({ isActive }) => (
                            <>
                              <item.icon
                                className={getDesktopNavIconClasses(isActive, true)}
                                aria-hidden="true"
                              />
                              <span className="min-w-0 flex-1 truncate whitespace-nowrap">
                                {item.label}
                              </span>
                            </>
                          )}
                        </NavLink>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Subpasta: Comunidade */}
              <div>
                <button
                  type="button"
                  data-testid="sidebar-folder-comunidade"
                  aria-expanded={openFolders.comunidade}
                  onClick={() => toggleFolder('comunidade')}
                  className="group flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA] transition-colors hover:bg-white/[0.04] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
                >
                  {openFolders.comunidade ? (
                    <FolderOpen
                      className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                        activeFolder === 'comunidade'
                          ? 'text-[#7C3AED]'
                          : 'text-[#8B5CF6]/80 group-hover:text-[#A855F7]'
                      }`}
                      aria-hidden="true"
                    />
                  ) : (
                    <Folder
                      className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                        activeFolder === 'comunidade'
                          ? 'text-[#7C3AED]'
                          : 'text-[#71717A] group-hover:text-[#A855F7]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate">Comunidade</span>
                  {!openFolders.comunidade && activeFolder === 'comunidade' && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-[#7C3AED] shrink-0"
                    />
                  )}
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 text-[#71717A] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                      openFolders.comunidade ? 'rotate-0' : '-rotate-90'
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    openFolders.comunidade
                      ? 'grid-rows-[1fr] opacity-100'
                      : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div
                      className={`ml-3.5 mt-0.5 space-y-0.5 border-l border-white/10 pl-2.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                        openFolders.comunidade ? 'translate-y-0' : '-translate-y-1.5'
                      }`}
                    >
                      {COMMUNITY_NAV_ITEMS.map((item) => (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.end}
                          aria-label={item.label}
                          tabIndex={openFolders.comunidade ? 0 : -1}
                          {...(item.tour ? { 'data-welcome-tour': item.tour } : {})}
                          className={({ isActive }) =>
                            getDesktopNavItemClasses({ isActive, expanded: true, nested: true })
                          }
                        >
                          {({ isActive }) => (
                            <>
                              <item.icon
                                className={getDesktopNavIconClasses(isActive, true)}
                                aria-hidden="true"
                              />
                              <span className="min-w-0 flex-1 truncate whitespace-nowrap">
                                {item.label}
                              </span>
                            </>
                          )}
                        </NavLink>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Modo recolhido: atalhos diretos de 1 clique com tooltips */}
              {CREATION_NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  aria-label={item.label}
                  {...(item.tour ? { 'data-welcome-tour': item.tour } : {})}
                  onMouseEnter={(e) => showTooltip(e.currentTarget, item.label)}
                  onMouseLeave={hideTooltip}
                  onFocus={(e) => showTooltip(e.currentTarget, item.label)}
                  onBlur={hideTooltip}
                  className={({ isActive }) =>
                    getDesktopNavItemClasses({
                      isActive: resolveCreationNavActive(item.to, isActive),
                      expanded: false,
                    })
                  }
                >
                  {({ isActive }) => (
                    <item.icon
                      className={getDesktopNavIconClasses(
                        resolveCreationNavActive(item.to, isActive),
                      )}
                      aria-hidden="true"
                    />
                  )}
                </NavLink>
              ))}

              <span
                aria-disabled="true"
                tabIndex={0}
                aria-label="Vídeo — em breve"
                onMouseEnter={(e) => showTooltip(e.currentTarget, 'Vídeo · Em breve')}
                onMouseLeave={hideTooltip}
                onFocus={(e) => showTooltip(e.currentTarget, 'Vídeo · Em breve')}
                onBlur={hideTooltip}
                className="group mx-auto flex h-9 w-9 cursor-default items-center justify-center rounded-xl border border-transparent text-[#71717A] transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
              >
                <Clapperboard
                  className="h-[18px] w-[18px] shrink-0 text-[#A1A1AA]/70 transition-colors group-hover:text-[#7C3AED]"
                  aria-hidden="true"
                />
              </span>

              <div aria-hidden="true" className="mx-auto my-1 h-px w-7 bg-white/10" />

              {SPACE_NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  aria-label={item.label}
                  {...(item.tour ? { 'data-welcome-tour': item.tour } : {})}
                  onMouseEnter={(e) => showTooltip(e.currentTarget, item.label)}
                  onMouseLeave={hideTooltip}
                  onFocus={(e) => showTooltip(e.currentTarget, item.label)}
                  onBlur={hideTooltip}
                  className={({ isActive }) => getDesktopNavItemClasses({ isActive, expanded: false })}
                >
                  {({ isActive }) => (
                    <item.icon className={getDesktopNavIconClasses(isActive)} aria-hidden="true" />
                  )}
                </NavLink>
              ))}

              <div aria-hidden="true" className="mx-auto my-1 h-px w-7 bg-white/10" />

              {COMMUNITY_NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  aria-label={item.label}
                  {...(item.tour ? { 'data-welcome-tour': item.tour } : {})}
                  onMouseEnter={(e) => showTooltip(e.currentTarget, item.label)}
                  onMouseLeave={hideTooltip}
                  onFocus={(e) => showTooltip(e.currentTarget, item.label)}
                  onBlur={hideTooltip}
                  className={({ isActive }) => getDesktopNavItemClasses({ isActive, expanded: false })}
                >
                  {({ isActive }) => (
                    <item.icon className={getDesktopNavIconClasses(isActive)} aria-hidden="true" />
                  )}
                </NavLink>
              ))}
            </>
          )}

          {user?.role === 'admin' && (
            <NavLink
              to="/admin"
              aria-label="Painel Admin"
              onMouseEnter={(e) => showTooltip(e.currentTarget, 'Painel Admin')}
              onMouseLeave={hideTooltip}
              onFocus={(e) => showTooltip(e.currentTarget, 'Painel Admin')}
              onBlur={hideTooltip}
              className={({ isActive }) => getDesktopNavItemClasses({ isActive, expanded })}
            >
              {({ isActive }) => (
                <>
                  <Shield className={getDesktopNavIconClasses(isActive)} aria-hidden="true" />
                  {expanded && (
                    <span className="min-w-0 flex-1 truncate whitespace-nowrap">Painel Admin</span>
                  )}
                </>
              )}
            </NavLink>
          )}
        </nav>

        {/* Cartão de créditos */}
        <div className={`shrink-0 ${expanded ? 'px-3 pb-2' : 'px-2 pb-2'}`}>
          {expanded ? (
            <Link
              to="/planos"
              className="block rounded-2xl border border-white/10 bg-[#13121B] p-2.5 transition-[border-color] hover:border-[#7C3AED]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#A855F7]">
                  {displayPlanLabel}
                </p>
                <span className="relative h-7 w-7 shrink-0 overflow-hidden rounded-full ring-1 ring-[#A855F7]/35 shadow-sm shadow-[#7C3AED]/30 pf-coin-mask">
                  <img
                    src={CREDIT_COIN_P_URL}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="h-full w-full scale-[1.18] rounded-full object-cover"
                  />
                  <span aria-hidden="true" className="pf-coin-shine" />
                </span>
              </div>

              <p className="mt-1 flex items-baseline gap-1.5 leading-none">
                <span className="font-display text-lg font-bold tabular-nums text-white">
                  {formattedCredits}
                </span>
                <span className="text-[11px] font-medium text-[#A1A1AA]">créd. (em breve)</span>
              </p>

              <div
                aria-hidden="true"
                className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] transition-all duration-300"
                  style={{ width: `${creditBarPercent}%` }}
                />
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate text-[10px] text-[#A1A1AA]">Para gerar no site</span>
                <span className="shrink-0 font-semibold text-[#C4B5FD]">Planos →</span>
              </div>
            </Link>
          ) : (
            <Link
              to="/planos"
              aria-label={`${formattedCredits} créditos — Planos${
                isPlanOverrideActive && planOverride
                  ? ` — Testando como ${getPlanOverrideLabel(planOverride)}`
                  : ''
              }`}
              onMouseEnter={(e) =>
                showTooltip(
                  e.currentTarget,
                  `${formattedCredits} créditos · Planos${
                    isPlanOverrideActive && planOverride
                      ? ` · Testando como ${getPlanOverrideLabel(planOverride)}`
                      : ''
                  }`
                )
              }
              onMouseLeave={hideTooltip}
              onFocus={(e) => showTooltip(e.currentTarget, `${formattedCredits} créditos · Planos`)}
              onBlur={hideTooltip}
              className="group mx-auto flex w-12 flex-col items-center justify-center gap-0.5 rounded-2xl border border-white/10 bg-[#14141C] py-2 text-center transition-colors hover:border-[#7C3AED]/60 hover:bg-[#22212E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
            >
              <span className="relative h-6 w-6 overflow-hidden rounded-full ring-1 ring-[#A855F7]/35 pf-coin-mask">
                <img
                  src={CREDIT_COIN_P_URL}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="h-full w-full scale-[1.18] rounded-full object-cover"
                />
                <span aria-hidden="true" className="pf-coin-shine" />
              </span>
              <span className="font-mono-num text-[10px] font-bold leading-none text-white">
                {compactCredits}
              </span>
            </Link>
          )}
          {/* Selo do override de plano (só para o admin): deixa claro que as
              travas estão usando um plano de teste, não o plano real. */}
          {expanded && isPlanOverrideActive && planOverride && (
            <Link
              to="/admin"
              title="Você está testando outro plano — clique para alterar ou voltar ao seu plano real"
              className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-[#7C3AED]/50 bg-[#7C3AED]/15 px-2.5 py-2 text-[11px] font-semibold text-[#C4B5FD] transition-colors hover:border-[#7C3AED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
            >
              <span className="truncate">
                Testando como {getPlanOverrideLabel(planOverride)}
              </span>
              <span className="shrink-0 underline underline-offset-2">alterar</span>
            </Link>
          )}
        </div>

        {/* Usuário + controles + botão de expandir/recolher na base */}
        <div
          className={`shrink-0 border-t border-white/[0.08] ${
            expanded ? 'px-3 py-2' : 'px-2 py-2'
          }`}
        >
          {expanded ? (
            <div className="flex items-center gap-2 px-0.5">
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7C3AED] to-[#EC4899] text-xs font-bold text-white"
              >
                {initial}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-white">
                  {user?.name || 'Minha conta'}
                </span>
                <span className="block truncate text-[11px] text-[#A1A1AA]">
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
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 text-white transition-colors hover:border-[#7C3AED]/50 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
              >
                {isDark ? (
                  <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-[#A855F7]" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                aria-label="Sair da conta"
                title="Sair da conta"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 text-[#A1A1AA] transition-colors hover:border-[#7C3AED]/50 hover:bg-white/[0.06] hover:text-[#7C3AED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1.5">
              <span
                tabIndex={0}
                aria-label={user?.name || 'Minha conta'}
                onMouseEnter={(e) =>
                  showTooltip(e.currentTarget, user?.name || user?.email || 'Minha conta')
                }
                onMouseLeave={hideTooltip}
                onFocus={(e) =>
                  showTooltip(e.currentTarget, user?.name || user?.email || 'Minha conta')
                }
                onBlur={hideTooltip}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#7C3AED] to-[#EC4899] text-xs font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
              >
                {initial}
              </span>
              <button
                type="button"
                onClick={toggleTheme}
                data-testid="theme-toggle-button"
                aria-pressed={!isDark}
                aria-label={getThemeToggleLabel(theme)}
                onMouseEnter={(e) => showTooltip(e.currentTarget, getThemeToggleLabel(theme))}
                onMouseLeave={hideTooltip}
                onFocus={(e) => showTooltip(e.currentTarget, getThemeToggleLabel(theme))}
                onBlur={hideTooltip}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-[#14141C] text-white transition-colors hover:border-[#7C3AED]/50 hover:bg-[#22212E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
              >
                {isDark ? (
                  <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-[#A855F7]" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                aria-label="Sair da conta"
                onMouseEnter={(e) => showTooltip(e.currentTarget, 'Sair da conta')}
                onMouseLeave={hideTooltip}
                onFocus={(e) => showTooltip(e.currentTarget, 'Sair da conta')}
                onBlur={hideTooltip}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-[#14141C] text-[#A1A1AA] transition-colors hover:border-[#7C3AED]/50 hover:bg-[#22212E] hover:text-[#7C3AED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="mt-1.5 border-t border-white/[0.08] pt-1.5">
            <button
              type="button"
              data-testid="sidebar-toggle-button"
              aria-expanded={expanded}
              aria-label={expanded ? 'Recolher menu lateral' : 'Expandir menu lateral'}
              onClick={() => {
                setHasToggled(true);
                setTogglePulse(true);
                onToggleExpanded();
              }}
              onMouseEnter={(e) => showTooltip(e.currentTarget, 'Expandir')}
              onMouseLeave={hideTooltip}
              onFocus={(e) => showTooltip(e.currentTarget, 'Expandir')}
              onBlur={hideTooltip}
              className={`group flex h-9 items-center justify-center rounded-xl border border-white/10 bg-[#14141C] text-[#A1A1AA] transition-all duration-200 hover:border-[#7C3AED]/55 hover:bg-[#22212E] hover:text-[#A78BFA] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] motion-reduce:transition-none ${
                expanded ? 'w-full' : 'mx-auto w-9'
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className={`h-[17px] w-[17px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                  togglePulse ? 'scale-90' : 'scale-100 group-hover:scale-105'
                }`}
              >
                {/* Preenchimento sutil da coluna lateral do ícone ao expandir */}
                <rect
                  x="3.75"
                  y="3.75"
                  rx="2"
                  height="16.5"
                  className={`fill-[#7C3AED] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    expanded ? 'w-[7px] opacity-35' : 'w-[4.75px] opacity-15 group-hover:opacity-25'
                  }`}
                />
                {/* Moldura externa arredondada */}
                <rect
                  x="3"
                  y="3"
                  width="18"
                  height="18"
                  rx="3.5"
                  stroke="currentColor"
                  strokeWidth="1.75"
                />
                {/* Divisória vertical que desliza ao abrir/recolher */}
                <line
                  x1="8.75"
                  y1="3.5"
                  x2="8.75"
                  y2="20.5"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  className={`transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                    expanded ? 'translate-x-[2.25px]' : 'translate-x-0'
                  }`}
                />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Tooltip escuro em pílula quando a barra está recolhida */}
      {!expanded && tooltip && (
        <div
          role="tooltip"
          data-testid="sidebar-collapsed-tooltip"
          style={{ top: `${tooltip.top}px`, left: `${tooltip.left}px` }}
          className="pointer-events-none fixed z-50 -translate-y-1/2 rounded-full border border-white/15 bg-[#12121A] px-3.5 py-1.5 text-xs font-medium text-white shadow-[0_12px_30px_-6px_rgba(0,0,0,0.85)] whitespace-nowrap"
        >
          {tooltip.label}
        </div>
      )}
    </>
  );
}

function MobileDrawerContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout, planOverride, isPlanOverrideActive, effectivePlanId } = useAuth();
  const { theme, isDark, toggleTheme } = useTheme();
  const { scenarios } = useCatalog();
  const location = useLocation();
  const navigate = useNavigate();
  const activeFolder = getActiveFolderForPath(location.pathname);
  const [openFolders, setOpenFolders] = useState<Record<StudioFolderId, boolean>>(() =>
    getInitialOpenFolders(activeFolder),
  );
  /**
   * O modo Copiar vive em /criar?modo=copiar. O NavLink sozinho marcaria
   * 'Criar foto' e 'Copiar foto' como ativos ao mesmo tempo (só olha o
   * caminho e ignora a query), então o ativo real é resolvido aqui.
   */
  const isCopyMode =
    location.pathname === '/criar' &&
    new URLSearchParams(location.search).get('modo') === 'copiar';
  const resolveCreationNavActive = (to: string, navIsActive: boolean) =>
    to === '/criar?modo=copiar'
      ? isCopyMode
      : to === '/criar'
        ? navIsActive && !isCopyMode
        : navIsActive;

  useEffect(() => {
    if (!activeFolder) return;
    setOpenFolders((prev) => (prev[activeFolder] ? prev : { ...prev, [activeFolder]: true }));
  }, [activeFolder]);

  const toggleFolder = (folderId: StudioFolderId) => {
    setOpenFolders((prev) => ({ ...prev, [folderId]: !prev[folderId] }));
  };

  const planInfo = getPlanDisplayInfo(user?.planId);
  // Mesmo motivo do DesktopFloatingSidebar: o cartão mostra o plano efetivo
  // (o de teste), não o plano real, para não contradizer o selo de teste.
  const displayPlanLabel = getPlanDisplayInfo(effectivePlanId).label;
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
    `group flex items-center gap-2.5 rounded-xl border px-3 py-2 text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700 dark:focus-visible:ring-[#8B5CF6] ${
      isActive
        ? 'border-violet-600/30 bg-violet-50 text-violet-950 shadow-xs dark:border-[#8B5CF6]/45 dark:bg-[#191628] dark:text-white'
        : 'border-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:bg-white/[0.04] dark:hover:text-white'
    }`;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden">
      {/* Cabeçalho da marca */}
      <div className="flex h-16 shrink-0 items-center border-b border-slate-200/80 px-4 pr-14 dark:border-white/10">
        <Link
          to="/"
          onClick={onNavigate}
          aria-label="PromptFace — Página inicial"
          className="inline-flex min-w-0 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700 dark:focus-visible:ring-[#8B5CF6]"
        >
          <BrandLogo size="md" />
        </Link>
      </div>

      {/* Navegação com subpastas animadas */}
      <nav
        aria-label="Navegação do estúdio"
        className="pf-sidebar-scroll flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 space-y-1.5"
      >
        <NavLink
          to={HOME_NAV_ITEM.to}
          end={HOME_NAV_ITEM.end}
          onClick={onNavigate}
          className={navItemClass}
        >
          {({ isActive }) => (
            <>
              <HOME_NAV_ITEM.icon
                className={`h-4 w-4 shrink-0 transition-colors ${
                  isActive
                    ? 'text-violet-700 dark:text-[#7C3AED]'
                    : 'text-slate-500 group-hover:text-slate-800 dark:text-[#71717A] dark:group-hover:text-[#7C3AED]'
                }`}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 truncate">{HOME_NAV_ITEM.label}</span>
            </>
          )}
        </NavLink>

        {/* Subpasta: Criação */}
        <div>
          <button
            type="button"
            aria-expanded={openFolders.criacao}
            onClick={() => toggleFolder('criacao')}
            className="group flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:bg-white/[0.04] dark:hover:text-white"
          >
            {openFolders.criacao ? (
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
            ) : (
              <Folder className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="min-w-0 flex-1 truncate">Criação</span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-300 ${
                openFolders.criacao ? 'rotate-0' : '-rotate-90'
              }`}
              aria-hidden="true"
            />
          </button>

          <div
            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              openFolders.criacao
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0 pointer-events-none'
            }`}
          >
            <div className="overflow-hidden">
              <div className="ml-3 mt-0.5 space-y-0.5 border-l border-slate-200 pl-2.5 dark:border-white/10">
                {CREATION_NAV_ITEMS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      navItemClass({ isActive: resolveCreationNavActive(item.to, isActive) })
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <item.icon
                          className={`h-4 w-4 shrink-0 transition-colors ${
                            resolveCreationNavActive(item.to, isActive)
                              ? 'text-violet-700 dark:text-[#7C3AED]'
                              : 'text-slate-500 group-hover:text-slate-800 dark:text-[#71717A] dark:group-hover:text-[#7C3AED]'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        {item.badge === 'count' && (
                          <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono-num text-[11px] font-medium text-slate-600 dark:bg-white/[0.06] dark:text-[#A1A1AA]">
                            {activeScenarioCount}
                          </span>
                        )}
                        {item.badge === 'EM_BREVE' && (
                          <span className="shrink-0 rounded-md border border-violet-500/35 bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:border-[#8B5CF6]/35 dark:bg-[#8B5CF6]/15 dark:text-[#C4B5FD]">
                            Em breve
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                ))}

                {/* Vídeo — em breve */}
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
              </div>
            </div>
          </div>
        </div>

        {/* Subpasta: Meu Espaço */}
        <div>
          <button
            type="button"
            aria-expanded={openFolders.espaco}
            onClick={() => toggleFolder('espaco')}
            className="group flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:bg-white/[0.04] dark:hover:text-white"
          >
            {openFolders.espaco ? (
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
            ) : (
              <Folder className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="min-w-0 flex-1 truncate">Meu Espaço</span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-300 ${
                openFolders.espaco ? 'rotate-0' : '-rotate-90'
              }`}
              aria-hidden="true"
            />
          </button>

          <div
            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              openFolders.espaco
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0 pointer-events-none'
            }`}
          >
            <div className="overflow-hidden">
              <div className="ml-3 mt-0.5 space-y-0.5 border-l border-slate-200 pl-2.5 dark:border-white/10">
                {SPACE_NAV_ITEMS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={navItemClass}
                  >
                    {({ isActive }) => (
                      <>
                        <item.icon
                          className={`h-4 w-4 shrink-0 transition-colors ${
                            isActive
                              ? 'text-violet-700 dark:text-[#7C3AED]'
                              : 'text-slate-500 group-hover:text-slate-800 dark:text-[#71717A] dark:group-hover:text-[#7C3AED]'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Subpasta: Comunidade */}
        <div>
          <button
            type="button"
            aria-expanded={openFolders.comunidade}
            onClick={() => toggleFolder('comunidade')}
            className="group flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:bg-white/[0.04] dark:hover:text-white"
          >
            {openFolders.comunidade ? (
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
            ) : (
              <Folder className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="min-w-0 flex-1 truncate">Comunidade</span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-300 ${
                openFolders.comunidade ? 'rotate-0' : '-rotate-90'
              }`}
              aria-hidden="true"
            />
          </button>

          <div
            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              openFolders.comunidade
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0 pointer-events-none'
            }`}
          >
            <div className="overflow-hidden">
              <div className="ml-3 mt-0.5 space-y-0.5 border-l border-slate-200 pl-2.5 dark:border-white/10">
                {COMMUNITY_NAV_ITEMS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={navItemClass}
                  >
                    {({ isActive }) => (
                      <>
                        <item.icon
                          className={`h-4 w-4 shrink-0 transition-colors ${
                            isActive
                              ? 'text-violet-700 dark:text-[#7C3AED]'
                              : 'text-slate-500 group-hover:text-slate-800 dark:text-[#71717A] dark:group-hover:text-[#7C3AED]'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          </div>
        </div>

        {user?.role === 'admin' && (
          <NavLink to="/admin" onClick={onNavigate} className={navItemClass}>
            {({ isActive }) => (
              <>
                <Shield
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    isActive
                      ? 'text-violet-700 dark:text-[#7C3AED]'
                      : 'text-slate-500 group-hover:text-slate-800 dark:text-[#71717A] dark:group-hover:text-[#7C3AED]'
                  }`}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate">Painel Admin</span>
              </>
            )}
          </NavLink>
        )}
      </nav>

      {/* Cartão de créditos */}
      <div className="shrink-0 px-3 pb-3">
        <Link
          to="/planos"
          onClick={onNavigate}
          className="block rounded-2xl border border-violet-300/75 bg-violet-50/75 p-3.5 transition-[border-color] hover:border-violet-500 dark:border-white/10 dark:bg-[#13121B] dark:hover:border-[#8B5CF6]/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-violet-700 dark:text-[#A855F7]">
              {displayPlanLabel}
            </p>
            <span
              aria-hidden="true"
              className="relative h-6 w-6 shrink-0 overflow-hidden rounded-full ring-1 ring-[#A855F7]/35 pf-coin-mask"
            >
              <img
                src={CREDIT_COIN_P_URL}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="h-full w-full scale-[1.18] rounded-full object-cover"
              />
              <span aria-hidden="true" className="pf-coin-shine" />
            </span>
          </div>

          <p className="mt-1.5 flex items-baseline gap-1.5 leading-none">
            <span className="font-display text-xl font-bold tabular-nums text-slate-950 dark:text-white">
              {formattedCredits}
            </span>
            <span className="text-[11px] font-medium text-slate-600 dark:text-[#A1A1AA]">
              créd. (em breve)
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
            <span className="truncate text-[10px] text-slate-600 dark:text-[#A1A1AA]">Para gerar no site</span>
            <span className="shrink-0 font-semibold text-violet-700 dark:text-[#C4B5FD]">
              Planos →
            </span>
          </div>
        </Link>
        {/* Selo do override de plano (só para o admin): deixa claro que as
            travas estão usando um plano de teste, não o plano real. */}
        {isPlanOverrideActive && planOverride && (
          <Link
            to="/admin"
            onClick={onNavigate}
            title="Você está testando outro plano — toque para alterar ou voltar ao seu plano real"
            className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-violet-400/60 bg-violet-100/70 px-3 py-2 text-[11px] font-semibold text-violet-800 dark:border-[#7C3AED]/50 dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]"
          >
            <span className="truncate">
              Testando como {getPlanOverrideLabel(planOverride)}
            </span>
            <span className="shrink-0 underline underline-offset-2">alterar</span>
          </Link>
        )}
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

// O menu lateral abre por padrão e lembra a escolha da pessoa: quando ela
// recolhe (ou expande) a barra, a preferência fica salva no navegador e a
// próxima visita/atualização abre do jeito que ela deixou.
const SIDEBAR_EXPANDED_STORAGE_KEY = 'promptface_sidebar_expanded';

function readSidebarExpanded(): boolean {
  try {
    const raw = window.localStorage.getItem(SIDEBAR_EXPANDED_STORAGE_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

/**
 * Shell do estúdio (área logada): barra lateral flutuante em pílula no desktop
 * (aberta por padrão; lembra a escolha da pessoa no navegador e não fecha
 * sozinha ao atualizar a página) e gaveta com hambúrguer no celular.
 */
export function StudioShell({ children }: { children: ReactNode }) {
  const [expanded, setExpanded] = useState<boolean>(() => readSidebarExpanded());
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleToggleExpanded = () => {
    const next = !expanded;
    try {
      window.localStorage.setItem(SIDEBAR_EXPANDED_STORAGE_KEY, String(next));
    } catch {
      // Navegador sem acesso ao armazenamento: a escolha só não persiste.
    }
    setExpanded(next);
  };

  return (
    <div className="flex min-h-screen items-start">
      {/* Sidebar fixa à esquerda no desktop */}
      <aside className="sticky top-0 hidden h-screen shrink-0 z-30 lg:flex">
        <DesktopFloatingSidebar
          expanded={expanded}
          onToggleExpanded={handleToggleExpanded}
        />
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
              <BrandLogo size="sm" animateEntrance />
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
            <MobileDrawerContent onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}

      <WelcomeTour />
    </div>
  );
}
