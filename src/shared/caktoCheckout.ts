// Links de checkout da Cakto por plano e ciclo (produtos criados em
// 11/12/2026, Cartão + Pix Automático + PIX). O botão Assinar manda o
// usuário para o checkout com e-mail/nome pré-preenchidos e o sck com o
// id da conta — é pelo sck (fallback: e-mail) que o webhook
// cakto-webhook sabe de quem é o pagamento e ativa o plano.
// O mapa completo produto+preço → plano vive em public.cakto_offers
// (migração 31); aqui ficam só os links que o navegador usa.
import type { BillingInterval, PaidPlanId } from './catalog';

export const CAKTO_CHECKOUT_URLS: Record<PaidPlanId, Record<BillingInterval, string>> = {
  essencial: {
    monthly: 'https://pay.cakto.com.br/neruuae_1448922',
    quarterly: 'https://pay.cakto.com.br/jngaoic',
    yearly: 'https://pay.cakto.com.br/3knke7i',
  },
  pro: {
    monthly: 'https://pay.cakto.com.br/37nxbrv_1448948',
    quarterly: 'https://pay.cakto.com.br/3uppgww',
    yearly: 'https://pay.cakto.com.br/s8syx2y',
  },
  premium: {
    monthly: 'https://pay.cakto.com.br/3638uht_1448967',
    quarterly: 'https://pay.cakto.com.br/355rr6d',
    yearly: 'https://pay.cakto.com.br/j67umgq',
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
