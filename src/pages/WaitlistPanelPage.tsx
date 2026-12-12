import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MotionConfig, motion } from 'motion/react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  Link2,
  LogIn,
  MessageCircle,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { BrandLogo } from '../components/BrandLogo';
import { getThemeToggleLabel } from '../shared/theme';
import {
  getWaitlistPanel,
  joinPriorityWaitlist,
  sendWaitlistEmail,
  updateWaitlistPreferences,
  type WaitlistPanelData,
} from '../lib/db';
import { ButtonSpinner } from '../components/ButtonSpinner';
import { WaitlistGroupSection } from '../components/WaitlistGroupSection';
import {
  WAITLIST_ATTRIBUTION_KEY,
  WAITLIST_GOAL_OPTIONS,
  buildWaitlistReferralLink,
  buildWaitlistWhatsAppUrl,
  formatBrazilPhoneInput,
  getWaitlistRewardTiers,
  isValidBrazilPhoneOptional,
  type WaitlistGoalId,
  type WaitlistAttribution,
} from '../components/waitlistUtils';
import {
  buildWaitlistPanelLink,
  inviteTimeLeftLabel,
  maskPanelLink,
  maskWhatsApp,
  referralProgress,
  waitlistActivationBonus,
  waitlistPanelStatusLabel,
} from '../shared/waitlistPanel';

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const RING_RADIUS = 34;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function readInviteCodeFromAttribution(): string | undefined {
  try {
    const raw = window.localStorage.getItem(WAITLIST_ATTRIBUTION_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as WaitlistAttribution;
    return parsed.referredByCode || undefined;
  } catch {
    return undefined;
  }
}

function useCopyFeedback(): [string | null, (key: string, text: string) => void] {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copy = useCallback((key: string, text: string) => {
    void (async () => {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedKey(key);
        window.setTimeout(() => setCopiedKey(null), 2500);
      } catch {
        // Ignora caso clipboard não esteja disponível.
      }
    })();
  }, []);
  return [copiedKey, copy];
}

export function WaitlistPanelPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { user, signUp, signIn, config } = useAuth();
  const { theme, isDark, toggleTheme } = useTheme();
  const toggleLabel = getThemeToggleLabel(theme);
  const [data, setData] = useState<WaitlistPanelData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copiedKey, copy] = useCopyFeedback();
  const [panelLinkRevealed, setPanelLinkRevealed] = useState(false);

  const load = useCallback(async () => {
    if (!token) {
      setLoadError('Link inválido.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const result = await getWaitlistPanel(token);
      if (!result) {
        setLoadError('Este link não é válido ou expirou.');
        setData(null);
      } else {
        setData(result);
      }
    } catch {
      setLoadError('Não foi possível abrir seu painel agora. Tente novamente.');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://www.promptface.com.br';
  const panelLink = token ? buildWaitlistPanelLink(origin, token) : '';
  const referralLink = data ? buildWaitlistReferralLink(origin, data.referralCode) : '';
  const status = data ? waitlistPanelStatusLabel(data.status) : null;
  const progress = useMemo(
    () => referralProgress(data?.referralsCount ?? 0),
    [data?.referralsCount]
  );
  const tiers = useMemo(
    () => getWaitlistRewardTiers(data?.referralsCount ?? 0),
    [data?.referralsCount]
  );
  const activationBonus = waitlistActivationBonus(data?.referralsCount ?? 0);
  const timeLeft = data?.status === 'invited' ? inviteTimeLeftLabel(data.inviteExpiresAt) : null;
  const ahead = data?.queuePosition ? data.queuePosition - 1 : 0;
  const queueFraction =
    data?.queuePosition && data?.queueTotal
      ? Math.max(0.04, (data.queueTotal - data.queuePosition + 1) / data.queueTotal)
      : 0;

  const steps = useMemo(() => {
    const s = data?.status ?? 'waiting';
    const done = (step: number) => {
      if (s === 'activated') return true;
      if (s === 'invited') return step <= 2;
      if (s === 'expired') return step <= 1;
      return step <= 1;
    };
    const current = (step: number) => {
      if (s === 'waiting') return step === 2;
      if (s === 'invited') return step === 3;
      if (s === 'activated') return step === 4;
      return false;
    };
    return [
      { n: 1, title: 'Entrou na fila', desc: 'Seu lugar está reservado', done: done(1), current: current(1) },
      { n: 2, title: 'Aguardando liberação', desc: 'Sua onda abre por ordem de prioridade', done: done(2), current: current(2) },
      { n: 3, title: 'Vaga aberta', desc: 'Você tem 48h para ativar', done: done(3), current: current(3) },
      { n: 4, title: 'Conta criada', desc: 'Acesso liberado ao site completo', done: done(4), current: current(4) },
    ];
  }, [data?.status]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="mx-auto w-full max-w-xl px-4 py-6 sm:py-10 space-y-4 sm:space-y-5">
        {/* Cabeçalho enxuto: só logo + tema. O menu do site e o botão
            Entrar não aparecem aqui — o painel é uma página focada. */}
        <header className="flex items-center justify-between gap-4">
          <Link
            to="/"
            aria-label="PromptFace — página inicial"
            className="inline-flex items-center shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700 dark:focus-visible:ring-[#8B5CF6]"
          >
            <BrandLogo size="md" />
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-pressed={!isDark}
            aria-label={toggleLabel}
            title={toggleLabel}
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-300 bg-white text-slate-950 hover:bg-slate-100 dark:border-white/15 dark:bg-[#17171F] dark:text-white dark:hover:border-[#8B5CF6] dark:hover:bg-white/5 transition-colors shrink-0"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4 text-violet-800" aria-hidden="true" />
            )}
          </button>
        </header>
        {loading ? (
          <div className="space-y-4" role="status" aria-live="polite">
            <div className="h-6 w-40 skeleton-text" />
            <div className="h-44 rounded-2xl skeleton-violet border border-slate-200 dark:border-white/10" />
            <div className="h-36 rounded-2xl skeleton-violet border border-slate-200 dark:border-white/10" style={{ animationDelay: '110ms' }} />
            <div className="h-28 rounded-2xl skeleton-violet border border-slate-200 dark:border-white/10" style={{ animationDelay: '220ms' }} />
            <p className="text-center text-sm text-slate-500 dark:text-[#A1A1AA]">Abrindo seu painel…</p>
          </div>
        ) : loadError || !data ? (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE }}
            className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 sm:p-8 space-y-4 text-center"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-violet-100 dark:bg-[#7C3AED]/20">
              <KeyRound className="h-6 w-6 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
            </div>
            <h1 className="font-display text-xl font-bold text-slate-950 dark:text-white">
              Não consegui abrir este painel
            </h1>
            <p className="text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
              {loadError ?? 'Este link não é válido ou expirou.'} O link pessoal é o que
              você recebeu ao entrar na fila — ele fica guardado no navegador onde você
              se inscreveu. Se perdeu o link, entre na fila de novo com o mesmo e-mail
              na página inicial.
            </p>
            <Link
              to="/"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-sm font-semibold text-white hover:brightness-110 transition-all"
            >
              <span>Voltar para a fila</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </motion.div>
        ) : (
          <>
            {user && (
              <motion.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: EASE }}
                className="rounded-xl border border-violet-600/40 bg-violet-50 dark:bg-[#7C3AED]/10 px-4 py-3 text-sm text-violet-950 dark:text-[#C4B5FD]"
              >
                Você já está logado como <strong>{user.email}</strong>.{' '}
                <Link to="/" className="font-semibold underline underline-offset-2">
                  Ir para o site
                </Link>
              </motion.p>
            )}

            {/* Cabeçalho do painel */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE }}
              className="space-y-1.5"
            >
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold ${
                  status?.tone === 'invited'
                    ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : status?.tone === 'activated'
                      ? 'bg-violet-100 text-violet-900 dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]'
                      : status?.tone === 'expired'
                        ? 'bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300'
                        : 'bg-violet-100 text-violet-900 dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]'
                }`}
              >
                {status?.tone === 'invited' ? (
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{status?.label}</span>
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                Meu painel
              </h1>
              <p className="text-sm text-slate-700 dark:text-[#A1A1AA] break-words">
                {data.email}
                {data.whatsapp ? ` · WhatsApp ${maskWhatsApp(data.whatsapp)}` : ''}
              </p>
            </motion.div>

            {/* Posição na fila */}
            {data.status === 'waiting' && (
              <motion.section
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.05, ease: EASE }}
                aria-label="Sua posição na fila"
                className="rounded-2xl border border-violet-600/45 bg-white dark:border-[#7C3AED]/45 dark:bg-[#17171F] p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]">
                      Sua posição na fila
                    </p>
                    <p className="font-display text-5xl font-bold text-slate-950 dark:text-white leading-none mt-2">
                      #{data.queuePosition ?? '—'}
                    </p>
                  </div>
                  <p className="text-right text-xs text-slate-600 dark:text-[#A1A1AA] leading-snug max-w-[10rem]">
                    {data.queueTotal ? `de ${data.queueTotal} pessoas aguardando` : 'na fila de geração'}
                    {ahead > 0 ? ` · ${ahead} na sua frente` : ' · você é o próximo!'}
                  </p>
                </div>
                <div
                  className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10"
                  role="progressbar"
                  aria-valuenow={Math.round(queueFraction * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Progresso até a frente da fila"
                >
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-[#A855F7] to-[#EC4899]"
                    initial={{ width: 0 }}
                    animate={{ width: `${queueFraction * 100}%` }}
                    transition={{ duration: 0.8, ease: EASE }}
                  />
                </div>
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA] leading-relaxed">
                  A fila anda por ordem de prioridade: cada amigo que entra pelo seu link
                  te joga para frente. Liberações em ondas semanais.
                </p>
              </motion.section>
            )}

            {/* Vaga aberta / conta ativa */}
            {data.status === 'invited' && (
              <motion.section
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.05, ease: EASE }}
                aria-label="Sua vaga abriu"
                className="rounded-2xl border border-emerald-500/50 bg-emerald-50 dark:border-emerald-500/40 dark:bg-emerald-500/10 p-5 sm:p-6 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  <h2 className="font-display text-lg font-bold text-emerald-950 dark:text-emerald-200">
                    Sua vaga abriu!
                  </h2>
                </div>
                <p className="text-sm text-emerald-900 dark:text-emerald-100/90 leading-relaxed">
                  Crie sua conta agora para garantir o acesso e os 10 créditos grátis.
                  {timeLeft ? ` Restam ${timeLeft} para ativar.` : ''}
                </p>
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Depois do prazo, a vaga volta para a fila.</span>
                </p>
              </motion.section>
            )}
            {data.status === 'activated' && (
              <motion.section
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.05, ease: EASE }}
                aria-label="Conta ativa"
                className="rounded-2xl border border-violet-600/45 bg-violet-50 dark:border-[#7C3AED]/45 dark:bg-[#7C3AED]/10 p-5 sm:p-6 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                  <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                    Sua conta está ativa
                  </h2>
                </div>
                <p className="text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                  Você já criou a conta e garantiu seus créditos. Entre com sua senha
                  abaixo para abrir o site completo.
                </p>
              </motion.section>
            )}
            {data.status === 'expired' && (
              <motion.section
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.05, ease: EASE }}
                aria-label="Vaga expirada"
                className="rounded-2xl border border-amber-500/50 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10 p-5 sm:p-6 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                  <h2 className="font-display text-lg font-bold text-amber-950 dark:text-amber-200">
                    Sua vaga expirou
                  </h2>
                </div>
                <p className="text-sm text-amber-900 dark:text-amber-100/90 leading-relaxed">
                  O prazo de 48h para ativar passou e o lugar voltou para a fila. Sem
                  problema: entre na fila de novo com o mesmo e-mail e suas indicações
                  continuam valendo.
                </p>
                <RejoinButton email={data.email} feature={data.feature} onRejoined={load} />
              </motion.section>
            )}

            {/* Indicações: anel + escada + link. Quando a conta já está ativa,
                a fila acabou: vira "Metas conquistadas", sem o link da fila. */}
            <motion.section
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.1, ease: EASE }}
              aria-label={data.status === 'activated' ? 'Suas metas conquistadas' : 'Suas indicações'}
              className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#17171F] p-5 sm:p-6 space-y-5"
            >
              <div className="flex items-center gap-4">
                <div className="relative h-20 w-20 shrink-0" aria-hidden="true">
                  <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90">
                    <circle cx="40" cy="40" r={RING_RADIUS} fill="none" strokeWidth="7" className="stroke-slate-200 dark:stroke-white/10" />
                    <motion.circle
                      cx="40"
                      cy="40"
                      r={RING_RADIUS}
                      fill="none"
                      strokeWidth="7"
                      strokeLinecap="round"
                      stroke="url(#pf-ring-gradient)"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      initial={{ strokeDashoffset: RING_CIRCUMFERENCE }}
                      animate={{ strokeDashoffset: RING_CIRCUMFERENCE * (1 - progress.percent / 100) }}
                      transition={{ duration: 0.9, ease: EASE }}
                    />
                    <defs>
                      <linearGradient id="pf-ring-gradient" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#A855F7" />
                        <stop offset="100%" stopColor="#EC4899" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-display text-xl font-bold leading-none text-slate-950 dark:text-white">
                      {data.referralsCount}
                    </span>
                    <span className="text-[10px] font-medium text-slate-500 dark:text-[#A1A1AA]">
                      de 5 amigos
                    </span>
                  </div>
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    {data.status === 'activated' ? (
                      <Trophy className="h-4 w-4 text-violet-700 dark:text-[#A855F7] shrink-0" aria-hidden="true" />
                    ) : (
                      <Users className="h-4 w-4 text-violet-700 dark:text-[#A855F7] shrink-0" aria-hidden="true" />
                    )}
                    <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                      {data.status === 'activated' ? 'Metas conquistadas' : 'Fura-fila e recompensas'}
                    </h2>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-[#A1A1AA] leading-snug">
                    {data.status === 'activated'
                      ? data.referralsCount === 0
                        ? 'Você entrou direto na fila, sem indicar amigos.'
                        : `Você trouxe ${data.referralsCount} amigo${data.referralsCount === 1 ? '' : 's'} para a fila — veja o que você conquistou.`
                      : progress.nextTierAt === null
                        ? 'Você atingiu todas as recompensas — máximo de bônus garantido!'
                        : `Falta${progress.missingForNext === 1 ? '' : 'm'} ${progress.missingForNext} amigo${progress.missingForNext === 1 ? '' : 's'} para a próxima recompensa.`}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {tiers.map((tier) => (
                  <div
                    key={tier.friendsRequired}
                    className={`rounded-xl border p-3 space-y-1 ${
                      tier.unlocked
                        ? 'border-emerald-500/50 bg-emerald-50 dark:border-emerald-500/40 dark:bg-emerald-500/10'
                        : 'border-slate-200 bg-slate-50/80 dark:border-white/10 dark:bg-[#101018]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-slate-950 dark:text-white">{tier.title}</span>
                      {tier.unlocked && (
                        <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                      )}
                    </div>
                    <p className="text-xs text-slate-700 dark:text-[#A1A1AA] leading-snug">{tier.reward}</p>
                    {data.status === 'activated' && (
                      <p
                        className={`text-[11px] font-semibold ${
                          tier.unlocked
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-[#71717A]'
                        }`}
                      >
                        {tier.unlocked ? 'Resgatado na ativação' : 'Não atingida'}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {data.status === 'activated' && (
                <div className="space-y-2 rounded-xl border border-violet-600/30 bg-violet-50/60 dark:border-[#7C3AED]/30 dark:bg-[#7C3AED]/10 p-3">
                  <p className="text-sm font-medium text-slate-950 dark:text-white">
                    {activationBonus > 0
                      ? `Bônus da fila resgatado na ativação: +${activationBonus} créditos.`
                      : 'Nenhum bônus da fila para resgatar — seus 10 créditos de boas-vindas já estão na conta.'}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                    Agora suas indicações valem pelo convite da sua conta:{' '}
                    <Link
                      to="/convites"
                      className="font-semibold text-violet-700 underline underline-offset-2 dark:text-[#A855F7]"
                    >
                      Indique e ganhe
                    </Link>
                  </p>
                </div>
              )}
              {data.status !== 'activated' && (
              <div className="space-y-2">
                <label
                  htmlFor="panel-referral-link"
                  className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]"
                >
                  Seu link de convite — compartilhe com amigos
                </label>
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA] leading-relaxed">
                  Este é o link para convidar: cada amigo que entrar na fila por ele conta
                  como sua indicação e te joga para frente. Não é o link do seu painel.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="panel-referral-link"
                    type="text"
                    readOnly
                    value={referralLink}
                    onFocus={(e) => e.currentTarget.select()}
                    className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs text-slate-800 dark:border-white/15 dark:bg-[#08080C] dark:text-[#E4E4E7]"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => copy('referral', referralLink)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-violet-700 px-4 py-2.5 text-xs font-semibold text-violet-950 hover:bg-violet-100 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 sm:flex-none"
                    >
                      {copiedKey === 'referral' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copiar link</span>
                        </>
                      )}
                    </button>
                    <a
                      href={buildWaitlistWhatsAppUrl(referralLink)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 sm:flex-none"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>
              </div>
              )}
            </motion.section>

            {/* Grupo de WhatsApp da fila — aviso por lá em vez de só por e-mail */}
            {config.whatsappGroupUrl && (
              <motion.section
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.12, ease: EASE }}
                aria-label="Grupo de WhatsApp da fila"
              >
                <WaitlistGroupSection groupUrl={config.whatsappGroupUrl} />
              </motion.section>
            )}

            {/* Linha do tempo */}
            <motion.section
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.15, ease: EASE }}
              aria-label="Como funciona sua vaga"
              className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#17171F] p-5 sm:p-6"
            >
              <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                Sua jornada
              </h2>
              <ol className="mt-4 space-y-0">
                {steps.map((step, i) => (
                  <li key={step.n} className="relative flex gap-3 pb-4 last:pb-0">
                    {i < steps.length - 1 && (
                      <span
                        aria-hidden="true"
                        className={`absolute left-[13px] top-7 h-[calc(100%-1.5rem)] w-px ${
                          step.done ? 'bg-emerald-500/60' : 'bg-slate-200 dark:bg-white/10'
                        }`}
                      />
                    )}
                    <span
                      className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        step.done
                          ? 'bg-emerald-500 text-white'
                          : step.current
                            ? 'bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-white'
                            : 'bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-[#A1A1AA]'
                      }`}
                    >
                      {step.done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : step.n}
                    </span>
                    <div className="min-w-0 pt-0.5">
                      <p className="text-sm font-semibold text-slate-950 dark:text-white">
                        {step.title}
                        {step.current && (
                          <span className="ml-2 rounded-md bg-violet-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-800 dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
                            você está aqui
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">{step.desc}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </motion.section>

            {/* Preferências: WhatsApp + objetivo */}
            <PanelPreferences data={data} onSaved={load} />

            {/* Criar conta / entrar */}
            {data.status === 'invited' && (
              <PanelSignup data={data} onDone={() => void navigate('/')} />
            )}
            {data.status === 'activated' && (
              <PanelLogin email={data.email} onDone={() => void navigate('/')} />
            )}

            {/* Link pessoal — some quando a conta já está ativa: o painel já
                é a página, e o link não serve mais para entrar. */}
            {data.status !== 'activated' && (
            <motion.section
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.2, ease: EASE }}
              aria-label="Seu link pessoal"
              className="rounded-2xl border border-violet-600/45 bg-violet-50/60 dark:border-[#7C3AED]/45 dark:bg-[#7C3AED]/10 p-5 sm:p-6 space-y-3"
            >
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                  Seu painel pessoal
                </h2>
              </div>
              <p className="text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                Guarde este link — ele é a sua entrada. Quando sua onda abrir, é por ele
                que você cria a conta. Quem tiver o link vê este painel, então não
                compartilhe este endereço (o de convite é o outro, lá em cima).
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  readOnly
                  value={panelLinkRevealed ? panelLink : maskPanelLink(panelLink)}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Link do seu painel pessoal"
                  className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs text-slate-800 dark:border-white/15 dark:bg-[#08080C] dark:text-[#E4E4E7]"
                />
                <button
                  type="button"
                  onClick={() => setPanelLinkRevealed((v) => !v)}
                  aria-label={panelLinkRevealed ? 'Esconder link do painel' : 'Mostrar link do painel'}
                  aria-pressed={panelLinkRevealed}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-[#D4D4D8] dark:hover:bg-white/5"
                >
                  {panelLinkRevealed ? (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{panelLinkRevealed ? 'Esconder' : 'Mostrar'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => copy('panel', panelLink)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-violet-700 px-4 py-2.5 text-xs font-semibold text-violet-950 hover:bg-violet-100 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15"
                >
                  {copiedKey === 'panel' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copiar meu link</span>
                    </>
                  )}
                </button>
              </div>
            </motion.section>
            )}
          </>
        )}
      </div>
    </MotionConfig>
  );
}

function RejoinButton({
  email,
  feature,
  onRejoined,
}: {
  email: string;
  feature: string;
  onRejoined: () => void;
}) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          void (async () => {
            setBusy(true);
            setError(null);
            try {
              const result = await joinPriorityWaitlist(email, feature);
              if (result.accessToken) {
                // E-mail 1 com o token novo (melhor esforço: a volta para
                // a fila já está garantida; falha de e-mail não bloqueia).
                void sendWaitlistEmail({
                  kind: 'joined',
                  email: result.email,
                  feature,
                  token: result.accessToken,
                  queuePosition: result.queuePosition ?? null,
                  referralCode: result.referralCode,
                  referralsCount: result.referralsCount,
                });
                navigate(`/minha-fila/${result.accessToken}`, { replace: true });
              }
              onRejoined();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Não foi possível entrar na fila de novo.');
            } finally {
              setBusy(false);
            }
          })()
        }
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-4 py-3 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60 sm:w-auto"
      >
        {busy && <ButtonSpinner size="xs" />}
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        <span>Entrar na fila de novo</span>
      </button>
      {error && (
        <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

function PanelPreferences({
  data,
  onSaved,
}: {
  data: WaitlistPanelData;
  onSaved: () => void;
}) {
  const [selectedGoal, setSelectedGoal] = useState<WaitlistGoalId | undefined>(
    (data.goal as WaitlistGoalId | null) ?? undefined
  );
  const [whatsapp, setWhatsapp] = useState(data.whatsapp ?? '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  /** Opt-in de aviso por WhatsApp — desmarcado por padrão (LGPD). */
  const [notifyOptIn, setNotifyOptIn] = useState(data.notifyWhatsapp ?? false);
  const [togglingNotify, setTogglingNotify] = useState(false);

  useEffect(() => {
    setSelectedGoal((data.goal as WaitlistGoalId | null) ?? undefined);
    setWhatsapp(data.whatsapp ?? '');
    setNotifyOptIn(data.notifyWhatsapp ?? false);
  }, [data.goal, data.whatsapp, data.notifyWhatsapp]);

  /** Liga/desliga só o opt-in de WhatsApp, sem reabrir o formulário. */
  const handleToggleNotify = async (next: boolean) => {
    if (togglingNotify) return;
    setTogglingNotify(true);
    try {
      await updateWaitlistPreferences(data.email, data.referralCode, {
        goal: null,
        whatsapp: null,
        notifyWhatsapp: next,
      });
      setNotifyOptIn(next);
      onSaved();
    } catch {
      // Mantém o estado anterior; dá para tentar de novo.
    } finally {
      setTogglingNotify(false);
    }
  };

  // Já salvou (objetivo ou WhatsApp no banco): mostra como registrado,
  // igual ao card da fila — sem formulário e sem reenvio.
  if (data.goal || data.whatsapp) {
    const goalLabel = WAITLIST_GOAL_OPTIONS.find((opt) => opt.id === data.goal)?.label;
    const waitingFooter =
      data.status === 'waiting'
        ? 'Você será avisado por e-mail quando sua vaga abrir.'
        : data.status === 'invited'
          ? 'Sua vaga já abriu — crie sua conta acima.'
          : data.status === 'activated'
            ? 'Sua conta já está ativa.'
            : 'Sua vaga expirou — entre na fila de novo acima.';
    return (
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.15, ease: EASE }}
        aria-label="Suas preferências registradas"
        className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#17171F] p-5 sm:p-6 space-y-3"
      >
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
          Seu estilo e seu WhatsApp
        </h2>
        <p
          role="status"
          className="text-sm font-medium text-violet-800 dark:text-[#C4B5FD] leading-relaxed"
        >
          Preferências salvas! Assim que sua onda abrir, priorizaremos os cenários do seu perfil.
        </p>
        <dl className="space-y-1 text-sm">
          {goalLabel && (
            <div className="flex gap-2">
              <dt className="shrink-0 text-slate-500 dark:text-[#A1A1AA]">Objetivo:</dt>
              <dd className="font-medium text-slate-950 dark:text-white">{goalLabel}</dd>
            </div>
          )}
          {data.whatsapp && (
            <div className="flex gap-2">
              <dt className="shrink-0 text-slate-500 dark:text-[#A1A1AA]">WhatsApp:</dt>
              <dd className="font-medium text-slate-950 dark:text-white">{maskWhatsApp(data.whatsapp)}</dd>
            </div>
          )}
        </dl>
        <p className="text-xs text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
          Completar objetivo ou WhatsApp vale +5 pontos de prioridade na 1ª vez
          e te faz subir na fila
          {typeof data.queuePosition === 'number'
            ? ` — sua posição atual é #${data.queuePosition}.`
            : '.'}
        </p>
        {data.whatsapp && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-white/10 dark:bg-[#17171F]">
            <span className="text-xs text-slate-700 dark:text-[#A1A1AA]">
              Aviso no WhatsApp:{' '}
              <strong className="text-slate-950 dark:text-white">
                {data.notifyWhatsapp ? 'ativado' : 'desativado'}
              </strong>
            </span>
            <button
              type="button"
              disabled={togglingNotify}
              onClick={() => void handleToggleNotify(!data.notifyWhatsapp)}
              className="text-xs font-semibold text-violet-700 hover:underline disabled:opacity-60 dark:text-[#A855F7]"
            >
              {data.notifyWhatsapp ? 'Desativar' : 'Ativar aviso no WhatsApp'}
            </button>
          </div>
        )}
        <p className="pt-2 border-t border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-[#A1A1AA]">
          Enquanto aguarda: {waitingFooter}
        </p>
      </motion.section>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!isValidBrazilPhoneOptional(whatsapp)) {
      setFeedback('Informe um WhatsApp válido com DDD ou deixe em branco.');
      return;
    }
    setSaving(true);
    try {
      // +5 de prioridade só na 1ª vez (objetivo e WhatsApp estavam vazios
      // antes): é o comportamento real da migração 14.
      const positionBefore = data.queuePosition;
      const result = await updateWaitlistPreferences(data.email, data.referralCode, {
        goal: selectedGoal ?? null,
        whatsapp: whatsapp.trim() || null,
        notifyWhatsapp: whatsapp.trim() ? notifyOptIn : null,
      });
      // O +5 só existe se preencheu algo (objetivo ou WhatsApp) — salvar
      // o formulário vazio não dá bônus (regra da migração 14).
      const filledSomething = Boolean(selectedGoal || whatsapp.trim());
      const gained =
        filledSomething &&
        typeof positionBefore === 'number' &&
        typeof result.queuePosition === 'number'
          ? positionBefore - result.queuePosition
          : 0;
      setFeedback(
        filledSomething
          ? gained > 0
            ? `Preferências salvas! Você ganhou +5 de prioridade e subiu ${gained} ${gained === 1 ? 'posição' : 'posições'} na fila — agora você está na posição #${result.queuePosition}.`
            : `Preferências salvas! Você ganhou +5 de prioridade por completar suas preferências${typeof result.queuePosition === 'number' ? ` — agora você está na posição #${result.queuePosition}` : ''}. Assim que sua onda abrir, priorizaremos os cenários do seu perfil.`
          : 'Preferências salvas! Assim que sua onda abrir, priorizaremos os cenários do seu perfil.'
      );
      onSaved();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Não foi possível salvar suas preferências.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.15, ease: EASE }}
      aria-label="Suas preferências"
      className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#17171F] p-5 sm:p-6"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
            Seu estilo e seu WhatsApp
          </h2>
          <p className="text-sm text-slate-700 dark:text-[#A1A1AA]">
            Conta pra gente o que você mais quer fotografar — e deixa o WhatsApp para
            o aviso na hora que sua vaga abrir. O aviso por e-mail já está garantido.
          </p>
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
        </div>
        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
            Qual seu objetivo principal?
          </span>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {WAITLIST_GOAL_OPTIONS.map((opt) => {
              const active = selectedGoal === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedGoal(active ? undefined : opt.id)}
                  className={`rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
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
            htmlFor="panel-whatsapp"
            className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]"
          >
            WhatsApp para aviso imediato (opcional)
          </label>
          <input
            id="panel-whatsapp"
            type="tel"
            inputMode="tel"
            value={whatsapp}
            onChange={(e) => setWhatsapp(formatBrazilPhoneInput(e.target.value))}
            placeholder="(11) 99999-9999"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-950 placeholder:text-slate-500 dark:border-white/15 dark:bg-[#08080C] dark:text-white dark:placeholder:text-[#71717A] focus:border-[#8B5CF6] focus:outline-none"
          />
        </div>
        {whatsapp.trim() || data.whatsapp ? (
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
                O aviso por e-mail já está garantido.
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
          disabled={saving}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-4 py-3 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60 sm:w-auto"
        >
          {saving && <ButtonSpinner size="xs" />}
          <span>Salvar preferências</span>
        </button>
        {feedback && (
          <p role="status" className="text-xs font-medium text-violet-800 dark:text-[#C4B5FD]">
            {feedback}
          </p>
        )}
      </form>
    </motion.section>
  );
}

function PanelSignup({
  data,
  onDone,
}: {
  data: WaitlistPanelData;
  onDone: () => void;
}) {
  const { signUp } = useAuth();
  const [name, setName] = useState(() => data.email.split('@')[0].replace(/[._-]+/g, ' ').trim());
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (password.length < 8) {
      setError('A senha precisa ter pelo menos 8 caracteres.');
      return;
    }
    if (password !== confirm) {
      setError('As senhas não coincidem.');
      return;
    }
    setBusy(true);
    try {
      const result = await signUp(name.trim() || data.email.split('@')[0], data.email, password, readInviteCodeFromAttribution());
      if (result.error) {
        setError(result.error);
        return;
      }
      if (result.confirmationSent) {
        setInfo('Conta criada! Confira seu e-mail para confirmar e depois entre com sua senha aqui mesmo.');
        return;
      }
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar sua conta.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.2, ease: EASE }}
      aria-label="Criar minha conta"
      className="rounded-2xl border border-emerald-500/50 bg-white dark:border-emerald-500/40 dark:bg-[#17171F] p-5 sm:p-6"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
              Criar minha conta
            </h2>
          </div>
          <p className="text-sm text-slate-700 dark:text-[#A1A1AA]">
            Você entra com 10 créditos grátis — e os bônus das suas indicações caem
            junto na ativação.
          </p>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="panel-signup-name" className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
            Seu nome
          </label>
          <input
            id="panel-signup-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-950 dark:border-white/15 dark:bg-[#08080C] dark:text-white focus:border-[#8B5CF6] focus:outline-none"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="panel-signup-email" className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
            E-mail
          </label>
          <input
            id="panel-signup-email"
            type="email"
            value={data.email}
            readOnly
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-600 dark:border-white/10 dark:bg-[#101018] dark:text-[#A1A1AA]"
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="panel-signup-password" className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
              Crie uma senha
            </label>
            <input
              id="panel-signup-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-950 placeholder:text-slate-500 dark:border-white/15 dark:bg-[#08080C] dark:text-white dark:placeholder:text-[#71717A] focus:border-[#8B5CF6] focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="panel-signup-confirm" className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
              Repita a senha
            </label>
            <input
              id="panel-signup-confirm"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-950 placeholder:text-slate-500 dark:border-white/15 dark:bg-[#08080C] dark:text-white dark:placeholder:text-[#71717A] focus:border-[#8B5CF6] focus:outline-none"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-4 py-3 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60"
        >
          {busy && <ButtonSpinner size="xs" />}
          <span>Criar conta e entrar</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
        {error && (
          <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        {info && (
          <p role="status" className="text-xs font-medium text-violet-800 dark:text-[#C4B5FD]">
            {info}
          </p>
        )}
      </form>
    </motion.section>
  );
}

function PanelLogin({
  email,
  onDone,
}: {
  email: string;
  onDone: () => void;
}) {
  const { signIn } = useAuth();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!password) {
      setError('Informe sua senha.');
      return;
    }
    setBusy(true);
    try {
      const result = await signIn(email, password);
      if (result.error) {
        setError(result.error);
        return;
      }
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.2, ease: EASE }}
      aria-label="Entrar no site"
      className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#17171F] p-5 sm:p-6"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <LogIn className="h-4 w-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
              Entrar no site
            </h2>
          </div>
          <p className="text-sm text-slate-700 dark:text-[#A1A1AA]">
            Use a senha que você criou para abrir o site completo.
          </p>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="panel-login-password" className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
            Sua senha
          </label>
          <input
            id="panel-login-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-950 dark:border-white/15 dark:bg-[#08080C] dark:text-white focus:border-[#8B5CF6] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-4 py-3 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60"
        >
          {busy && <ButtonSpinner size="xs" />}
          <span>Entrar</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
        {error && (
          <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </form>
    </motion.section>
  );
}
