import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { Toaster } from './components/Toaster';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AdminMaintenanceBanner, MaintenanceView } from './components/MaintenanceView';
import { NeonBackdrop } from './components/NeonBackdrop';
import { HomePage } from './pages/HomePage';
import { normalizeInviteCode } from './shared/invites';

/**
 * Pré-lançamento (beta fechado, como Superhuman/Arc/Linear): quando a
 * chave 'waitlist_leadpage' está ligada em settings
 * (useAuth().config.waitlistLeadpageEnabled), visitantes deslogados só
 * veem a Leadpage (`/`), `/lista-de-espera` e `/login` (a porta). Todas
 * as outras rotas redirecionam para `/`. Quem está logado vê o site
 * completo — e só existe conta de quem foi liberado na fila, porque o
 * cadastro é travado no banco (migração 16). Não há prévia pública:
 * nem `?preview=site` nem atalho abrem o site sem login; o admin vê o
 * site completo entrando com a própria conta. O admin liga/desliga a
 * trava na aba Lista de espera, sem mexer no código (desligar abre o
 * site para todo mundo no lançamento).
 */

const WaitlistLeadPage = lazy(() =>
  import('./pages/WaitlistLeadPage').then((m) => ({ default: m.WaitlistLeadPage }))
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

/**
 * Acesso direto do admin no pré-lançamento: visitar
 * /acesso-juniorhaddad leva ao /login. Não concede acesso por si só —
 * o login com a conta admin continua obrigatório; é só um atalho sem
 * botão público na Leadpage. (Antes ele também ligava a prévia do site
 * completo sem login; isso era um furo e foi removido — depois de
 * logar, o admin vê o site completo normalmente.)
 */
function AdminAccessRedirect() {
  return <Navigate to="/login" replace />;
}

function AppShell() {
  const { user, loading, config, refreshConfig } = useAuth();
  const location = useLocation();

  const maintenanceActive = Boolean(config.maintenance?.enabled);
  const waitlistLeadpageEnabled = config.waitlistLeadpageEnabled;
  const isAdmin = user?.role === 'admin';
  const showMaintenancePage =
    !loading && maintenanceActive && !isAdmin && location.pathname !== '/login';

  const isDedicatedWaitlistRoute = location.pathname === '/lista-de-espera';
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
  // alcança a Leadpage, a rota dedicada da fila e a porta de login
  // (/convite/:code e /acesso-juniorhaddad só redirecionam para /login).
  // Qualquer outra rota volta para `/`. Logado vê tudo normalmente.
  // Enquanto `loading`, não redireciona (ainda não se sabe se há usuário).
  const isPrelaunchPublicRoute =
    location.pathname === '/' ||
    location.pathname === '/lista-de-espera' ||
    location.pathname === '/login' ||
    location.pathname === '/acesso-juniorhaddad' ||
    location.pathname.startsWith('/convite/');
  const prelaunchGateActive =
    !showMaintenancePage &&
    waitlistLeadpageEnabled &&
    !loading &&
    !user &&
    !isPrelaunchPublicRoute;

  if (prelaunchGateActive) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="relative min-h-screen flex flex-col bg-slate-50 text-slate-950 dark:bg-[#08080C] dark:text-white overflow-x-hidden transition-colors duration-200">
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
        ) : waitingHomeAuthGate ? (
          <>
            <Toaster />
            <main className="flex-1 flex items-center justify-center">
              <RouteLoadingFallback />
            </main>
          </>
        ) : (
          <>
            {maintenanceActive && isAdmin && <AdminMaintenanceBanner />}
            <Navbar />
            <Toaster />
            <main className="flex-1">
              <Suspense fallback={<RouteLoadingFallback />}>
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/lista-de-espera" element={<WaitlistLeadPage />} />
                  <Route path="/acesso-juniorhaddad" element={<AdminAccessRedirect />} />
                  <Route path="/cenarios" element={<ScenariosPage />} />
                  <Route path="/planos" element={<PlansPage />} />
                  <Route path="/convites" element={<InvitePage />} />
                  <Route path="/galeria" element={<GalleryPage />} />
                  <Route path="/convite/:code" element={<InviteRedirect />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/termos" element={<TermsPage />} />
                  <Route path="/privacidade" element={<PrivacyPage />} />
                  <Route path="/lgpd" element={<LgpdPage />} />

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
              </Suspense>
            </main>
            <Footer />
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
