// cakto-webhook — recebe os avisos de pagamento da Cakto e mantém o
// plano do usuário em dia (ativar, renovar, cancelar, reembolsar).
//
// Segurança: valida a assinatura HMAC-SHA256 da Cakto
// (headers X-Cakto-Timestamp + X-Cakto-Signature "v1=<hmac>" sobre
// "{timestamp}.{corpo cru}", chave = secret do webhook). Sem assinatura
// válida, nada é processado. O secret vive no segredo
// CAKTO_WEBHOOK_SECRET das Edge Functions — nunca no código nem no chat.
//
// Identificação do usuário: o link de checkout leva ?sck=<users.id>;
// o sck volta no payload. Sem sck válido, casa pelo e-mail do comprador.
// Pagamento que não casa com nenhuma conta fica em public.payments com
// user_id NULL para conciliação manual — nunca se perde.
//
// Idempotência: public.payments tem índice único
// (provider, provider_order_id, provider_event); aviso repetido da
// Cakto (retentativa) responde 200 sem creditar de novo.
//
// Mapa produto+preço → plano/período: public.cakto_offers (migração 31).
// Segredos: CAKTO_WEBHOOK_SECRET (+ SUPABASE_URL e
// SUPABASE_SERVICE_ROLE_KEY, automáticos nas Edge Functions).
// Deploy: verify_jwt DESLIGADO (a Cakto não manda JWT do Supabase;
// quem autentica a chamada é a assinatura HMAC).

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const TIMESTAMP_TOLERANCE_SECONDS = 600;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(message)
  );
  return [...new Uint8Array(signature)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function isValidDelivery(
  req: Request,
  rawBody: string,
  parsed: Record<string, unknown>,
  secret: string
): Promise<boolean> {
  const timestamp = req.headers.get('x-cakto-timestamp') ?? '';
  const signature = req.headers.get('x-cakto-signature') ?? '';
  if (timestamp && signature) {
    const ts = Number(timestamp);
    if (Number.isFinite(ts) && Math.abs(Date.now() / 1000 - ts) <= TIMESTAMP_TOLERANCE_SECONDS) {
      const received = (signature.startsWith('v1=') ? signature.slice(3) : signature).toLowerCase();
      // A documentação não mostra a fórmula exata do conteúdo assinado;
      // aceita as duas formas plausíveis (timestamp.corpo e só corpo).
      const candidates = [
        await hmacSha256Hex(secret, `${timestamp}.${rawBody}`),
        await hmacSha256Hex(secret, rawBody),
      ];
      if (candidates.some((expected) => timingSafeEqual(received, expected))) {
        return true;
      }
    }
  }
  // Fallback documentado: campo secret no corpo.
  return timingSafeEqual(asText(parsed.secret), secret);
}

function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  result.setMonth(result.getMonth() + months);
  return result;
}

serve(async (req: Request) => {
  if (req.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);

  const secret = (Deno.env.get('CAKTO_WEBHOOK_SECRET') ?? '').trim();
  if (!secret) return jsonResponse({ error: 'webhook_secret_not_configured' }, 500);

  const rawBody = await req.text();
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }

  if (!(await isValidDelivery(req, rawBody, parsed, secret))) {
    // Diagnóstico sem vazar segredo: só presença/tamanhos.
    console.log('cakto-webhook invalid_signature', {
      hasTimestamp: Boolean(req.headers.get('x-cakto-timestamp')),
      timestamp: req.headers.get('x-cakto-timestamp'),
      hasSignature: Boolean(req.headers.get('x-cakto-signature')),
      signatureLength: (req.headers.get('x-cakto-signature') ?? '').length,
      bodySecretLength: asText(parsed.secret).length,
      envSecretLength: secret.length,
      event: asText(parsed.event),
      dataIsArray: Array.isArray(parsed.data),
    });
    return jsonResponse({ error: 'invalid_signature' }, 401);
  }

  const event = asText(parsed.event);
  // Webhook V2 (criado pelo painel) manda data como lista de pedidos da
  // mesma cobrança; V1 manda o objeto. Vale o item principal.
  const rawData = parsed.data;
  const data = (
    Array.isArray(rawData)
      ? rawData.find(
          (item) =>
            item !== null &&
            typeof item === 'object' &&
            (item as Record<string, unknown>).offer_type === 'main'
        ) ??
        rawData[0] ??
        {}
      : rawData ?? {}
  ) as Record<string, unknown>;

  // Abandono de checkout não tem pedido nem pagamento: só confirma.
  if (!event || event === 'checkout_abandonment') {
    return jsonResponse({ ok: true, ignored: event || 'empty' });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );

  const product = (data.product ?? {}) as Record<string, unknown>;
  const offer = (data.offer ?? {}) as Record<string, unknown>;
  const customer = (data.customer ?? {}) as Record<string, unknown>;
  const subscription = (data.subscription ?? {}) as Record<string, unknown>;

  const productId = asText(product.id);
  const amount = asNumber(data.amount) ?? asNumber(offer.price) ?? 0;
  const orderId = asText(data.id);
  const customerEmail = asText(customer.email).toLowerCase();
  const subscriptionId = asText(subscription.id) || null;
  const customerId = asText(customer.id) || null;
  const method = asText(data.paymentMethod) || 'cakto';

  // Mapa produto+preço → plano/período (migração 31).
  const { data: offers } = await supabase
    .from('cakto_offers')
    .select('plan_id, billing_interval, months, price_brl')
    .eq('product_id', productId);
  const offerRow = (offers ?? []).find(
    (row) => Math.abs(Number(row.price_brl) - amount) < 0.01
  );
  if (!offerRow) {
    // Produto que não é dos planos novos: confirma e ignora.
    return jsonResponse({ ok: true, ignored: 'unknown_product', productId });
  }

  // Usuário: sck do link de checkout primeiro, e-mail depois.
  let user: Record<string, unknown> | null = null;
  const sck = asText(data.sck);
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sck)) {
    const { data: byId } = await supabase
      .from('users')
      .select('id, plan_id, plan_expires_at, role')
      .eq('id', sck)
      .maybeSingle();
    user = byId;
  }
  if (!user && customerEmail) {
    const { data: byEmail } = await supabase
      .from('users')
      .select('id, plan_id, plan_expires_at, role')
      .eq('email', customerEmail)
      .maybeSingle();
    user = byEmail;
  }

  const statusByEvent: Record<string, string> = {
    purchase_approved: 'paid',
    subscription_created: 'paid',
    subscription_renewed: 'paid',
    subscription_late_recovered: 'paid',
    subscription_resumed: 'paid',
    pix_gerado: 'pending',
    boleto_gerado: 'pending',
    picpay_gerado: 'pending',
    purchase_refused: 'refused',
    subscription_renewal_refused: 'refused',
    refund: 'refunded',
    chargeback: 'chargedback',
    subscription_canceled: 'canceled',
    subscription_late: 'pending',
    subscription_paused: 'pending',
  };
  const paymentStatus = statusByEvent[event] ?? 'pending';

  // Registro idempotente do pagamento.
  const { error: paymentError } = await supabase.from('payments').insert({
    id: crypto.randomUUID(),
    user_id: user?.id ?? null,
    plan_id: offerRow.plan_id,
    amount_brl: amount,
    status: paymentStatus,
    method,
    provider: 'cakto',
    provider_order_id: orderId || null,
    provider_event: event,
    provider_subscription_id: subscriptionId,
    customer_email: customerEmail || null,
  });
  if (paymentError) {
    // 23505 = unique_violation: aviso repetido, já processado.
    if (paymentError.code === '23505') {
      return { status: 200, body: { ok: true, duplicate: true, event } };
    }
    console.error('cakto-webhook payments insert', paymentError);
    return { status: 500, body: { error: 'payment_record_failed' } };
  }

  if (!user) {
    // Sem conta casada: pagamento registrado p/ conciliação manual.
    return jsonResponse({ ok: true, unmatched: true, event });
  }

  const userId = String(user.id);
  const now = new Date();
  const paidAt = asText(data.paidAt) ? new Date(asText(data.paidAt)) : now;
  const currentExpiry = user.plan_expires_at
    ? new Date(String(user.plan_expires_at))
    : null;

  const activate = async () => {
    const base =
      currentExpiry && currentExpiry > now && user?.plan_id === offerRow.plan_id
        ? currentExpiry
        : paidAt;
    const expiresAt = addMonths(base, Number(offerRow.months));
    await supabase
      .from('users')
      .update({
        plan_id: offerRow.plan_id,
        billing_interval: offerRow.billing_interval,
        subscription_status: 'active',
        plan_expires_at: expiresAt.toISOString(),
        current_period_end: expiresAt.toISOString(),
        cakto_customer_id: customerId,
        cakto_subscription_id: subscriptionId,
      })
      .eq('id', userId);
    // Bônus de convite da 1ª assinatura (+30/+10, uma vez só).
    await supabase.rpc('grant_invite_subscription_bonus', {
      p_invited_user_id: userId,
    });
  };

  switch (event) {
    case 'purchase_approved':
    case 'subscription_renewed':
    case 'subscription_late_recovered':
    case 'subscription_resumed':
      await activate();
      break;
    case 'subscription_created':
      if (asText(data.status) === 'paid') await activate();
      break;
    case 'subscription_canceled':
      // Mantém o plano até o vencimento já pago; o cron rebaixa depois.
      await supabase
        .from('users')
        .update({ subscription_status: 'canceled' })
        .eq('id', userId);
      break;
    case 'subscription_renewal_refused':
    case 'subscription_late':
    case 'subscription_paused':
      await supabase
        .from('users')
        .update({ subscription_status: 'past_due' })
        .eq('id', userId);
      break;
    case 'refund':
    case 'chargeback':
      if (user.role !== 'admin') {
        await supabase
          .from('users')
          .update({
            plan_id: 'free_trial',
            subscription_status: 'inactive',
            plan_expires_at: null,
            current_period_end: null,
          })
          .eq('id', userId);
      }
      break;
    default:
      // pix_gerado, purchase_refused etc.: só o registro do pagamento.
      break;
  }

  return { status: 200, body: { ok: true, event, plan: offerRow.plan_id } };
}
