// ---------------------------------------------------------------------------
// planOverride — override de plano para o admin testar cada plano.
// ---------------------------------------------------------------------------
// O admin pode escolher um plano para testar (Gratuito, Essencial, PRO ou
// PREMIUM) sem mudar a assinatura real dele e sem tocar em pagamento. O
// override vive SÓ no navegador (localStorage) e só tem efeito quando o
// usuário logado é admin: para qualquer outro usuário a chave é ignorada e
// o plano real (users.plan_id) continua valendo.
//
// Como funciona:
//   - readPlanOverride()/writePlanOverride() leem e gravam a chave local.
//   - resolveEffectivePlanId(user, override) devolve o plano que as travas
//     devem usar: o override quando o usuário é admin e há override, ou o
//     plano real do perfil em qualquer outro caso.
//   - AuthContext expõe effectivePlanId, planOverride, isPlanOverrideActive
//     e setPlanOverride; as telas usam effectivePlanId nas travas.
//   - Limpar o override (setPlanOverride(null) ou "Usar meu plano real" no
//     /admin) faz tudo voltar ao plano real na hora, sem recarregar.
// ---------------------------------------------------------------------------
import type { PlanId } from './catalog';

/** Chave do override no localStorage (só no navegador do admin). */
export const PLAN_OVERRIDE_STORAGE_KEY = 'promptface-admin-plan-override';

export interface PlanOverrideOption {
  id: PlanId;
  label: string;
  hint: string;
}

export const PLAN_OVERRIDE_OPTIONS: PlanOverrideOption[] = [
  { id: 'free_trial', label: 'Gratuito', hint: '5 prompts liberados' },
  { id: 'essencial', label: 'Essencial', hint: 'R$ 19,90/mês · biblioteca completa' },
  { id: 'pro', label: 'PRO', hint: 'R$ 39,90/mês · variações e exportar em PDF' },
  { id: 'premium', label: 'PREMIUM', hint: 'R$ 79,90/mês · pedido personalizado e votos' },
];

export function isValidPlanId(value: unknown): value is PlanId {
  return (
    value === 'free_trial' ||
    value === 'essencial' ||
    value === 'pro' ||
    value === 'premium'
  );
}

export function getPlanOverrideLabel(planId: PlanId): string {
  return (
    PLAN_OVERRIDE_OPTIONS.find((option) => option.id === planId)?.label ?? 'Gratuito'
  );
}

/** Lê o override do navegador. Valor inválido ou ausente vira null. */
export function readPlanOverride(): PlanId | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(PLAN_OVERRIDE_STORAGE_KEY);
    return isValidPlanId(raw) ? raw : null;
  } catch {
    return null;
  }
}

/** Grava o override no navegador; null remove a chave (volta ao plano real). */
export function writePlanOverride(plan: PlanId | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (plan === null) {
      window.localStorage.removeItem(PLAN_OVERRIDE_STORAGE_KEY);
    } else {
      window.localStorage.setItem(PLAN_OVERRIDE_STORAGE_KEY, plan);
    }
  } catch {
    // localStorage indisponível (navegador restrito): o teste fica só na
    // sessão e some ao recarregar. Não quebra o site.
  }
}

/**
 * Plano que as travas devem usar. O override só vale para admin; para
 * qualquer outro usuário (ou deslogado) o plano real do perfil vence e a
 * chave é ignorada — ela nunca eleva o plano de quem não é admin.
 */
export function resolveEffectivePlanId(
  user:
    | {
        role: string;
        planId: PlanId;
        planExpiresAt?: string;
        subscriptionStatus?: string;
      }
    | null
    | undefined,
  override: PlanId | null
): PlanId {
  if (user?.role === 'admin' && override) return override;
  if (!user) return 'free_trial';
  // Plano pago vencido e sem assinatura ativa (cancelada/atrasada) volta
  // ao Gratuito na hora, mesmo antes do rebaixamento diário no banco.
  if (
    user.planId !== 'free_trial' &&
    user.role !== 'admin' &&
    user.planExpiresAt &&
    user.subscriptionStatus !== 'active' &&
    new Date(user.planExpiresAt).getTime() < Date.now()
  ) {
    return 'free_trial';
  }
  return user.planId ?? 'free_trial';
}
