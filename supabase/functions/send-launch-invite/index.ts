// PromptFace — send-launch-invite (convite de lançamento p/ lista PromptShop).
//
// Ações (body JSON):
//   - { action: 'test', to: '<e-mail da JR>' }: envia 1 e-mail de teste.
//     Só aceita os 2 e-mails dela (pablogomeshaddad@hotmail.com e
//     pablogomeshaddadjr@gmail.com) — nunca dispara para terceiros.
//   - { action: 'send-batch', limit?: 100 }: envia o próximo lote de
//     destinatários ainda não enviados da tabela launch_invite_recipients
//     (migração 27), carimba sent_at após cada envio bem-sucedido e
//     respeita o teto de 100 envios/dia do Resend grátis.
//   - { action: 'status' }: devolve total, enviados, enviados hoje e
//     restantes, sem listar e-mails.
//
// Segurança: TODAS as ações exigem o cabeçalho x-launch-invite-key com
// o segredo LAUNCH_INVITE_KEY (Edge Function Secrets, fora do repo).
// Sem ele, nada é enviado — a URL da função é pública e o anon key
// também. A chave do Resend nunca vai para log nem para a resposta.
//
// Idempotência: só envia para quem ainda não tem sent_at; se a função
// cair no meio do lote (timeout), a próxima chamada continua de onde
// parou. Em 429 do Resend, o lote para sem marcar os restantes.
//
// Segredos necessários: RESEND_API_KEY (já salvo) e LAUNCH_INVITE_KEY.
// Remetente: PromptFace <noreply@promptface.com.br> (domínio verificado).

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  EMAIL_FROM,
  buildLaunchInviteEmail,
  isValidInviteEmail,
} from './email.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-launch-invite-key',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

// E-mails da JR: os únicos que podem receber o teste.
const TEST_ALLOWLIST = new Set([
  'pablogomeshaddad@hotmail.com',
  'pablogomeshaddadjr@gmail.com',
]);

const DAILY_LIMIT = 100;
const SEND_DELAY_MS = 400;

async function sendViaResend(
  resendKey: string,
  to: string,
): Promise<{ ok: boolean; rateLimited: boolean; detail: string }> {
  const built = buildLaunchInviteEmail({ email: to });
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: EMAIL_FROM,
      to: [to],
      subject: built.subject,
      html: built.html,
      text: built.text,
    }),
  });
  if (res.ok) return { ok: true, rateLimited: false, detail: '' };
  const detail = (await res.text().catch(() => '')).slice(0, 200);
  return { ok: false, rateLimited: res.status === 429, detail };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const launchKey = Deno.env.get('LAUNCH_INVITE_KEY')?.trim();
    if (!launchKey) {
      return jsonResponse({ error: 'LAUNCH_INVITE_KEY não configurada.' }, 500);
    }
    if (req.headers.get('x-launch-invite-key') !== launchKey) {
      return jsonResponse({ error: 'Não autorizado.' }, 401);
    }
    const resendKey = Deno.env.get('RESEND_API_KEY')?.trim();
    if (!resendKey) return jsonResponse({ error: 'RESEND_API_KEY não configurada.' }, 500);
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    if (!supabaseUrl || !serviceKey) {
      return jsonResponse({ error: 'Supabase não configurado na função.' }, 500);
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = asText(body.action) || 'send-batch';
    const admin = createClient(supabaseUrl, serviceKey);

    if (action === 'test') {
      const to = asText(body.to).toLowerCase();
      if (!isValidInviteEmail(to) || !TEST_ALLOWLIST.has(to)) {
        return jsonResponse({ error: 'Teste só para o e-mail da JR.' }, 400);
      }
      const result = await sendViaResend(resendKey, to);
      if (!result.ok) {
        console.error('send-launch-invite test resend error', result.detail.slice(0, 100));
        return jsonResponse({ error: 'Não foi possível enviar o teste agora.' }, 502);
      }
      return jsonResponse({ ok: true, sent: true, to });
    }

    if (action === 'status') {
      const { data: remaining } = await admin.rpc('count_launch_invite_remaining');
      const { data: sentToday } = await admin.rpc('count_launch_invite_sent_today');
      const { count: total } = await admin
        .from('launch_invite_recipients')
        .select('email', { count: 'exact', head: true });
      return jsonResponse({
        ok: true,
        total: total ?? 0,
        remaining: typeof remaining === 'number' ? remaining : 0,
        sentToday: typeof sentToday === 'number' ? sentToday : 0,
        dailyLimit: DAILY_LIMIT,
      });
    }

    if (action !== 'send-batch') {
      return jsonResponse({ error: 'action inválida (test, send-batch ou status).' }, 400);
    }

    // Teto diário do Resend grátis: 100/dia. A função mesma trava — mesmo
    // que alguém chame o lote 2x no mesmo dia, não passa de 100.
    const { data: sentToday } = await admin.rpc('count_launch_invite_sent_today');
    const sentTodayCount = typeof sentToday === 'number' ? sentToday : 0;
    if (sentTodayCount >= DAILY_LIMIT) {
      const { data: remaining } = await admin.rpc('count_launch_invite_remaining');
      return jsonResponse({
        ok: true,
        sent: 0,
        dailyCapReached: true,
        remaining: typeof remaining === 'number' ? remaining : 0,
      });
    }
    const limitRaw = typeof body.limit === 'number' ? Math.floor(body.limit) : DAILY_LIMIT;
    const limit = Math.max(1, Math.min(limitRaw, DAILY_LIMIT - sentTodayCount));

    const { data: batch, error: batchError } = await admin.rpc('get_launch_invite_batch', {
      p_limit: limit,
    });
    if (batchError) {
      console.error('send-launch-invite batch error', batchError.message);
      return jsonResponse({ error: 'Não foi possível ler o lote agora.' }, 500);
    }
    const emails = (Array.isArray(batch) ? batch : [])
      .map((row) => (row as { email?: string }).email)
      .filter((email): email is string => typeof email === 'string' && isValidInviteEmail(email));

    let sent = 0;
    let rateLimited = false;
    const failed: string[] = [];
    for (const email of emails) {
      const result = await sendViaResend(resendKey, email);
      if (result.ok) {
        const { error: markError } = await admin.rpc('mark_launch_invite_sent', {
          p_email: email,
        });
        if (markError) {
          console.error('send-launch-invite mark error', markError.message);
        }
        sent++;
      } else if (result.rateLimited) {
        // Limite do Resend: para o lote sem marcar os restantes.
        console.error('send-launch-invite rate limited pelo Resend');
        rateLimited = true;
        break;
      } else {
        console.error('send-launch-invite resend error', result.detail.slice(0, 100));
        failed.push(email);
      }
      await new Promise((r) => setTimeout(r, SEND_DELAY_MS));
    }

    const { data: remaining } = await admin.rpc('count_launch_invite_remaining');
    return jsonResponse({
      ok: true,
      sent,
      failed: failed.length,
      rateLimited,
      remaining: typeof remaining === 'number' ? remaining : 0,
    });
  } catch (err) {
    console.error('send-launch-invite error', err instanceof Error ? err.message : 'erro');
    return jsonResponse({ error: 'Não foi possível enviar agora.' }, 500);
  }
});
