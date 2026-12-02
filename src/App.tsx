import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { Navbar } from './components/Navbar';
import { StudioShell } from './components/StudioShell';
import { Footer } from './components/Footer';
import { Toaster } from './components/Toaster';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AdminMaintenanceBanner, MaintenanceView } from './components/MaintenanceView';
import { NeonBackdrop } from './components/NeonBackdrop';
import { HomePage } from './pages/HomePage';
import { normalizeInviteCode } from './shared/invites';
import { shouldUseStudioShell } from './shared/studioShell';

/**
 * Pré-lançamento (beta fechado, como Superhuman/Arc/Linear): quando a
 * chave 'waitlist_leadpage' está ligada em settings
 * (useAuth().config.waitlistLeadpageEnabled), visitantes deslogados só
 * veem a Leadpage (`/`) e `/lista-de-espera`. Todas as outras rotas
 * redirecionam para `/` — inclusive `/login`, que NÃO funciona no
 * pré-lançamento. A única porta de login é a rota secreta
 * ADMIN_ACCESS_PATH (só quem tem o número abre a tela de login). O
 * número NÃO é senha: ele só esconde a porta de quem não conhece o
 * endereço — a proteção real continua sendo a conta (só existe conta
 * de quem foi liberado na fila, porque o cadastro é travado no banco,
 * migração 16). Quem está logado vê o site completo. Quando a chave
 * desliga no lançamento, `/login` volta a funcionar sozinho e a rota
 * secreta continua valendo como atalho. Se o número vazar, basta
 * trocar esta constante.
 *
 * Painel pessoal da fila (`/minha-fila/<token>`, migração 18): também é
 * público no pré-lançamento — o token de 32 caracteres é a credencial;
 * sem ele, o painel não devolve nada. É por ele que o convidado cria a
 * conta quando a vaga abre.
 *
 * Links curtos (`/r/<código>`, migração 28): também públicos — o
 * redirecionamento precisa funcionar para qualquer visitante, logado
 * ou não; o destino é sempre um endereço do próprio site.
 */
const ADMIN_ACCESS_PATH = '/256987456';

const WaitlistLeadPage = lazy(() =>
  import('./pages/WaitlistLeadPage').then((m) => ({ default: m.WaitlistLeadPage }))
);
const WaitlistPanelPage = lazy(() =>
  import('./pages/WaitlistPanelPage').then((m) => ({ default: m.WaitlistPanelPage }))
);
const ScenariosPage = lazy(() =>
  import('./pages/ScenariosPage').then((m) => ({ default: m.ScenariosPage }))
);
const CreatePage = lazy(() =>
  import('./pages/CreatePage').then((m) => ({ default: m.CreatePage }))
);
const StudioPage = lazy(() =>
  import('./pages/StudioPage').then((m) => ({ default: m.StudioPage }))
);
const VisualProfilePage = lazy(() =>
  import('./pages/VisualProfilePage').then((m) => ({ default: m.VisualProfilePage }))
);
const MySpacePage = lazy(() =>
  import('./pages/MySpacePage').then((m) => ({ default: m.MySpacePage }))
);
const PlansPage = lazy(() =>
  import('./pages/PlansPage').then((m) => ({ default: m.PlansPage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const InvitePage = lazy(() =>
  import('./pages/InvitePage').then((m) => ({ default: m.InvitePage }))
);
const GalleryPage = lazy(() =>
  import('./pages/GalleryPage').then((m) => ({ default: m.GalleryPage }))
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const TermsPage = lazy(() =>
  import('./pages/LegalPages').then((m) => ({ default: m.TermsPage }))
);
const PrivacyPage = lazy(() =>
  import('./pages/LegalPages').then((m) => ({ default: m.PrivacyPage }))
);
const LgpdPage = lazy(() =>
  import('./pages/LegalPages').then((m) => ({ default: m.LgpdPage }))
);
const ShortLinkRedirectPage = lazy(() =>
  import('./pages/ShortLinkRedirectPage').then((m) => ({ default: m.ShortLinkRedirectPage }))
);
// TEMPORÁRIO — página de diagnóstico do reflexo/desfoque. Remover junto
// com a rota após o diagnóstico.
const TesteReflexoPage = lazy(() =>
  import('./pages/TesteReflexo').then((m) => ({ default: m.TesteReflexoPage }))
);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto max-w-6xl px-4 sm:px-6 py-24 flex flex-col items-center justify-center gap-3 text-center"
    >
      <div className="w-8 h-8 rounded-full border-2 border-violet-600/30 border-t-violet-600 dark:border-white/15 dark:border-t-[#A855F7] animate-spin" />
      <p className="text-xs font-medium text-slate-600 dark:text-[#A1A1AA]">
        Carregando página...
      </p>
    </div>
  );
}

/** /convite/CODIGO → /login?convite=CODIGO (abre o cadastro com o convite). */
function InviteRedirect() {
  const { code } = useParams();
  const inviteCode = normalizeInviteCode(code ?? null);
  return (
    <Navigate to={inviteCode ? `/login?convite=${inviteCode}` : '/login'} replace />
  );
}

function AppShell() {
  const { user, loading, config, refreshConfig } = useAuth();
  const location = useLocation();

  const maintenanceActive = Boolean(config.maintenance?.enabled);
  const waitlistLeadpageEnabled = config.waitlistLeadpageEnabled;
  const isAdmin = user?.role === 'admin';
  const showMaintenancePage =
    !loading &&
    maintenanceActive &&
    !isAdmin &&
    location.pathname !== ADMIN_ACCESS_PATH;

  const isDedicatedWaitlistRoute = location.pathname === '/lista-de-espera';
  // O painel pessoal é uma página focada: sem Navbar (menu do site +
  // botão Entrar) e sem Footer — só o cabeçalho enxuto da própria página.
  const isWaitlistPanelRoute = location.pathname.startsWith('/minha-fila/');
  // O redirecionamento do link curto também é focado: sem Navbar/Footer.
  const isShortLinkRoute = location.pathname.startsWith('/r/');
  const showWaitlistLeadPage =
    !showMaintenancePage &&
    (isDedicatedWaitlistRoute ||
      (waitlistLeadpageEnabled && location.pathname === '/' && !loading && !user));

  const waitingHomeAuthGate =
    !showMaintenancePage &&
    waitlistLeadpageEnabled &&
    location.pathname === '/' &&
    loading;

  // Trava do beta fechado: no pré-lançamento, visitante deslogado só
  // alcança a Leadpage, a rota dedicada da fila e a porta secreta de
  // login (ADMIN_ACCESS_PATH). `/login` NÃO é público: quem tenta cai
  // na fila. `/convite/:code` continua levando a `/login` (que no
  // pré-lançamento volta para `/` — o convite sozinho não abre
  // cadastro; a fila é a única porta até o link pessoal existir).
  // Qualquer outra rota volta para `/`. Logado vê tudo normalmente.
  // Enquanto `loading`, não redireciona (ainda não se sabe se há
  // usuário) — mostra o carregamento em vez da tela de login.
  const isPrelaunchPublicRoute =
    location.pathname === '/' ||
    location.pathname === '/lista-de-espera' ||
    location.pathname === '/teste-reflexo' ||
    location.pathname === ADMIN_ACCESS_PATH ||
    location.pathname.startsWith('/minha-fila/') ||
    location.pathname.startsWith('/r/') ||
    location.pathname.startsWith('/convite/');
  const waitingPrelaunchAuthGate =
    !showMaintenancePage &&
    waitlistLeadpageEnabled &&
    loading &&
    !isPrelaunchPublicRoute &&
    location.pathname !== '/';
  const prelaunchGateActive =
    !showMaintenancePage &&
    waitlistLeadpageEnabled &&
    !loading &&
    !user &&
    !isPrelaunchPublicRoute;

  // Todas as rotas da área logada usam o shell lateral do estúdio em vez
  // da Navbar de topo (mantendo intactos apenas os fluxos públicos/fila/login).
  const useStudioShell = shouldUseStudioShell(location.pathname, Boolean(user));

  const routesElement = (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/lista-de-espera" element={<WaitlistLeadPage />} />
      <Route path="/minha-fila/:token" element={<WaitlistPanelPage />} />
      <Route path={ADMIN_ACCESS_PATH} element={<LoginPage />} />
      <Route path="/cenarios" element={<ScenariosPage />} />
      <Route path="/planos" element={<PlansPage />} />
      <Route path="/convites" element={<InvitePage />} />
      <Route path="/galeria" element={<GalleryPage />} />
      <Route path="/convite/:code" element={<InviteRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/termos" element={<TermsPage />} />
      <Route path="/privacidade" element={<PrivacyPage />} />
      <Route path="/lgpd" element={<LgpdPage />} />
      <Route path="/r/:code" element={<ShortLinkRedirectPage />} />
      {/* TEMPORÁRIO — diagnóstico do reflexo/desfoque. Remover após. */}
      <Route path="/teste-reflexo" element={<TesteReflexoPage />} />

      <Route
        path="/criar"
        element={
          <ProtectedRoute>
            <CreatePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/studio"
        element={
          <ProtectedRoute>
            <StudioPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/perfil-visual"
        element={
          <ProtectedRoute>
            <VisualProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/meu-espaco"
        element={
          <ProtectedRoute>
            <MySpacePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <ProtectedRoute requireAdmin>
            <AdminPage />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );

  if (prelaunchGateActive) {
    // Leva a busca junto: um link de divulgação (UTM) ou de convite
    // (?ref= / ?fila=) para /planos ou /cenarios precisa chegar na
    // Leadpage com os parâmetros — senão a origem da pessoa se perde.
    return <Navigate to={{ pathname: '/', search: location.search }} replace />;
  }

  return (
    <div className="relative min-h-screen flex flex-col bg-slate-50 text-slate-950 dark:bg-[#08080C] dark:text-white overflow-x-clip">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 pf-ambient-bg" />
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 pf-ambient-grid" />
      <NeonBackdrop />
      <div className="relative z-10 flex flex-col min-h-screen">
        {showMaintenancePage ? (
          <>
            <Toaster />
            <main className="flex-1">
              <MaintenanceView
                maintenance={config.maintenance}
                onRefreshStatus={refreshConfig}
              />
            </main>
          </>
        ) : showWaitlistLeadPage ? (
          <>
            <Toaster />
            <Suspense fallback={<RouteLoadingFallback />}>
              <WaitlistLeadPage />
            </Suspense>
          </>
        ) : waitingHomeAuthGate || waitingPrelaunchAuthGate ? (
          <>
            <Toaster />
            <main className="flex-1 flex items-center justify-center">
              <RouteLoadingFallback />
            </main>
          </>
        ) : (
          <>
            {maintenanceActive && isAdmin && <AdminMaintenanceBanner />}
            {!isWaitlistPanelRoute && !isShortLinkRoute && !useStudioShell && <Navbar />}
            <Toaster />
            <main className="flex-1">
              <Suspense fallback={<RouteLoadingFallback />}>
                {useStudioShell ? (
                  <StudioShell>{routesElement}</StudioShell>
                ) : (
                  routesElement
                )}
              </Suspense>
            </main>
            {!isWaitlistPanelRoute && !isShortLinkRoute && !useStudioShell && <Footer />}
          </>
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <AppShell />
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
