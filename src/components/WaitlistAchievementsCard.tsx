import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Trophy } from 'lucide-react';
import { getWaitlistPanel, type WaitlistPanelData } from '../lib/db';
import { WAITLIST_STORAGE_KEY, getWaitlistRewardTiers } from './waitlistUtils';
import { waitlistActivationBonus } from '../shared/waitlistPanel';

/**
 * Card "Minhas conquistas" do Meu Espaço: só aparece para quem veio da fila
 * e já ativou a conta. Mostra a jornada (fila → vaga → conta) e as metas
 * da fila com o bônus resgatado. O painel pessoal (/minha-fila/) continua
 * sendo o lugar da ativação; aqui é onde a pessoa revê as conquistas
 * depois, sem precisar guardar o link do painel.
 *
 * O token do painel vive no navegador onde a pessoa entrou na fila (a
 * mesma chave que o card da fila usa). Sem ele, o card não aparece —
 * nada é inventado.
 */
function readPanelToken(): string | null {
  try {
    const raw = window.localStorage.getItem(WAITLIST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { panelToken?: unknown };
    return typeof parsed.panelToken === 'string' && parsed.panelToken ? parsed.panelToken : null;
  } catch {
    return null;
  }
}

const JOURNEY_STEPS = ['Entrou na fila', 'Vaga aberta', 'Conta criada'];

export function WaitlistAchievementsCard() {
  const [data, setData] = useState<WaitlistPanelData | null>(null);

  useEffect(() => {
    const token = readPanelToken();
    if (!token) return;
    let cancelled = false;
    void (async () => {
      try {
        const result = await getWaitlistPanel(token);
        if (!cancelled && result?.status === 'activated') setData(result);
      } catch {
        // Sem painel, sem card — silencioso.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data) return null;

  const tiers = getWaitlistRewardTiers(data.referralsCount);
  const bonus = waitlistActivationBonus(data.referralsCount);

  return (
    <section
      aria-label="Minhas conquistas na fila"
      className="rounded-2xl border border-violet-600/40 bg-white dark:border-[#8B5CF6]/40 dark:bg-[#17171F] p-5 space-y-4"
    >
      <div className="flex items-center gap-2">
        <Trophy className="h-4 w-4 text-violet-700 dark:text-[#A855F7] shrink-0" aria-hidden="true" />
        <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
          Minhas conquistas
        </h2>
      </div>

      {/* Jornada: tudo concluído — a conta já está ativa. */}
      <ol className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {JOURNEY_STEPS.map((step) => (
          <li
            key={step}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-[#A1A1AA]"
          >
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white">
              <Check className="h-3 w-3" aria-hidden="true" />
            </span>
            {step}
          </li>
        ))}
      </ol>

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
            <p
              className={`text-[11px] font-semibold ${
                tier.unlocked
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-[#71717A]'
              }`}
            >
              {tier.unlocked ? 'Resgatado na ativação' : 'Não atingida'}
            </p>
          </div>
        ))}
      </div>

      <p className="text-xs text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
        {bonus > 0
          ? `Bônus da fila resgatado na ativação: +${bonus} créditos. `
          : 'Nenhum bônus da fila para resgatar — seus 10 créditos de boas-vindas já estão na conta. '}
        Agora suas indicações valem pelo convite da sua conta:{' '}
        <Link
          to="/convites"
          className="font-semibold text-violet-700 underline underline-offset-2 dark:text-[#A855F7]"
        >
          Indique e ganhe
        </Link>
      </p>
    </section>
  );
}
