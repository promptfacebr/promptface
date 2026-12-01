export type WaitlistGoalId = 'linkedin' | 'lifestyle' | 'social' | 'personal';

export interface WaitlistAttribution {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  referredByCode?: string;
}

export interface WaitlistRewardTier {
  friendsRequired: number;
  title: string;
  reward: string;
  unlocked: boolean;
}

export interface WaitlistGoalOption {
  id: WaitlistGoalId;
  label: string;
}

export const WAITLIST_GOAL_OPTIONS: WaitlistGoalOption[] = [
  { id: 'linkedin', label: 'LinkedIn e Negócios' },
  { id: 'lifestyle', label: 'Viagens e Lifestyle' },
  { id: 'social', label: 'Redes Sociais / Criador' },
  { id: 'personal', label: 'Uso Pessoal' },
];

export const WAITLIST_STORAGE_KEY = 'pf_waitlist_state_v1';
export const WAITLIST_ATTRIBUTION_KEY = 'pf_waitlist_attribution_v1';

export function normalizeWaitlistEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidWaitlistEmail(email: string): boolean {
  const normalized = normalizeWaitlistEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized);
}

export function normalizeReferralCode(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  return cleaned.length >= 4 ? cleaned : undefined;
}

export function parseWaitlistAttribution(search: string): WaitlistAttribution {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const cleanParam = (key: string) => {
    const val = params.get(key)?.trim();
    return val ? val.slice(0, 80) : undefined;
  };
  return {
    utmSource: cleanParam('utm_source'),
    utmMedium: cleanParam('utm_medium'),
    utmCampaign: cleanParam('utm_campaign'),
    referredByCode: normalizeReferralCode(params.get('fila') || params.get('ref')),
  };
}

export function formatBrazilPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function isValidBrazilPhoneOptional(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  return digits.length === 0 || digits.length === 10 || digits.length === 11;
}

export function deriveFallbackWaitlistCode(email: string): string {
  const normalized = normalizeWaitlistEmail(email);
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `PF${(hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6)}`;
}

export function buildWaitlistReferralLink(origin: string, code: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?fila=${encodeURIComponent(code)}`;
}

/**
 * Marca o link de convite compartilhado no WhatsApp com
 * utm_source=whatsapp&utm_medium=referral, para o admin distinguir
 * quem chegou pelo WhatsApp de quem colou o link copiado (direto).
 * O botão "copiar link" continua usando buildWaitlistReferralLink sem
 * marcação — só os compartilhamentos novos no WhatsApp carregam a tag;
 * links de WhatsApp já enviados antes seguem chegando como "direto".
 */
export function buildWaitlistWhatsAppUrl(referralLink: string): string {
  const tagged = tagWaitlistLinkWithWhatsapp(referralLink);
  const text = `Entrei na lista de espera prioritária do PromptFace (fotos realistas com IA preservando o rosto). Entre pelo meu link para garantir sua vaga na primeira onda: ${tagged}`;
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
}

/**
 * Link de convite de grupo do WhatsApp (chat.whatsapp.com/<código>).
 * Só aceita o formato de convite de grupo — nunca um link wa.me nem
 * qualquer outra URL, para o botão do grupo nunca apontar para fora.
 */
export function isValidWhatsappGroupUrl(url: unknown): url is string {
  return (
    typeof url === 'string' && /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{10,}$/.test(url.trim())
  );
}

function tagWaitlistLinkWithWhatsapp(link: string): string {
  try {
    const url = new URL(link);
    url.searchParams.set('utm_source', 'whatsapp');
    url.searchParams.set('utm_medium', 'referral');
    return url.toString();
  } catch {
    const sep = link.includes('?') ? '&' : '?';
    return `${link}${sep}utm_source=whatsapp&utm_medium=referral`;
  }
}

export type WaitlistOriginKind = 'whatsapp' | 'utm' | 'invite' | 'direct';

export interface WaitlistOrigin {
  kind: WaitlistOriginKind;
  /** Rótulo curto: WhatsApp, a origem UTM, Convite ou Direto. */
  label: string;
  /** Detalhe: meio/campanha da UTM ou o código de quem indicou. */
  detail: string | null;
}

/**
 * Origem de uma pessoa da fila, a partir do que foi salvo no join
 * (utm_source/medium/campaign + referred_by_code). Regra — nesta ordem:
 * utm_source=whatsapp → WhatsApp; outro utm_source → UTM (mostra a
 * origem e o meio/campanha); código de indicação → Convite; nada → Direto.
 * É a mesma regra do admin_waitlist_summary no SQL (migração 21).
 */
export function deriveWaitlistOrigin(input: {
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  referredByCode?: string | null;
}): WaitlistOrigin {
  const source = input.utmSource?.trim() ?? '';
  const medium = input.utmMedium?.trim() ?? '';
  const campaign = input.utmCampaign?.trim() ?? '';
  const referredBy = input.referredByCode?.trim() ?? '';
  if (source.toLowerCase() === 'whatsapp') {
    return {
      kind: 'whatsapp',
      label: 'WhatsApp',
      detail: referredBy ? `indicado por ${referredBy}` : null,
    };
  }
  if (source) {
    return {
      kind: 'utm',
      label: source,
      detail: [medium, campaign].filter(Boolean).join(' · ') || null,
    };
  }
  if (referredBy) {
    return { kind: 'invite', label: 'Convite', detail: `indicado por ${referredBy}` };
  }
  return { kind: 'direct', label: 'Direto', detail: null };
}

export function getWaitlistRewardTiers(referralsCount: number): WaitlistRewardTier[] {
  const safeCount = Math.max(0, Math.floor(referralsCount || 0));
  return [
    {
      friendsRequired: 1,
      title: '1 amigo',
      reward: 'Prioridade na 1ª onda',
      unlocked: safeCount >= 1,
    },
    {
      friendsRequired: 3,
      title: '3 amigos',
      reward: '+10 créditos extras',
      unlocked: safeCount >= 3,
    },
    {
      friendsRequired: 5,
      title: '5 amigos',
      reward: '+20 créditos (1 foto Pro)',
      unlocked: safeCount >= 5,
    },
  ];
}
