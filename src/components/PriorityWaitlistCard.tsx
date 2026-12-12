import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Gift,
  MessageCircle,
  SlidersHorizontal,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  joinPriorityWaitlist,
  sendWaitlistEmail,
  updateWaitlistPreferences,
} from '../lib/db';
import { ButtonSpinner } from './ButtonSpinner';
import { WaitlistGroupSection } from './WaitlistGroupSection';
import { buildWaitlistPanelLink, maskPanelLink } from '../shared/waitlistPanel';
import {
  WAITLIST_ATTRIBUTION_KEY,
  WAITLIST_GOAL_OPTIONS,
  WAITLIST_STORAGE_KEY,
  buildWaitlistReferralLink,
  buildWaitlistWhatsAppUrl,
  formatBrazilPhoneInput,
  getWaitlistRewardTiers,
  isValidBrazilPhoneOptional,
  isValidWaitlistEmail,
  normalizeWaitlistEmail,
  parseWaitlistAttribution,
  type WaitlistAttribution,
  type WaitlistGoalId,
} from './waitlistUtils';

interface StoredWaitlistState {
  email: string;
  source: 'payments' | 'generation';
  referralCode: string;
  /** Token do painel pessoal (só vem na criação; sem ele, não há link). */
  panelToken?: string;
  status?: string;
  goal?: WaitlistGoalId;
  whatsapp?: string;
  /** Opt-in de aviso por WhatsApp (migração 19, default false). */
  notifyWhatsapp?: boolean;
  referralsCount: number;
  queuePosition?: number;
  preferencesSaved?: boolean;
  joinedAt: string;
}

interface PriorityWaitlistCardProps {
  idPrefix: string;
  source: 'payments' | 'generation';
  variant?: 'default' | 'hero';
  headingId?: string;
  title?: string;
  description?: string;
  badgeText?: string;
  ctaLabel?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  className?: string;
  footerSlot?: React.ReactNode;
}

function readStoredWaitlist(): StoredWaitlistState | null {
  try {
    const raw = window.localStorage.getItem(WAITLIST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredWaitlistState>;
    if (!parsed || typeof parsed.email !== 'string' || !parsed.referralCode) return null;
    return {
      email: parsed.email,
      source: parsed.source === 'generation' ? 'generation' : 'payments',
      referralCode: parsed.referralCode,
      panelToken: typeof parsed.panelToken === 'string' ? parsed.panelToken : undefined,
      goal: parsed.goal,
      whatsapp: parsed.whatsapp,
      referralsCount: typeof parsed.referralsCount === 'number' ? parsed.referralsCount : 0,
      status: typeof parsed.status === 'string' ? parsed.status : undefined,
      queuePosition: typeof parsed.queuePosition === 'number' ? parsed.queuePosition : undefined,
      preferencesSaved: Boolean(parsed.preferencesSaved),
      joinedAt: parsed.joinedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function saveStoredWaitlist(state: StoredWaitlistState | null): void {
  try {
    if (!state) {
      window.localStorage.removeItem(WAITLIST_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(WAITLIST_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignora bloqueio de storage no navegador.
  }
}

function captureAttributionFromLocation(): WaitlistAttribution {
  try {
    const incoming = parseWaitlistAttribution(window.location.search);
    const existingRaw = window.localStorage.getItem(WAITLIST_ATTRIBUTION_KEY);
    const existing = existingRaw ? (JSON.parse(existingRaw) as WaitlistAttribution) : {};
    const merged: WaitlistAttribution = {
      utmSource: incoming.utmSource || existing.utmSource,
      utmMedium: incoming.utmMedium || existing.utmMedium,
      utmCampaign: incoming.utmCampaign || existing.utmCampaign,
      referredByCode: incoming.referredByCode || existing.referredByCode,
    };
    if (
      merged.utmSource ||
      merged.utmMedium ||
      merged.utmCampaign ||
      merged.referredByCode
    ) {
      window.localStorage.setItem(WAITLIST_ATTRIBUTION_KEY, JSON.stringify(merged));
    }
    return merged;
  } catch {
    return {};
  }
}

export function PriorityWaitlistCard({
  idPrefix,
  source,
  variant = 'default',
  headingId,
  title,
  description,
  badgeText,
  ctaLabel,
  inputRef,
  className = '',
  footerSlot,
}: PriorityWaitlistCardProps) {
  const isHero = variant === 'hero';
  const { user, config } = useAuth();
  const [storedState, setStoredState] = useState<StoredWaitlistState | null>(() =>
    readStoredWaitlist()
  );
  const [email, setEmail] = useState(() => storedState?.email || user?.email || '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedGoal, setSelectedGoal] = useState<WaitlistGoalId | undefined>(
    storedState?.goal
  );
  const [whatsapp, setWhatsapp] = useState(storedState?.whatsapp || '');
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [preferencesFeedback, setPreferencesFeedback] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPanelLink, setCopiedPanelLink] = useState(false);
  const [panelLinkRevealed, setPanelLinkRevealed] = useState(false);
  const [attribution, setAttribution] = useState<WaitlistAttribution>({});
  /** Popup "link enviado no e-mail" (pedido da JR): 'sent' | 'failed' | null. */
  const [emailPopup, setEmailPopup] = useState<'sent' | 'failed' | null>(null);
  /** Opt-in de aviso por WhatsApp — desmarcado por padrão (LGPD). */
  const [notifyOptIn, setNotifyOptIn] = useState(
    () => storedState?.notifyWhatsapp ?? false
  );
  const [togglingNotify, setTogglingNotify] = useState(false);

  useEffect(() => {
    setAttribution(captureAttributionFromLocation());
  }, []);

  // Quem já entrou na fila vê os dados reais do banco (código, posição e
  // indicações atualizados). A RPC é idempotente: reentrar com o mesmo
  // e-mail não cria outra linha nem credita a indicação de novo.
  useEffect(() => {
    if (!storedState) return;
    let cancelled = false;
    void (async () => {
      try {
        const attr = captureAttributionFromLocation();
        const result = await joinPriorityWaitlist(storedState.email, storedState.source, attr.referredByCode, {
          source: attr.utmSource,
          medium: attr.utmMedium,
          campaign: attr.utmCampaign,
        });
        if (cancelled) return;
        const refreshed: StoredWaitlistState = {
          ...storedState,
          referralCode: result.referralCode,
          panelToken: result.accessToken ?? storedState.panelToken,
          referralsCount: result.referralsCount,
          queuePosition: result.queuePosition ?? storedState.queuePosition,
          status: result.status,
          goal: (result.goal as WaitlistGoalId | null) ?? storedState.goal,
          whatsapp: result.whatsapp ?? storedState.whatsapp,
          // O join não devolve o opt-in: preserva o valor guardado no navegador.
          notifyWhatsapp: storedState.notifyWhatsapp ?? result.notifyWhatsapp,
          preferencesSaved: Boolean(result.goal || result.whatsapp),
        };
        saveStoredWaitlist(refreshed);
        setStoredState(refreshed);
      } catch {
        // Sem o banco, o card segue com o estado local.
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (user?.email && !email && !storedState) {
      setEmail(user.email);
    }
  }, [user?.email, email, storedState]);

  const resolvedBadge =
    badgeText ||
    (source === 'generation'
      ? 'Acesso antecipado por ondas'
      : 'Lista de espera prioritária');

  const resolvedTitle =
    title ||
    (source === 'generation'
      ? 'Geração em breve — garanta sua vaga na 1ª onda'
      : 'Assinaturas em breve · Lista de espera prioritária');

  const resolvedDescription =
    description ||
    (source === 'generation'
      ? 'Nenhum crédito foi descontado. Entre na fila prioritária para receber acesso assim que sua onda abrir e desbloquear créditos extras convidando amigos. Você será avisado por e-mail quando sua vaga abrir.'
      : 'Entre na fila para ser avisado por e-mail assim que cartão e Pix Automático estiverem liberados — e suba posições convidando amigos para ganhar créditos bônus.');

  const resolvedCta = ctaLabel || 'Entrar na lista prioritária';

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const normalized = normalizeWaitlistEmail(email);
    if (!isValidWaitlistEmail(normalized)) {
      setErrorMsg('Informe um e-mail válido para garantir seu lugar na fila.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await joinPriorityWaitlist(normalized, source, attribution.referredByCode, {
        source: attribution.utmSource,
        medium: attribution.utmMedium,
        campaign: attribution.utmCampaign,
      });
      const nextState: StoredWaitlistState = {
        email: result.email,
        source,
        referralCode: result.referralCode,
        panelToken: result.accessToken ?? undefined,
        goal: (result.goal as WaitlistGoalId | null) ?? undefined,
        whatsapp: result.whatsapp ?? undefined,
        notifyWhatsapp: false,
        referralsCount: result.referralsCount,
        queuePosition: result.queuePosition ?? undefined,
        status: result.status,
        preferencesSaved: Boolean(result.goal || result.whatsapp),
        joinedAt: new Date().toISOString(),
      };
      saveStoredWaitlist(nextState);
      setStoredState(nextState);
      setPreferencesFeedback(null);
      // E-mail 1 (link do painel): só quando o token veio na criação.
      // Em segundo plano, sem segurar o botão: a fila já está garantida.
      // Se falhar, o popup diz que o link está na tela — nunca mente
      // que o e-mail foi enviado.
      if (result.accessToken) {
        void sendWaitlistEmail({
          kind: 'joined',
          email: result.email,
          feature: source,
          token: result.accessToken,
          queuePosition: result.queuePosition ?? null,
          referralCode: result.referralCode,
          referralsCount: result.referralsCount,
        }).then((emailResult) =>
          setEmailPopup(emailResult.sent || emailResult.alreadySent ? 'sent' : 'failed')
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível registrar este e-mail agora.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storedState) return;
    setPreferencesFeedback(null);
    if (!isValidBrazilPhoneOptional(whatsapp)) {
      setPreferencesFeedback('Informe um WhatsApp válido com DDD ou deixe em branco.');
      return;
    }
    setSavingPreferences(true);
    try {
      // +5 de prioridade só na 1ª vez (objetivo e WhatsApp estavam vazios
      // antes): é o comportamento real da migração 14. Se já tinha salvo
      // antes, não há bônus novo — o texto abaixo não promete o +5.
      const firstTime = !storedState.preferencesSaved;
      const positionBefore = storedState.queuePosition;
      const result = await updateWaitlistPreferences(storedState.email, storedState.referralCode, {
        goal: selectedGoal ?? null,
        whatsapp: whatsapp.trim() || null,
        // Opt-in só muda quando há WhatsApp; sem número, não mexe.
        notifyWhatsapp: whatsapp.trim() ? notifyOptIn : null,
      });
      const updated: StoredWaitlistState = {
        ...storedState,
        goal: (result.goal as WaitlistGoalId | null) ?? undefined,
        whatsapp: result.whatsapp ?? undefined,
        notifyWhatsapp: result.notifyWhatsapp,
        referralsCount: result.referralsCount,
        queuePosition: result.queuePosition ?? storedState.queuePosition,
        preferencesSaved: true,
      };
      saveStoredWaitlist(updated);
      setStoredState(updated);
      // O +5 só existe se preencheu algo (objetivo ou WhatsApp) — salvar
      // o formulário vazio não dá bônus (regra da migração 14).
      const filledSomething = Boolean(selectedGoal || whatsapp.trim());
      const gained =
        firstTime &&
        filledSomething &&
        typeof positionBefore === 'number' &&
        typeof result.queuePosition === 'number'
          ? positionBefore - result.queuePosition
          : 0;
      setPreferencesFeedback(
        firstTime && filledSomething
          ? gained > 0
            ? `Preferências salvas! Você ganhou +5 de prioridade e subiu ${gained} ${gained === 1 ? 'posição' : 'posições'} na fila — agora você está na posição #${result.queuePosition}.`
            : `Preferências salvas! Você ganhou +5 de prioridade por completar suas preferências${typeof result.queuePosition === 'number' ? ` — agora você está na posição #${result.queuePosition}` : ''}.`
          : 'Preferências atualizadas! Assim que sua onda abrir, priorizaremos os cenários do seu perfil.'
      );
    } catch (err) {
      setPreferencesFeedback(
        err instanceof Error ? err.message : 'Não foi possível salvar suas preferências.'
      );
    } finally {
      setSavingPreferences(false);
    }
  };

  /** Liga/desliga só o opt-in de WhatsApp, sem reabrir o formulário. */
  const handleToggleNotify = async (next: boolean) => {
    if (!storedState || togglingNotify) return;
    setTogglingNotify(true);
    try {
      const result = await updateWaitlistPreferences(storedState.email, storedState.referralCode, {
        goal: null,
        whatsapp: null,
        notifyWhatsapp: next,
      });
      const updated: StoredWaitlistState = {
        ...storedState,
        notifyWhatsapp: result.notifyWhatsapp,
      };
      saveStoredWaitlist(updated);
      setStoredState(updated);
      setNotifyOptIn(result.notifyWhatsapp);
    } catch {
      // Mantém o estado anterior; o usuário pode tentar de novo.
    } finally {
      setTogglingNotify(false);
    }
  };

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://www.promptface.com.br';
  const referralLink = storedState
    ? buildWaitlistReferralLink(origin, storedState.referralCode)
    : '';
  const panelLink = storedState?.panelToken
    ? buildWaitlistPanelLink(origin, storedState.panelToken)
    : '';
  const rewardTiers = getWaitlistRewardTiers(storedState?.referralsCount ?? 0);

  const handleCopyReferralLink = async () => {
    if (!referralLink) return;
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Ignora caso clipboard não esteja disponível.
    }
  };

  const handleCopyPanelLink = async () => {
    if (!panelLink) return;
    try {
      await navigator.clipboard.writeText(panelLink);
      setCopiedPanelLink(true);
      window.setTimeout(() => setCopiedPanelLink(false), 2500);
    } catch {
      // Ignora caso clipboard não esteja disponível.
    }
  };

  if (storedState) {
    return (
      <div
        data-testid={`${idPrefix}-confirmed`}
        className={`rounded-2xl border border-violet-600/45 bg-white dark:border-[#7C3AED]/45 dark:bg-[#17171F] ${
          isHero ? 'p-5 sm:p-6 space-y-5' : 'p-6 sm:p-8 space-y-6'
        } shadow-sm dark:shadow-none ${className}`}
      >
        {emailPopup && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={emailPopup === 'sent' ? 'Link enviado no seu e-mail' : 'Seu link está aqui na tela'}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
            onClick={() => setEmailPopup(null)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#17171F] border border-violet-600/45 dark:border-[#7C3AED]/45 p-6 space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0"
                  aria-hidden="true"
                />
                <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                  {emailPopup === 'sent'
                    ? 'Link enviado no seu e-mail!'
                    : 'Seu link está aqui na tela'}
                </h3>
              </div>
              <p className="text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                {emailPopup === 'sent'
                  ? 'Confira sua caixa de entrada — e o spam — para abrir seu painel pessoal.'
                  : 'Não conseguimos enviar o e-mail agora, mas seu lugar na fila está garantido — copie o link do seu painel aqui embaixo e guarde.'}
              </p>
              <button
                type="button"
                autoFocus
                onClick={() => setEmailPopup(null)}
                className="w-full inline-flex items-center justify-center px-4 py-3 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-sm font-semibold text-white hover:brightness-110"
              >
                Entendi
              </button>
            </div>
          </div>
        )}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 dark:border-white/10 pb-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-300 text-xs font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Na fila prioritária</span>
              </span>
              {storedState.queuePosition && (
                <span className="px-2.5 py-1 rounded-md bg-violet-100 text-violet-900 dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD] text-xs font-mono-num font-bold">
                  Posição #{storedState.queuePosition}
                </span>
              )}
              {/*
                * Código do PRÓPRIO convite (storedState), não o código de quem
                * indicou (attribution): o badge do formulário de entrada já
                * mostra o código do indicador ("Convite X aplicado"); aqui,
                * depois de entrar na fila, o que importa é o código da pessoa.
                * Antes mostrava attribution.referredByCode e o cabeçalho
                * exibia o código de outra pessoa.
                */}
              <span className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                Convite: <strong className="font-mono-num">{storedState.referralCode}</strong>
              </span>
            </div>

            <h3
              id={headingId}
              className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white"
            >
              Vaga reservada para {storedState.email}
            </h3>
            <p className="text-sm text-slate-700 dark:text-[#A1A1AA]">
              Convide amigos pelo seu link exclusivo para subir na fila e liberar créditos bônus quando a sua onda for ativada. Quando sua vaga abrir, você recebe o aviso por e-mail — ou entra no grupo VIP do WhatsApp, logo abaixo.
            </p>
          </div>

        </div>

        {panelLink && (
          <div className="rounded-xl border border-violet-600/45 bg-violet-50/70 dark:border-[#7C3AED]/45 dark:bg-[#7C3AED]/10 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-violet-950 dark:text-white">
                Seu painel pessoal
              </span>
              <Link
                to={`/minha-fila/${storedState.panelToken}`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 dark:text-[#A855F7] hover:underline"
              >
                <span>Abrir meu painel</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
            <p className="text-xs text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
              Guarde este link: é a sua entrada. Quando sua vaga abrir, é por ele que
              você cria a conta. Não compartilhe este endereço — o de convite é o de baixo.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                readOnly
                value={panelLinkRevealed ? panelLink : maskPanelLink(panelLink)}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Link do seu painel pessoal"
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-800 dark:bg-[#08080C] dark:border-white/15 dark:text-[#E4E4E7]"
              />
              <button
                type="button"
                onClick={() => setPanelLinkRevealed((v) => !v)}
                aria-label={panelLinkRevealed ? 'Esconder link do painel' : 'Mostrar link do painel'}
                aria-pressed={panelLinkRevealed}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-[#D4D4D8] dark:hover:bg-white/5 whitespace-nowrap transition-colors"
              >
                {panelLinkRevealed ? (
                  <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{panelLinkRevealed ? 'Esconder' : 'Mostrar'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyPanelLink()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-violet-700 text-xs font-semibold text-violet-950 hover:bg-violet-100 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 whitespace-nowrap transition-colors"
              >
                {copiedPanelLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copiar meu link</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Grupo de WhatsApp da fila — aviso por lá em vez de só por e-mail */}
        <WaitlistGroupSection groupUrl={config.whatsappGroupUrl} />

        <div className={`grid grid-cols-1 ${isHero ? 'gap-4' : 'lg:grid-cols-12 gap-6'}`}>
          {/* Viral Referral + Reward Ladder */}
          <div
            className={`${
              isHero ? '' : 'lg:col-span-7'
            } rounded-xl border border-slate-200 bg-slate-50/80 dark:border-white/10 dark:bg-[#101018] p-4 sm:p-5 space-y-4`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gift className="w-4 h-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                <h4 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                  Fura-fila e recompensas
                </h4>
              </div>
              <span className="text-xs font-mono-num text-slate-600 dark:text-[#A1A1AA]">
                {storedState.referralsCount} {storedState.referralsCount === 1 ? 'indicação' : 'indicações'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {rewardTiers.map((tier) => (
                <div
                  key={tier.friendsRequired}
                  className={`rounded-lg border p-3 space-y-1 transition-colors ${
                    tier.unlocked
                      ? 'border-emerald-500/50 bg-emerald-50 dark:border-emerald-500/40 dark:bg-emerald-500/10'
                      : 'border-slate-200 bg-white dark:border-white/10 dark:bg-[#17171F]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold font-mono-num text-slate-950 dark:text-white">
                      {tier.title}
                    </span>
                    {tier.unlocked && (
                      <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-xs text-slate-700 dark:text-[#A1A1AA] leading-snug">
                    {tier.reward}
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <label
                htmlFor={`${idPrefix}-referral-link`}
                className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]"
              >
                Seu link de convite — compartilhe com amigos
              </label>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA] leading-relaxed">
                Este é o link para convidar: cada amigo que entrar na fila por ele conta
                como sua indicação e te joga para frente. Não é o link do seu painel.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id={`${idPrefix}-referral-link`}
                  type="text"
                  readOnly
                  value={referralLink}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-white border border-slate-300 text-xs font-mono-num text-slate-800 dark:bg-[#08080C] dark:border-white/15 dark:text-[#E4E4E7]"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyReferralLink()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-violet-700 text-xs font-semibold text-violet-950 hover:bg-violet-100 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 whitespace-nowrap transition-colors"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copiar link</span>
                    </>
                  )}
                </button>
                <a
                  href={buildWaitlistWhatsAppUrl(referralLink)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>
          </div>

          {/* Step 2 Progressive Profiling + Pre-activation */}
          <form
            onSubmit={handleSavePreferences}
            className={`${
              isHero ? '' : 'lg:col-span-5'
            } rounded-xl border border-slate-200 bg-slate-50/80 dark:border-white/10 dark:bg-[#101018] p-4 sm:p-5 space-y-4 flex flex-col justify-between`}
          >
            {storedState.preferencesSaved ? (
              <div className="space-y-3">
                <p
                  role="status"
                  className="text-xs font-medium text-violet-800 dark:text-[#C4B5FD]"
                >
                  Preferências salvas! Assim que sua onda abrir, priorizaremos os cenários do seu perfil.
                </p>
                <p className="text-xs text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                  Completar objetivo ou WhatsApp vale +5 pontos de prioridade na 1ª vez
                  e te faz subir na fila
                  {typeof storedState.queuePosition === 'number'
                    ? ` — sua posição atual é #${storedState.queuePosition}.`
                    : '.'}
                </p>
                {storedState.whatsapp && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-[#17171F]">
                    <span className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                      Aviso no WhatsApp:{' '}
                      <strong className="text-slate-950 dark:text-white">
                        {storedState.notifyWhatsapp ? 'ativado' : 'desativado'}
                      </strong>
                    </span>
                    <button
                      type="button"
                      disabled={togglingNotify}
                      onClick={() => void handleToggleNotify(!storedState.notifyWhatsapp)}
                      className="text-xs font-semibold text-violet-700 hover:underline disabled:opacity-60 dark:text-[#A855F7]"
                    >
                      {storedState.notifyWhatsapp ? 'Desativar' : 'Ativar aviso no WhatsApp'}
                    </button>
                  </div>
                )}
              </div>
            ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                <h4 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                  Personalize seu convite (opcional)
                </h4>
              </div>
              <p className="flex items-start gap-2 rounded-xl border border-violet-300/70 bg-violet-50 px-3 py-2.5 text-sm font-semibold leading-relaxed text-violet-950 dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/15 dark:text-white">
                <Gift className="mt-0.5 h-4 w-4 shrink-0 text-violet-700 dark:text-[#C4B5FD]" aria-hidden="true" />
                <span>
                  Completar seu objetivo ou WhatsApp dá{' '}
                  <strong className="font-bold text-violet-700 dark:text-[#C4B5FD]">
                    +5 pontos de prioridade
                  </strong>{' '}
                  na 1ª vez e te faz subir na fila.
                </span>
              </p>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
                  Qual seu objetivo principal?
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {WAITLIST_GOAL_OPTIONS.map((opt) => {
                    const active = selectedGoal === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedGoal(active ? undefined : opt.id)}
                        className={`px-3 py-2 rounded-lg border text-left text-xs font-medium transition-colors ${
                          active
                            ? 'border-violet-600 bg-violet-100 text-violet-950 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/25 dark:text-white'
                            : 'border-slate-300 bg-white text-slate-800 hover:border-slate-400 dark:border-white/10 dark:bg-[#17171F] dark:text-[#D4D4D8] dark:hover:border-white/25'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`${idPrefix}-whatsapp`}
                  className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]"
                >
                  WhatsApp para aviso imediato (opcional)
                </label>
                <input
                  id={`${idPrefix}-whatsapp`}
                  type="tel"
                  inputMode="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(formatBrazilPhoneInput(e.target.value))}
                  placeholder="(11) 99999-9999"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-950 placeholder:text-slate-500 dark:bg-[#08080C] dark:border-white/15 dark:text-white dark:placeholder:text-[#71717A] focus:outline-none focus:border-[#8B5CF6]"
                />
              </div>

              {whatsapp.trim() || storedState.whatsapp ? (
                <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-white/10 dark:bg-[#17171F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyOptIn}
                    onChange={(e) => setNotifyOptIn(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#7C3AED]"
                  />
                  <span className="text-xs text-slate-700 dark:text-[#D4D4D8] leading-relaxed">
                    Quero receber o aviso da liberação também no WhatsApp
                    <span className="block text-slate-500 dark:text-[#A1A1AA]">
                      O aviso por e-mail já está garantido. Sem o aviso, você só fica sabendo pelo e-mail.
                    </span>
                  </span>
                </label>
              ) : (
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA] leading-relaxed">
                  Informe seu WhatsApp acima para ativar o aviso da liberação também por lá.
                </p>
              )}

              <button
                type="submit"
                disabled={savingPreferences}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60 transition-all"
              >
                {savingPreferences && <ButtonSpinner size="xs" />}
                <span>
                  {storedState.preferencesSaved ? 'Atualizar preferências' : 'Salvar preferências'}
                </span>
              </button>

              {preferencesFeedback && (
                <p
                  role="status"
                  className="text-xs font-medium text-violet-800 dark:text-[#C4B5FD]"
                >
                  {preferencesFeedback}
                </p>
              )}
            </div>
            )}

            <div className="pt-3 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-600 dark:text-[#A1A1AA]">
                Enquanto aguarda:
              </span>
              {user ? (
                <Link
                  to="/perfil-visual"
                  className="inline-flex items-center gap-1 font-semibold text-violet-700 dark:text-[#A855F7] hover:underline"
                >
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Preparar Perfil Visual</span>
                </Link>
              ) : (storedState.status === 'invited' ||
                storedState.status === 'activated') &&
                storedState.panelToken ? (
                <Link
                  to={`/minha-fila/${storedState.panelToken}`}
                  className="inline-flex items-center gap-1 font-semibold text-violet-700 dark:text-[#A855F7] hover:underline"
                >
                  <span>Abrir meu painel — criar conta</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              ) : storedState.status === 'invited' ||
                storedState.status === 'activated' ||
                !config.signupWaitlistOnly ? (
                <Link
                  to="/login?modo=cadastro"
                  className="inline-flex items-center gap-1 font-semibold text-violet-700 dark:text-[#A855F7] hover:underline"
                >
                  <span>Criar conta grátis (+10 créditos)</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              ) : (
                <span className="font-medium text-slate-600 dark:text-[#A1A1AA]">
                  Você será avisado por e-mail quando sua vaga abrir.
                </span>
              )}
            </div>
          </form>
        </div>

        {footerSlot}
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border border-violet-600/35 bg-white dark:border-[#7C3AED]/40 dark:bg-[#17171F] ${
        isHero ? 'p-5 sm:p-6 space-y-4 shadow-xl shadow-[#7C3AED]/10' : 'p-6 sm:p-8 space-y-5 shadow-sm dark:shadow-none'
      } ${className}`}
    >
      <div
        className={`flex flex-col ${
          isHero ? 'gap-4' : 'lg:flex-row lg:items-center justify-between gap-6'
        }`}
      >
        <div className={`${isHero ? '' : 'max-w-xl'} space-y-1.5`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#A855F7]">
              <Gift size={17} strokeWidth={1.8} className="shrink-0 text-[#C084FC]" aria-hidden="true" />
              {resolvedBadge}
            </span>
            {attribution.referredByCode && (
              <span className="px-2 py-0.5 rounded bg-violet-100 text-violet-900 dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD] text-[11px] font-medium">
                Convite {attribution.referredByCode} aplicado
              </span>
            )}
          </div>
          {resolvedTitle && (
            <h3
              id={headingId}
              className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white"
            >
              {resolvedTitle}
            </h3>
          )}
          {resolvedDescription && (
            <p className="text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
              {resolvedDescription}
            </p>
          )}
        </div>

        <form
          onSubmit={(e) => void handleJoin(e)}
          noValidate
          className={`w-full ${isHero ? '' : 'lg:w-auto lg:min-w-[400px]'} space-y-2.5`}
        >
          <div className="flex flex-col sm:flex-row gap-2.5">
            <label htmlFor={`${idPrefix}-email`} className="sr-only">
              Seu e-mail para lista de espera
            </label>
            <input
              ref={inputRef}
              id={`${idPrefix}-email`}
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Digite seu melhor e-mail..."
              className="flex-1 min-w-0 px-4 py-3.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 placeholder:text-slate-500 dark:bg-[#08080C] dark:border-white/15 dark:text-white dark:placeholder:text-[#71717A] focus:outline-none focus:border-[#8B5CF6]"
            />
            <button
              type="submit"
              disabled={submitting}
              className="pf-snake-btn min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-sm font-semibold text-white shadow-md shadow-[#7C3AED]/25 hover:brightness-110 disabled:opacity-60 transition-all whitespace-nowrap shrink-0"
            >
              {submitting && <ButtonSpinner size="sm" />}
              <span>{submitting ? 'Reservando...' : resolvedCta}</span>
            </button>
          </div>

          <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
            Sem spam · Convide amigos após entrar para ganhar até +20 créditos no lançamento.
          </p>

          {errorMsg && (
            <p role="status" className="text-xs font-medium text-rose-700 dark:text-rose-300">
              {errorMsg}
            </p>
          )}
        </form>
      </div>

      {footerSlot}
    </div>
  );
}
