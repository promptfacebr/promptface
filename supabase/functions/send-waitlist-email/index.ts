// PromptFace — send-waitlist-email (fase do Resend).
//
// Envia os 2 e-mails da fila via Resend (templates em email.ts):
//   - kind=joined:  "Você entrou na fila" (link pessoal do painel)
//   - kind=invited: "Sua vaga abriu" (link novo + prazo de 48h)
//
// Segredo necessário: RESEND_API_KEY (Edge Function Secrets, já salvo).
// Remetente: PromptFace <noreply@promptface.com.br> (domínio verificado).
//
// Segurança / anti-abuso e anti-duplicata:
// - O token do painel NUNCA é aceito no escuro: a função confere, com
//   service_role, se o hash sha256 do token bate com a linha da fila
//   daquele e-mail. Sem o token certo, nada é enviado — então ninguém
//   usa esta função para disparar e-mail para terceiros.
// - A função NUNCA lê a tabela waitlist direto: a leitura e o carimbo
//   de envio passam pelos RPCs security definer get_waitlist_email_row
//   e mark_waitlist_email_sent (migração 20). A leitura direta com a
//   chave de servidor devolvia "permission denied for table waitlist"
//   (logs de 30/11 ~07:52) mesmo com a linha existindo — os RPCs rodam
//   como dono da tabela e passam pelo RLS, como o resto da fila.
// - A leitura tenta 3 vezes com pausa e, se não achar, registra e-mail +
//   feature + kind no log para diagnóstico.
// - kind=invited só admin (mesma verificação de describe-scene: JWT da
//   sessão + RPC is_admin()).
// - Cada tipo só é enviado UMA vez por linha: a função só envia se o
//   carimbo (joined_email_sent_at / invited_email_sent_at) estiver vazio
//   e o marca logo após o envio bem-sucedido. Reenvio devolve
//   { ok: true, sent: false, alreadySent: true } sem mandar de novo.
// - A chave do Resend e o token nunca vão para log nem para a resposta.
//
// O envio é disparado pelo site: após o join (frontend, com o token que
// só vem na criação) e após a liberação do lote pelo admin (com o token
// novo rotacionado na migração 19). Se o envio falhar, a fila não é
// afetada — o link continua na tela e o admin vê a falha no painel.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  EMAIL_FROM,
  buildInvitedEmail,
  buildJoinedEmail,
  isSafePanelToken,
  isValidWaitlistEmail,
  type InvitedEmailInput,
  type JoinedEmailInput,
  type WaitlistEmailKind,
} from './email.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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

function asNumberOrNull(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.floor(n) : null;
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const resendKey = Deno.env.get('RESEND_API_KEY')?.trim();
    if (!resendKey) return jsonResponse({ error: 'RESEND_API_KEY não configurada.' }, 500);
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    if (!supabaseUrl || !serviceKey) {
      return jsonResponse({ error: 'Supabase não configurado na função.' }, 500);
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const kind = body.kind as WaitlistEmailKind | undefined;
    if (kind !== 'joined' && kind !== 'invited') {
      return jsonResponse({ error: 'kind inválido (joined ou invited).' }, 400);
    }
    const email = asText(body.email).toLowerCase();
    const token = asText(body.token);
    const featureRaw = asText(body.feature);
    const feature =
      featureRaw === 'generation' || featureRaw === 'payments' ? featureRaw : 'general';
    if (!isValidWaitlistEmail(email)) {
      return jsonResponse({ error: 'E-mail inválido.' }, 400);
    }
    if (!isSafePanelToken(token)) {
      return jsonResponse({ error: 'Token do painel inválido.' }, 400);
    }

    // kind=invited só admin (mesmo padrão de describe-scene).
    if (kind === 'invited') {
      const authHeader = req.headers.get('Authorization');
      if (!authHeader) return jsonResponse({ error: 'Não autenticado.' }, 401);
      const authClient = createClient(
        supabaseUrl,
        Deno.env.get('SUPABASE_ANON_KEY')!,
        { global: { headers: { Authorization: authHeader } } }
      );
      const { data: isAdmin, error: adminError } = await authClient.rpc('is_admin');
      if (adminError || isAdmin !== true) {
        return jsonResponse({ error: 'Só admin pode enviar o e-mail de liberação.' }, 403);
      }
    }

    const admin = createClient(supabaseUrl, serviceKey);
    // O hash do token é a credencial: o RPC só devolve a linha quando ele
    // bate com o guardado (sem o token certo, nada é devolvido).
    const tokenHash = await sha256Hex(token);
    type WaitlistRow = {
      email: string;
      feature: string;
      status: string;
      joined_email_sent_at: string | null;
      invited_email_sent_at: string | null;
    };
    // A linha acabou de ser criada pelo cadastro: tenta algumas vezes com
    // pausa antes de desistir (a gravação pode ainda não estar visível
    // quando o site chama a função em segundo plano).
    let row: WaitlistRow | null = null;
    for (let attempt = 0; attempt < 3 && !row; attempt++) {
      const { data, error: lookupError } = await admin.rpc('get_waitlist_email_row', {
        p_email: email,
        p_feature: feature,
        p_token_hash: tokenHash,
      });
      const rows = (Array.isArray(data) ? data : data ? [data] : []) as WaitlistRow[];
      if (rows.length > 0) {
        row = rows[0];
      } else {
        if (lookupError) {
          console.error('send-waitlist-email lookup error', kind, lookupError.message);
        }
        if (attempt < 2) await new Promise((r) => setTimeout(r, 400));
      }
    }
    if (!row) {
      console.error('send-waitlist-email cadastro não encontrado', { email, feature, kind });
      return jsonResponse({ error: 'Cadastro não encontrado na lista de espera.' }, 404);
    }
    if (kind === 'invited' && row.status !== 'invited') {
      return jsonResponse({ error: 'A vaga deste e-mail ainda não foi liberada.' }, 409);
    }
    const sentColumn =
      kind === 'joined' ? 'joined_email_sent_at' : 'invited_email_sent_at';
    if (row[sentColumn]) {
      // Idempotente: já enviado antes, não manda de novo.
      return jsonResponse({ ok: true, sent: false, alreadySent: true });
    }

    const referralsCount = asNumberOrNull(body.referralsCount) ?? 0;
    const referralCode = asText(body.referralCode);
    // Link do grupo de WhatsApp (só no e-mail 1): lido via RPC security
    // definer (mesmo padrão da leitura da fila). Se a RPC falhar ou não
    // houver link salvo, o e-mail sai sem a seção do grupo.
    let whatsappGroupUrl: string | null = null;
    if (kind === 'joined') {
      const { data: groupUrl } = await admin.rpc('get_whatsapp_group_link');
      if (typeof groupUrl === 'string' && groupUrl.startsWith('https://chat.whatsapp.com/')) {
        whatsappGroupUrl = groupUrl;
      }
    }
    const built =
      kind === 'joined'
        ? buildJoinedEmail({
            email,
            token,
            queuePosition: asNumberOrNull(body.queuePosition),
            referralCode,
            referralsCount,
            whatsappGroupUrl,
          } as JoinedEmailInput)
        : buildInvitedEmail({
            email,
            token,
            referralCode,
            referralsCount,
            inviteExpiresAt: asText(body.inviteExpiresAt) || null,
          } as InvitedEmailInput);

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: EMAIL_FROM,
        to: [email],
        subject: built.subject,
        html: built.html,
        text: built.text,
      }),
    });
    if (!resendRes.ok) {
      const detail = await resendRes.text().catch(() => '');
      console.error('send-waitlist-email resend error', kind, resendRes.status, detail.slice(0, 300));
      return jsonResponse({ error: 'Não foi possível enviar o e-mail agora.' }, 502);
    }

    // Marca o envio via RPC (só se o carimbo ainda estiver vazio — protege
    // contra corrida). Se a marcação falhar, o e-mail já foi enviado; o
    // log registra para não passar batido.
    const { error: markError } = await admin.rpc('mark_waitlist_email_sent', {
      p_email: email,
      p_feature: row.feature,
      p_kind: kind,
    });
    if (markError) {
      console.error('send-waitlist-email mark error', kind, markError.message);
    }

    return jsonResponse({ ok: true, sent: true });
  } catch (err) {
    console.error('send-waitlist-email error', err instanceof Error ? err.message : 'erro');
    return jsonResponse({ error: 'Não foi possível enviar o e-mail agora.' }, 500);
  }
});
