// Checkout da Cakto do plano único Básico (R$ 9,90/mês).
// O botão Assinar manda o usuário para o checkout com e-mail/nome
// pré-preenchidos e o sck com o id da conta — é pelo sck (fallback:
// e-mail) que o webhook cakto-webhook sabe de quem é o pagamento e
// ativa o plano (id interno 'essencial').
// O mapa produto+preço → plano vive em public.cakto_offers; ao criar o
// produto novo, cadastrar a oferta lá também (produto + R$ 9,90 →
// essencial), senão o webhook não casa o pagamento.
import type { BillingInterval, PaidPlanId } from './catalog';

// Produto "PromptFace Básico" criado na Cakto em 17/12/2026.
export const CAKTO_BASICO_CHECKOUT_URL =
  'https://pay.cakto.com.br/425nrzz_1489757';

// Mantido por compatibilidade de tipos: só 'essencial'/'monthly' é
// vendido; os demais apontam para o mesmo checkout do Básico.
export const CAKTO_CHECKOUT_URLS: Record<PaidPlanId, Record<BillingInterval, string>> = {
  essencial: {
    monthly: CAKTO_BASICO_CHECKOUT_URL,
    quarterly: CAKTO_BASICO_CHECKOUT_URL,
    yearly: CAKTO_BASICO_CHECKOUT_URL,
  },
  pro: {
    monthly: CAKTO_BASICO_CHECKOUT_URL,
    quarterly: CAKTO_BASICO_CHECKOUT_URL,
    yearly: CAKTO_BASICO_CHECKOUT_URL,
  },
  premium: {
    monthly: CAKTO_BASICO_CHECKOUT_URL,
    quarterly: CAKTO_BASICO_CHECKOUT_URL,
    yearly: CAKTO_BASICO_CHECKOUT_URL,
  },
};

export function buildCaktoCheckoutUrl(
  planId: PaidPlanId,
  interval: BillingInterval,
  user: { id: string; name: string; email: string }
): string {
  const base = CAKTO_CHECKOUT_URLS[planId][interval];
  const params = new URLSearchParams({
    email: user.email,
    name: user.name,
    sck: user.id,
  });
  return `${base}?${params.toString()}`;
}
