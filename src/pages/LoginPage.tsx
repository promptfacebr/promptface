import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  ArrowRight,
  Lock,
  Mail,
  ScanFace,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { FREE_PLAN_DEFINITION, HERO_SHOWCASE_POOL, INITIAL_PLANS } from '../shared/catalog';
import { normalizeInviteCode } from '../shared/invites';
import {
  clearStoredInviteCode,
  getStoredInviteCode,
  saveInviteCode,
} from '../shared/invites';
import { getPlanCyclePricing } from '../shared/plansCalculator';
import { formatPromptCounterText } from '../shared/promptCounter';
import { useCatalog } from '../shared/useCatalog';
import { ButtonSpinner } from '../components/ButtonSpinner';
import { PlanSavingsBadge } from '../components/PlanSavingsBadge';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { TurnstileWidget } from '../components/TurnstileWidget';

type AuthMode = 'login' | 'register' | 'verify' | 'forgot' | 'reset';

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const inviteCode =
    normalizeInviteCode(searchParams.get('convite')) ?? getStoredInviteCode();
  const initialMode: AuthMode =
    searchParams.get('modo') === 'cadastro' || inviteCode ? 'register' : 'login';

  const {
    user,
    signIn,
    signUp,
    resetPassword,
    updatePassword,
    resendConfirmation,
    recoveryMode,
  } = useAuth();
  const { scenarios } = useCatalog();
  const activePromptCount = scenarios.filter(
    (s) => s.active !== false && s.status !== 'rascunho'
  ).length;
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo =
    (location.state as { from?: string } | null)?.from || '/prompts';

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [showcaseIndex, setShowcaseIndex] = useState(0);
  const [captchaToken, setCaptchaToken] = useState<string | undefined>(undefined);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setShowcaseIndex((prev) => {
        if (HERO_SHOWCASE_POOL.length <= 1) return prev;
        let next = prev;
        while (next === prev) {
          next = Math.floor(Math.random() * HERO_SHOWCASE_POOL.length);
        }
        return next;
      });
    }, 4500);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (user && !recoveryMode) {
      navigate(redirectTo, { replace: true });
    }
  }, [user, recoveryMode, navigate, redirectTo]);

  useEffect(() => {
    if (recoveryMode) {
      setMode('reset');
      setInfoMsg('Defina sua nova senha abaixo.');
    }
  }, [recoveryMode]);

  useEffect(() => {
    if (searchParams.get('confirmado') === '1' && !user) {
      setInfoMsg('E-mail confirmado! Você já pode entrar com sua conta.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    saveInviteCode(searchParams.get('convite'));
    if (inviteCode && !user) {
      setInfoMsg(
        'Você chegou por um convite! Crie sua conta grátis para acessar os prompts liberados e ajudar quem te indicou.'
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const { error } = await signIn(email, password, captchaToken);
      if (error) {
        setErrorMsg(error);
        return;
      }
      navigate(redirectTo, { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const { error, confirmationSent } = await signUp(
        name,
        email,
        password,
        inviteCode ?? undefined,
        captchaToken
      );
      if (error) {
        setErrorMsg(error);
        return;
      }
      clearStoredInviteCode();
      if (confirmationSent) {
        setMode('verify');
        setInfoMsg('Cadastro realizado! Confirme seu e-mail para liberar sua biblioteca.');
        return;
      }
      navigate(redirectTo, { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendConfirmation = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const { error } = await resendConfirmation(email, captchaToken);
      if (error) {
        setErrorMsg(error);
        return;
      }
      setInfoMsg('Link de confirmação reenviado. Verifique sua caixa de entrada (e o spam).');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const { error } = await resetPassword(email, captchaToken);
      if (error) {
        setErrorMsg(error);
        return;
      }
      setInfoMsg(
        'Se o e-mail existir, enviamos um link de recuperação. Clique no link para definir uma nova senha.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const { error } = await updatePassword(password);
      if (error) {
        setErrorMsg(error);
        return;
      }
      setInfoMsg('Senha redefinida com sucesso!');
      navigate(redirectTo, { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = () => {
    setErrorMsg(null);
    setInfoMsg(
      'O login com Google não foi habilitado nesta instância. Crie sua conta ou entre normalmente usando seu e-mail e senha acima.'
    );
  };

  const activeShowcase = HERO_SHOWCASE_POOL[showcaseIndex];

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Left Auth Column */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 relative overflow-hidden rounded-2xl border border-slate-300 dark:border-white/12 pf-card-surface p-6 sm:p-9 flex flex-col justify-between space-y-6 shadow-sm dark:shadow-none"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 right-0 h-px overflow-hidden"
            >
              <div className="h-full w-1/2 bg-gradient-to-r from-transparent via-[#A855F7] to-transparent pf-card-beam" />
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 w-56 h-56 rounded-full bg-[#7C3AED]/10 dark:bg-[#7C3AED]/15 blur-3xl"
            />

            <div className="relative space-y-6">
              {/* Top row: Sliding Auth Switcher + Identity Aperture Mark */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative inline-flex p-1 rounded-xl bg-slate-200 border border-slate-300 dark:bg-[#08080C] dark:border-white/10">
                  {(['login', 'register'] as const).map((tabMode) => {
                    const isActive = mode === tabMode;
                    return (
                      <button
                        key={tabMode}
                        type="button"
                        onClick={() => {
                          setMode(tabMode);
                          setErrorMsg(null);
                          setInfoMsg(null);
                        }}
                        className={`relative z-10 px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-colors ${
                          isActive
                            ? 'text-white'
                            : 'text-slate-700 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="pf-auth-tab"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 -z-10 rounded-lg bg-gradient-to-r from-[#7C3AED] to-[#9333EA] shadow-md shadow-[#7C3AED]/30"
                          />
                        )}
                        {tabMode === 'login' ? 'Entrar' : 'Criar conta'}
                      </button>
                    );
                  })}
                </div>

                <div className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-[#A1A1AA]">
                  <motion.span
                    animate={{ opacity: [0.55, 1, 0.55] }}
                    transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                    className="inline-flex items-center justify-center w-6 h-6 rounded-lg border border-violet-600/40 bg-violet-100 text-violet-800 dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/15 dark:text-[#A855F7]"
                  >
                    <ScanFace className="w-3.5 h-3.5" aria-hidden="true" />
                  </motion.span>
                  <span>Biblioteca PromptFace</span>
                </div>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={`header-${mode}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#C4B5FD]">
                    {formatPromptCounterText(activePromptCount)}
                  </p>
                  <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                    {mode === 'login' && 'Acesse sua biblioteca de prompts'}
                    {mode === 'register' && 'Crie sua conta grátis agora'}
                    {mode === 'verify' && 'Confirme seu e-mail'}
                    {mode === 'forgot' && 'Recuperar senha'}
                    {mode === 'reset' && 'Definir nova senha'}
                  </h1>
                  <p className="mt-2 text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                    {mode === 'register'
                      ? 'Cadastro aberto: acesse 10 prompts completos toda semana + o Prompt do dia gratuitamente, sem cartão de crédito.'
                      : 'Seus prompts favoritos, pastas, versões editadas no chatbot e convites ficam salvos na sua conta.'}
                  </p>
                </motion.div>
              </AnimatePresence>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-600/45 text-red-950 dark:bg-red-950/40 dark:border-red-500/40 px-4 py-3 text-xs dark:text-red-200"
                >
                  {errorMsg}
                </div>
              )}

              {infoMsg && (
                <div className="rounded-xl bg-violet-50 border border-violet-600/45 text-violet-950 dark:bg-[#7C3AED]/15 dark:border-[#7C3AED]/40 px-4 py-3 text-xs dark:text-white">
                  {infoMsg}
                </div>
              )}

              <AnimatePresence mode="wait">
                <motion.div
                  key={`form-${mode}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                >
                  {mode === 'login' && (
                    <form onSubmit={handleLogin} className="space-y-4">
                      <div className="space-y-1.5">
                        <label htmlFor="login-email" className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
                          E-mail
                        </label>
                        <div className="relative">
                          <Mail
                            className="w-4 h-4 text-slate-500 dark:text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            id="login-email"
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="voce@exemplo.com"
                            className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 placeholder:text-slate-500 transition-colors focus:outline-none focus:border-violet-700 focus:ring-2 focus:ring-violet-600/20 dark:bg-[#08080C] dark:border-white/15 dark:text-white dark:placeholder:text-[#A1A1AA]/55 dark:focus:border-[#8B5CF6] dark:focus:ring-[#8B5CF6]/25"
                          />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label htmlFor="login-password" className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
                            Senha
                          </label>
                          <button
                            type="button"
                            onClick={() => setMode('forgot')}
                            className="text-xs font-medium text-violet-700 hover:text-slate-950 dark:text-[#A855F7] dark:hover:text-white transition-colors"
                          >
                            Esqueci minha senha
                          </button>
                        </div>
                        <div className="relative">
                          <Lock
                            className="w-4 h-4 text-slate-500 dark:text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            id="login-password"
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Sua senha"
                            className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 placeholder:text-slate-500 transition-colors focus:outline-none focus:border-violet-700 focus:ring-2 focus:ring-violet-600/20 dark:bg-[#08080C] dark:border-white/15 dark:text-white dark:placeholder:text-[#A1A1AA]/55 dark:focus:border-[#8B5CF6] dark:focus:ring-[#8B5CF6]/25"
                          />
                        </div>
                      </div>
                      <TurnstileWidget key={mode} onToken={setCaptchaToken} />
                      <motion.button
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.99 }}
                        type="submit"
                        disabled={submitting}
                        className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white shadow-lg shadow-[#7C3AED]/25 hover:brightness-110 disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-all"
                      >
                        {submitting && <ButtonSpinner size="md" />}
                        <span>{submitting ? 'Entrando...' : 'Entrar'}</span>
                        {!submitting && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
                      </motion.button>
                    </form>
                  )}

                  {mode === 'register' && (
                    <form onSubmit={handleRegister} className="space-y-4">
                      <div className="space-y-1.5">
                        <label htmlFor="reg-name" className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
                          Nome completo
                        </label>
                        <div className="relative">
                          <User
                            className="w-4 h-4 text-slate-500 dark:text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            id="reg-name"
                            type="text"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Seu nome"
                            className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 placeholder:text-slate-500 transition-colors focus:outline-none focus:border-violet-700 focus:ring-2 focus:ring-violet-600/20 dark:bg-[#08080C] dark:border-white/15 dark:text-white dark:placeholder:text-[#A1A1AA]/55 dark:focus:border-[#8B5CF6] dark:focus:ring-[#8B5CF6]/25"
                          />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="reg-email" className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
                          E-mail
                        </label>
                        <div className="relative">
                          <Mail
                            className="w-4 h-4 text-slate-500 dark:text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            id="reg-email"
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="voce@exemplo.com"
                            className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 placeholder:text-slate-500 transition-colors focus:outline-none focus:border-violet-700 focus:ring-2 focus:ring-violet-600/20 dark:bg-[#08080C] dark:border-white/15 dark:text-white dark:placeholder:text-[#A1A1AA]/55 dark:focus:border-[#8B5CF6] dark:focus:ring-[#8B5CF6]/25"
                          />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="reg-password" className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
                          Senha (mínimo 6 caracteres)
                        </label>
                        <div className="relative">
                          <Lock
                            className="w-4 h-4 text-slate-500 dark:text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            id="reg-password"
                            type="password"
                            required
                            minLength={8}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Crie uma senha segura"
                            className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 placeholder:text-slate-500 transition-colors focus:outline-none focus:border-violet-700 focus:ring-2 focus:ring-violet-600/20 dark:bg-[#08080C] dark:border-white/15 dark:text-white dark:placeholder:text-[#A1A1AA]/55 dark:focus:border-[#8B5CF6] dark:focus:ring-[#8B5CF6]/25"
                          />
                        </div>
                      </div>
                      <TurnstileWidget key={mode} onToken={setCaptchaToken} />
                      <motion.button
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.99 }}
                        type="submit"
                        disabled={submitting}
                        className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white shadow-lg shadow-[#7C3AED]/25 hover:brightness-110 disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-all"
                      >
                        {submitting && <ButtonSpinner size="md" />}
                        <span>{submitting ? 'Criando conta...' : 'Criar conta grátis'}</span>
                        {!submitting && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
                      </motion.button>
                    </form>
                  )}

                  {mode === 'verify' && (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-violet-600/45 bg-violet-50 text-violet-950 dark:bg-[#7C3AED]/15 dark:border-[#7C3AED]/40 px-4 py-3 text-sm dark:text-white leading-relaxed">
                        Enviamos um link de confirmação para <strong>{email}</strong>. Clique
                        no link para ativar sua conta e acessar sua biblioteca de prompts. Não
                        esqueça de verificar a caixa de spam.
                      </div>
                      <TurnstileWidget key={mode} onToken={setCaptchaToken} />
                      <button
                        type="button"
                        onClick={handleResendConfirmation}
                        disabled={submitting}
                        className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white hover:brightness-110 disabled:opacity-50 transition-all"
                      >
                        {submitting && <ButtonSpinner size="md" />}
                        <span>{submitting ? 'Enviando...' : 'Reenviar link de confirmação'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('login');
                          setErrorMsg(null);
                          setInfoMsg(null);
                        }}
                        className="w-full text-center text-xs font-medium text-violet-700 hover:text-slate-950 dark:text-[#A855F7] dark:hover:text-white transition-colors"
                      >
                        Voltar para o login
                      </button>
                    </div>
                  )}

                  {mode === 'forgot' && (
                    <form onSubmit={handleForgot} className="space-y-4">
                      <div className="space-y-1.5">
                        <label htmlFor="forgot-email" className="block text-xs text-slate-700 dark:text-[#A1A1AA]">
                          E-mail cadastrado
                        </label>
                        <input
                          id="forgot-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 focus:outline-none focus:border-violet-700 dark:bg-[#08080C] dark:border-white/15 dark:text-white dark:focus:border-[#8B5CF6]"
                        />
                      </div>
                      <TurnstileWidget key={mode} onToken={setCaptchaToken} />
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white hover:brightness-110 disabled:opacity-50 transition-all"
                      >
                        {submitting && <ButtonSpinner size="md" />}
                        <span>{submitting ? 'Enviando...' : 'Enviar link de recuperação'}</span>
                      </button>
                    </form>
                  )}

                  {mode === 'reset' && (
                    <form onSubmit={handleNewPassword} className="space-y-4">
                      <div className="space-y-1.5">
                        <label htmlFor="reset-pass" className="block text-xs text-slate-700 dark:text-[#A1A1AA]">
                          Nova senha
                        </label>
                        <input
                          id="reset-pass"
                          type="password"
                          required
                          minLength={8}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white hover:brightness-110 disabled:opacity-50 transition-all"
                      >
                        {submitting && <ButtonSpinner size="md" />}
                        <span>{submitting ? 'Redefinindo...' : 'Redefinir senha'}</span>
                      </button>
                    </form>
                  )}
                </motion.div>
              </AnimatePresence>

              {(mode === 'login' || mode === 'register') && (
                <div className="pt-1 space-y-3">
                  <div className="relative flex items-center justify-center text-xs text-slate-600 dark:text-[#A1A1AA]">
                    <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
                    <span className="px-3">ou</span>
                    <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
                  </div>

                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.99 }}
                    type="button"
                    onClick={handleGoogleClick}
                    className="w-full inline-flex items-center justify-center gap-3 px-4 py-3 rounded-xl border border-slate-300 bg-white text-slate-950 text-sm font-medium hover:bg-slate-50 dark:border-white/15 dark:bg-white dark:text-[#08080C] dark:hover:bg-white/95 transition-all shadow-sm"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 48 48" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                    Continuar com Google
                  </motion.button>

                  <div className="pt-2 flex items-center gap-2 text-xs text-slate-700 dark:text-[#A1A1AA]">
                    <ShieldCheck className="w-4 h-4 text-violet-700 dark:text-[#8B5CF6] shrink-0" aria-hidden="true" />
                    <span>Conta gratuita · Protegido por LGPD</span>
                  </div>
                </div>
              )}
            </div>
          </motion.div>

          {/* Right Showcase + Plans Summary */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 relative overflow-hidden rounded-2xl border border-slate-300 dark:border-white/12 pf-card-surface p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-sm dark:shadow-none"
          >
            <div className="mx-auto w-full max-w-[420px] rounded-xl overflow-hidden border border-slate-300 dark:border-white/12 bg-[#08080C]">
              <div className="relative aspect-[4/5] overflow-hidden">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeShowcase.image}
                    initial={{ opacity: 0.35, scale: 1.03 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0.35 }}
                    transition={{ duration: 0.5, ease: 'easeOut' }}
                    className="w-full h-full"
                  >
                    <ImageWithFallback
                      src={activeShowcase.image}
                      alt={activeShowcase.caption}
                      className="w-full h-full object-cover object-center"
                    />
                  </motion.div>
                </AnimatePresence>

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-[#A855F7]/75 to-transparent pf-aperture-line"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#08080C] to-transparent"
                />
              </div>

              <div className="px-4 py-3 bg-[#08080C] border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-wider text-[#A855F7] font-medium">
                    Cenário da biblioteca
                  </p>
                  <p className="font-display text-sm sm:text-base font-semibold text-white truncate">
                    {activeShowcase.caption}
                  </p>
                </div>

                <div className="flex items-center gap-1.5" role="tablist" aria-label="Exemplos de cenários">
                  {HERO_SHOWCASE_POOL.map((item, idx) => {
                    const isCurrent = idx === showcaseIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={isCurrent}
                        aria-label={`Ver exemplo ${item.label}`}
                        onClick={() => setShowcaseIndex(idx)}
                        className={`h-2 rounded-full transition-all ${
                          isCurrent
                            ? 'w-6 bg-gradient-to-r from-[#A855F7] to-[#EC4899]'
                            : 'w-2 bg-white/25 hover:bg-white/50'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Refined Plans Summary */}
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="space-y-1">
                  <h2 className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white">
                    Planos da biblioteca de prompts
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-[#A1A1AA]">
                    Comece no <strong className="text-slate-950 dark:text-white">{FREE_PLAN_DEFINITION.name} (R$ 0)</strong> com 10 prompts por semana + Prompt do dia:
                  </p>
                </div>
                <Link
                  to="/planos"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-900 dark:text-[#C4B5FD] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Ver detalhes</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="space-y-2.5">
                {INITIAL_PLANS.map((plan) => {
                  const isHighlighted = Boolean(plan.highlighted);
                  const yearly = getPlanCyclePricing(plan, 'yearly');
                  const shortHighlight =
                    plan.id === 'essencial'
                      ? 'Todos os prompts · 5 edições chatbot/mês'
                      : plan.id === 'pro'
                        ? 'Chatbot ilimitado + 10 fotos/mês + PDF'
                        : 'Foto p/ prompt ilimitado + sob medida';
                  return (
                    <div
                      key={plan.id}
                      className={`rounded-xl border px-3.5 sm:px-4 py-3 space-y-2 transition-colors ${
                        isHighlighted
                          ? 'border-violet-600 bg-violet-50/75 dark:border-[#8B5CF6]/55 dark:bg-[#0B0B11] dark:bg-gradient-to-r dark:from-[#21153A] dark:via-[#141022] dark:to-[#0B0B11]'
                          : 'border-slate-300 bg-slate-50 dark:border-white/10 dark:bg-[#0B0B11]'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-display text-sm font-bold tracking-wide text-slate-950 dark:text-white uppercase whitespace-nowrap">
                            {plan.name}
                          </span>
                          {plan.badge && (
                            <span className="text-[11px] font-semibold text-violet-700 dark:text-[#C4B5FD] whitespace-nowrap">
                              · {plan.badge}
                            </span>
                          )}
                        </div>

                        <div className="flex items-baseline gap-1 shrink-0 whitespace-nowrap">
                          <span className="font-display text-base sm:text-lg font-bold text-slate-950 dark:text-white font-mono-num">
                            {yearly.monthlyEquivalentFormatted}
                          </span>
                          <span className="text-[11px] text-slate-700 dark:text-[#A1A1AA]">/mês</span>
                          <span className="text-[10px] text-slate-600 dark:text-[#A1A1AA] hidden sm:inline">
                            no anual
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-slate-700 dark:text-[#A1A1AA] truncate">
                          {shortHighlight}
                        </p>

                        <PlanSavingsBadge
                          cyclePricing={yearly}
                          variant="compact"
                          testId={`login-plan-savings-badge-${plan.id}`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </MotionConfig>
  );
}
