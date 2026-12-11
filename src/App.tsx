import { Suspense, lazy, useMemo } from 'react';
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
import { setActivePromptLibraryUser } from './shared/promptLibrary';
import {
  hasStoredAuthSessionHint,
  shouldHoldStudioShellChrome,
  shouldUseStudioShell,
} from './shared/studioShell';

const ADMIN_ACCESS_PATH = '/256987456';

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

function CreateRouteGate() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  const modo = params.get('modo');
  if (modo === 'copiar' || modo === 'copy') {
    return (
      <ProtectedRoute>
        <CreatePage />
      </ProtectedRoute>
    );
  }
  return <CreatePage />;
}

function AppShell() {
  const { user, loading, config, refreshConfig } = useAuth();
  const location = useLocation();

  const maintenanceActive = Boolean(config.maintenance?.enabled);
  const isAdmin = user?.role === 'admin';
  const showMaintenancePage =
    !loading &&
    maintenanceActive &&
    !isAdmin &&
    location.pathname !== ADMIN_ACCESS_PATH;

  const isShortLinkRoute = location.pathname.startsWith('/r/');
  useMemo(() => {
    setActivePromptLibraryUser(user?.id ?? null);
  }, [user?.id]);

  const useStudioShell = shouldUseStudioShell(location.pathname, Boolean(user));
  const holdShellChrome = shouldHoldStudioShellChrome({
    pathname: location.pathname,
    search: location.search,
    authLoading: loading,
    isAuthenticated: Boolean(user),
    hasSessionHint: hasStoredAuthSessionHint(),
  });

  const routesElement = (
    <Routes>
      <Route
        path="/"
        element={
          user ? (
            <Navigate to={`/prompts${location.search}`} replace />
          ) : loading && hasStoredAuthSessionHint() ? null : (
            <HomePage />
          )
        }
      />
      <Route path="/lista-de-espera" element={<Navigate to="/" replace />} />
      <Route path="/minha-fila/:token" element={<Navigate to="/" replace />} />
      <Route path="/minha-fila" element={<Navigate to="/" replace />} />
      <Route path={ADMIN_ACCESS_PATH} element={<LoginPage />} />
      <Route path="/prompts" element={<ScenariosPage />} />
      <Route path="/cenarios" element={<Navigate to="/prompts" replace />} />
      <Route path="/planos" element={<PlansPage />} />
      <Route path="/convites" element={<InvitePage />} />
      <Route path="/galeria" element={<GalleryPage />} />
      <Route path="/convite/:code" element={<InviteRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/termos" element={<TermsPage />} />
      <Route path="/privacidade" element={<PrivacyPage />} />
      <Route path="/lgpd" element={<LgpdPage />} />
      <Route path="/r/:code" element={<ShortLinkRedirectPage />} />
      <Route path="/teste-reflexo" element={<TesteReflexoPage />} />

      <Route path="/criar" element={<CreateRouteGate />} />
      <Route path="/studio" element={<StudioPage />} />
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
        ) : holdShellChrome ? (
          <>
            <Toaster />
            <main className="flex-1 flex items-center justify-center">
              <RouteLoadingFallback />
            </main>
          </>
        ) : (
          <>
            {maintenanceActive && isAdmin && <AdminMaintenanceBanner />}
            {!isShortLinkRoute && !useStudioShell && <Navbar />}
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
            {!isShortLinkRoute && !useStudioShell && <Footer />}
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
