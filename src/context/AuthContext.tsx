// ---------------------------------------------------------------------------
// AuthContext — Supabase Auth direto no navegador (sem servidor Express).
// ---------------------------------------------------------------------------
// O site em produção é só o frontend (Vercel). Login, cadastro e sessão usam
// o Supabase Auth; role/créditos/plano vêm da linha de public.users ligada
// ao usuário (auth_user_id). A confirmação de e-mail é por LINK do próprio
// Supabase Auth — não existe mais o fluxo de código de 6 dígitos (Resend).
// Login com Google continua desativado. Os 10 créditos grátis do cadastro
// vêm de trigger no banco (migração 6), nunca de valor fixado no cliente.
// ---------------------------------------------------------------------------
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { PreferredAiModelId } from '../shared/aiModels';
import {
  DEFAULT_MAINTENANCE_CONFIG,
  type MaintenanceConfig,
} from '../shared/adminStats';
import {
  DEFAULT_FAL_FREE_LIMIT,
  type FalQuotaSummary,
} from '../shared/providerQuota';
import { getSupabase, isSupabaseConfigured, SUPABASE_CONFIG_ERROR } from '../lib/supabase';
import { clearProfileCache, fetchPublicSettings, getMyInviteCode, getMyProfile } from '../lib/db';
import { CREDITS_CHANGED_EVENT } from '../shared/creditsEvents';
import {
  readPlanOverride,
  resolveEffectivePlanId,
  writePlanOverride,
} from '../shared/planOverride';

import type { BillingInterval, PlanId } from '../shared/catalog';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  emailVerified: boolean;
  credits: number;
  planId: PlanId;
  billingInterval?: BillingInterval;
  subscriptionStatus: 'inactive' | 'active' | 'canceled' | 'past_due';
  currentPeriodEnd?: string;
  /** Vencimento do plano pago (users.plan_expires_at, via webhook Cakto). */
  planExpiresAt?: string;
  nextMonthlyCreditGrantAt?: string;
  preferredModel?: PreferredAiModelId;
  /** Código de convite do usuário (users.invite_code, 8 letras) — usado
   * como ?ref= nos links de compartilhamento da biblioteca de prompts.
   * Ausente quando o perfil ainda não tem código ou a leitura falhou. */
  inviteCode?: string;
  /** Quando o e-mail de boas-vindas foi enviado (null = ainda não). */
  welcomeEmailSentAt?: string | null;
  createdAt: string;
}

export interface PublicConfig {
  /** Geração por IA: false na Fase 1 (chega via Edge Function na Fase 2). */
  geminiConfigured: boolean;
  /** Checkout Stripe: false na Fase 1 (chega via Edge Function na Fase 2). */
  stripeConfigured: boolean;
  /** Login com Google desativado. */
  googleSignInConfigured: boolean;
  /** Admin inicial é configurado pelo SQL/painel do Supabase, não pelo site. */
  needsAdminClaim: boolean;
  /** Sem fluxo de código por e-mail (Resend): a confirmação é por link. */
  resendConfigured: boolean;
  maintenance: MaintenanceConfig;
  falQuota?: FalQuotaSummary;
  /** Leadpage de pré-lançamento na raiz (/) para visitantes deslogados. */
  waitlistLeadpageEnabled: boolean;
  /** Cadastro só para convidados da fila (pré-lançamento). */
  signupWaitlistOnly: boolean;
  /** Link de convite do grupo de WhatsApp da fila; null quando não configurado. */
  whatsappGroupUrl: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  config: PublicConfig;
  /** Preenchido quando as variáveis VITE_SUPABASE_* não estão configuradas. */
  configError: string | null;
  /** Verdadeiro quando o usuário chegou pelo link de recuperação de senha. */
  recoveryMode: boolean;
  /**
   * Plano que as travas e benefícios devem usar. É o plano real do perfil,
   * exceto quando o usuário é admin e escolheu um plano para testar no
   * /admin — aí vale o override até ele limpar. Nunca muda o plan_id do
   * banco nem a assinatura.
   */
  effectivePlanId: PlanId;
  /**
   * Plano escolhido pelo admin para testar (null = usar o plano real).
   * Vive só no navegador (localStorage) e só tem efeito para admin.
   */
  planOverride: PlanId | null;
  /** Verdadeiro quando há um override ativo para o usuário logado. */
  isPlanOverrideActive: boolean;
  /** Escolhe o plano de teste do admin; null limpa e volta ao plano real. */
  setPlanOverride: (plan: PlanId | null) => void;
  signIn: (email: string, password: string, captchaToken?: string) => Promise<{ error?: string }>;
  signUp: (
    name: string,
    email: string,
    password: string,
    /** Código de convite (do link /convite/CODIGO), se a conta veio por indicação. */
    inviteCode?: string,
    captchaToken?: string
  ) => Promise<{ error?: string; confirmationSent?: boolean }>;
  resetPassword: (email: string, captchaToken?: string) => Promise<{ error?: string }>;
  updatePassword: (newPassword: string) => Promise<{ error?: string }>;
  resendConfirmation: (email: string, captchaToken?: string) => Promise<{ error?: string }>;
  updateCredits: (credits: number) => void;
  refreshUser: () => Promise<void>;
  refreshConfig: () => Promise<void>;
  logout: () => Promise<void>;
  getMediaUrl: (path: string) => string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEFAULT_CONFIG: PublicConfig = {
  geminiConfigured: false,
  stripeConfigured: false,
  googleSignInConfigured: false,
  needsAdminClaim: false,
  resendConfigured: false,
  maintenance: DEFAULT_MAINTENANCE_CONFIG,
  waitlistLeadpageEnabled: true,
  signupWaitlistOnly: false,
  whatsappGroupUrl: null,
  falQuota: {
    active: false,
    used: 0,
    limit: DEFAULT_FAL_FREE_LIMIT,
    inFlight: 0,
    remaining: DEFAULT_FAL_FREE_LIMIT,
    exhausted: false,
  },
};

function friendlyAuthError(message: string | undefined, fallback: string): string {
  const msg = (message ?? '').toLowerCase();
  if (msg.includes('invalid login credentials') || msg.includes('invalid email or password')) {
    return 'E-mail ou senha incorretos.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Confirme seu e-mail pelo link enviado antes de entrar.';
  }
  if (msg.includes('user already registered') || msg.includes('already registered')) {
    return 'Já existe uma conta com este e-mail.';
  }
  if (msg.includes('password should be at least')) {
    return 'A senha deve ter pelo menos 6 caracteres.';
  }
  if (msg.includes('too many requests') || msg.includes('rate limit')) {
    return 'Muitas tentativas. Aguarde um pouco e tente novamente.';
  }
  if (msg.includes('lista de espera') || msg.includes('convidado')) {
    return 'O cadastro está liberado só para quem foi convidado na lista de espera. Entre na fila e aguarde sua liberação.';
  }
  return fallback;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<PublicConfig>(DEFAULT_CONFIG);
  const [configError, setConfigError] = useState<string | null>(null);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const initializedRef = useRef(false);

  // Override de plano do admin ("Testar como plano" no /admin): só existe
  // no navegador e só tem efeito quando o usuário logado é admin. O plano
  // real do perfil (user.planId) nunca muda — effectivePlanId é o que as
  // travas leem.
  const [planOverride, setPlanOverrideState] = useState<PlanId | null>(() =>
    readPlanOverride()
  );
  const setPlanOverride = useCallback((plan: PlanId | null) => {
    writePlanOverride(plan);
    setPlanOverrideState(plan);
  }, []);
  const effectivePlanId = useMemo(
    () => resolveEffectivePlanId(user, planOverride),
    [user, planOverride]
  );
  const isPlanOverrideActive = user?.role === 'admin' && planOverride !== null;

  const refreshConfig = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    try {
      const settings = await fetchPublicSettings();
      setConfig((prev) => ({
        ...prev,
        maintenance: settings.maintenance,
        falQuota: settings.falQuota,
        waitlistLeadpageEnabled: settings.waitlistLeadpageEnabled,
        signupWaitlistOnly: settings.signupWaitlistOnly,
        whatsappGroupUrl: settings.whatsappGroupUrl,
      }));
    } catch {
      // Mantém os padrões: o site continua navegável sem a manutenção.
    }
  }, []);

  // Perfil + código de convite: o invite_code (users.invite_code) é criado
  // na primeira leitura (get_or_create_invite_code) e depois reutilizado.
  // A leitura do código nunca bloqueia o login — se falhar, o perfil vem
  // sem inviteCode e o compartilhamento sai sem ?ref=.
  const loadUserProfile = useCallback(async () => {
    const profile = await getMyProfile();
    if (!profile) return null;
    try {
      const inviteCode = await getMyInviteCode();
      return { ...profile, inviteCode: inviteCode || undefined };
    } catch {
      return profile;
    }
  }, []);

  const refreshUser = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const profile = await loadUserProfile();
      setUser(profile);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [loadUserProfile]);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setConfigError(SUPABASE_CONFIG_ERROR);
      setLoading(false);
      return;
    }
    const supabase = getSupabase();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        clearProfileCache();
        setUser(null);
        setRecoveryMode(false);
        setLoading(false);
        return;
      }
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryMode(true);
      }
      if (session) {
        void (async () => {
          try {
            const profile = await loadUserProfile();
            setUser(profile);
          } catch {
            setUser(null);
          } finally {
            setLoading(false);
          }
        })();
      } else if (!initializedRef.current) {
        setUser(null);
        setLoading(false);
      }
      initializedRef.current = true;
    });
    void refreshConfig();
    void refreshUser();
    return () => {
      subscription.unsubscribe();
    };
    // Só na montagem: a sessão é gerenciada pelo listener do Supabase Auth.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Saldo em tempo real: qualquer parte do app que muda os créditos
  // (resgate mensal, ajuste do admin e, na Fase 2, a dedução após gerar
  // uma foto ou editar no Studio) dispara o evento promptface:credits-changed
  // e o perfil é recarregado na hora — a Navbar atualiza sem F5.
  // Voltar para a aba também recarrega o saldo (no máximo 1 vez por minuto),
  // o que cobre mudanças feitas em outra aba ou sessão.
  useEffect(() => {
    const lastRefreshRef = { current: 0 };
    const refreshNow = () => {
      lastRefreshRef.current = Date.now();
      void refreshUser();
    };
    const onCreditsChanged = () => refreshNow();
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRefreshRef.current > 60_000) {
        refreshNow();
      }
    };
    window.addEventListener(CREDITS_CHANGED_EVENT, onCreditsChanged);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener(CREDITS_CHANGED_EVENT, onCreditsChanged);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [refreshUser]);

  // E-mail de boas-vindas: no primeiro login de uma conta nova (perfil
  // sem welcome_email_sent_at), chama a Edge Function send-welcome-email
  // uma única vez nesta sessão. A função marca o envio no banco de forma
  // atômica, então recarregar a página não manda de novo. Contas antigas
  // foram marcadas como já enviadas na migração.
  const welcomeEmailAttemptedRef = useRef(false);
  useEffect(() => {
    if (!user || user.welcomeEmailSentAt || welcomeEmailAttemptedRef.current) return;
    welcomeEmailAttemptedRef.current = true;
    void (async () => {
      try {
        const supabase = getSupabase();
        await supabase.functions.invoke('send-welcome-email', { body: {} });
      } catch {
        // Boas-vindas é cortesia: falha aqui nunca atrapalha o login.
      }
    })();
  }, [user]);

  const signIn = useCallback(
    async (email: string, password: string, captchaToken?: string) => {
      try {
        const supabase = getSupabase();
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
          options: captchaToken ? { captchaToken } : undefined,
        });
        if (error) {
          return { error: friendlyAuthError(error.message, 'Não foi possível entrar.') };
        }
        await refreshUser();
        return {};
      } catch (err) {
        return {
          error:
            err instanceof Error ? err.message : 'Não foi possível entrar.',
        };
      }
    },
    [refreshUser]
  );

  const signUp = useCallback(
    async (name: string, email: string, password: string, inviteCode?: string, captchaToken?: string) => {
      try {
        const supabase = getSupabase();
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { name, ...(inviteCode ? { invite_code: inviteCode } : {}) },
            emailRedirectTo: `${window.location.origin}/login?confirmado=1`,
            ...(captchaToken ? { captchaToken } : {}),
          },
        });
        if (error) {
          return {
            error: friendlyAuthError(error.message, 'Não foi possível criar a conta.'),
          };
        }
        // Com a confirmação por e-mail ativa, não há sessão até o usuário
        // clicar no link. Se o projeto estiver com a confirmação desligada,
        // a sessão já vem criada e o perfil é carregado na hora.
        if (data.session) {
          await refreshUser();
          return {};
        }
        return { confirmationSent: true };
      } catch (err) {
        return {
          error:
            err instanceof Error ? err.message : 'Não foi possível criar a conta.',
        };
      }
    },
    [refreshUser]
  );

  const resetPassword = useCallback(async (email: string, captchaToken?: string) => {
    try {
      const supabase = getSupabase();
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/login?recuperacao=1`,
        ...(captchaToken ? { captchaToken } : {}),
      });
      if (error) {
        return {
          error: friendlyAuthError(
            error.message,
            'Não foi possível enviar o link de recuperação.'
          ),
        };
      }
      return {};
    } catch (err) {
      return {
        error:
          err instanceof Error
            ? err.message
            : 'Não foi possível enviar o link de recuperação.',
      };
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    try {
      const supabase = getSupabase();
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return {
          error: friendlyAuthError(error.message, 'Não foi possível redefinir a senha.'),
        };
      }
      setRecoveryMode(false);
      return {};
    } catch (err) {
      return {
        error:
          err instanceof Error ? err.message : 'Não foi possível redefinir a senha.',
      };
    }
  }, []);

  const resendConfirmation = useCallback(async (email: string, captchaToken?: string) => {
    try {
      const supabase = getSupabase();
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: captchaToken ? { captchaToken } : undefined,
      });
      if (error) {
        return {
          error: friendlyAuthError(
            error.message,
            'Não foi possível reenviar o link de confirmação.'
          ),
        };
      }
      return {};
    } catch (err) {
      return {
        error:
          err instanceof Error
            ? err.message
            : 'Não foi possível reenviar o link de confirmação.',
      };
    }
  }, []);

  const updateCredits = useCallback((credits: number) => {
    setUser((prev) => (prev ? { ...prev, credits } : prev));
  }, []);

  const logout = useCallback(async () => {
    try {
      if (isSupabaseConfigured()) {
        await getSupabase().auth.signOut();
      }
    } catch {
      // Ignora erros de rede no logout.
    }
    clearProfileCache();
    setRecoveryMode(false);
    setUser(null);
  }, []);

  const getMediaUrl = useCallback((path: string) => {
    // As URLs de mídia já chegam assinadas da camada de dados (db.ts). Esta
    // função só mantém a compatibilidade com os componentes que a recebem.
    return path;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        config,
        configError,
        recoveryMode,
        effectivePlanId,
        planOverride,
        isPlanOverrideActive,
        setPlanOverride,
        signIn,
        signUp,
        resetPassword,
        updatePassword,
        resendConfirmation,
        updateCredits,
        refreshUser,
        refreshConfig,
        logout,
        getMediaUrl,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return ctx;
}
