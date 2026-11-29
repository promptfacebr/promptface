/**
 * Painel pessoal da fila (link só da pessoa): helpers puros.
 *
 * O painel vive em `/minha-fila/<token>` — o token é um segredo de 32
 * caracteres gerado no servidor (migração 18), diferente do código PF
 * de convite (curto e feito para ser compartilhado). Quem tiver o link
 * vê o painel; sem ele, nada é devolvido.
 */

export const WAITLIST_PANEL_PATH = '/minha-fila';

export function buildWaitlistPanelLink(origin: string, token: string): string {
  const base = (origin || 'https://www.promptface.com.br').replace(/\/$/, '');
  return `${base}${WAITLIST_PANEL_PATH}/${token}`;
}

/**
 * Link do painel mascarado, estilo chave de API: só balas, sem mostrar
 * nem o começo do link. O motivo: o campo do link é estreito e o token
 * fica no fim — mascarar só o fim não mudava nada do que aparecia na
 * tela, e parecia que o botão não funcionava. O botão de copiar continua
 * copiando o link completo.
 */
export function maskPanelLink(link: string): string {
  if (!link) return '';
  return '••••••••••••••••';
}

/** Rótulo e tom do status da fila no painel. */
export function waitlistPanelStatusLabel(status: string): {
  label: string;
  tone: 'waiting' | 'invited' | 'activated' | 'expired';
} {
  switch (status) {
    case 'invited':
      return { label: 'Sua vaga abriu!', tone: 'invited' };
    case 'activated':
      return { label: 'Conta ativa', tone: 'activated' };
    case 'expired':
      return { label: 'Vaga expirada', tone: 'expired' };
    default:
      return { label: 'Na fila prioritária', tone: 'waiting' };
  }
}

/**
 * WhatsApp mascarado para exibição no painel: só os 4 últimos dígitos.
 * Ex.: "(11) 99999-9999" -> "(••) •••••-9999".
 */
export function maskWhatsApp(value: string | null | undefined): string {
  if (!value) return '';
  const digits = value.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  const last4 = digits.slice(-4);
  if (digits.length >= 10) return `(••) •••••-${last4}`;
  return `••••-${last4}`;
}

export interface ReferralProgress {
  /** 0–100: progresso até os 5 amigos (última recompensa). */
  percent: number;
  /** Próxima meta (1, 3 ou 5) ou null quando todas foram atingidas. */
  nextTierAt: number | null;
  /** Quantos amigos faltam para a próxima meta. */
  missingForNext: number;
}

const REFERRAL_TIERS = [1, 3, 5];

export function referralProgress(referralsCount: number): ReferralProgress {
  const safe = Math.max(0, Math.floor(referralsCount || 0));
  const percent = Math.min(100, Math.round((safe / 5) * 100));
  const nextTierAt = REFERRAL_TIERS.find((tier) => safe < tier) ?? null;
  return {
    percent,
    nextTierAt,
    missingForNext: nextTierAt === null ? 0 : nextTierAt - safe,
  };
}

/**
 * Bônus da fila pago na ativação da conta (espelha a regra do
 * `activate_waitlist_signup` no banco: 3+ amigos → +10 créditos, 5+ → +20,
 * pago uma única vez). Serve só para exibir o que já foi resgatado — o
 * pagamento em si acontece no servidor, nunca aqui.
 */
export function waitlistActivationBonus(referralsCount: number): number {
  const safe = Math.max(0, Math.floor(referralsCount || 0));
  if (safe >= 5) return 20;
  if (safe >= 3) return 10;
  return 0;
}

/** Texto do tempo restante da vaga (48h a partir de invited_at). */
export function inviteTimeLeftLabel(inviteExpiresAt: string | null | undefined): string | null {
  if (!inviteExpiresAt) return null;
  const ms = new Date(inviteExpiresAt).getTime() - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return 'expirou';
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    return `${days} dia${days === 1 ? '' : 's'} e ${hours % 24}h restantes`;
  }
  if (hours >= 1) {
    const minutes = Math.floor((ms % 3_600_000) / 60_000);
    return `${hours}h${minutes > 0 ? ` ${minutes}min` : ''} restantes`;
  }
  const minutes = Math.max(1, Math.floor(ms / 60_000));
  return `${minutes}min restantes`;
}
