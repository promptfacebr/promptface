// PromptFace — send-welcome-email (boas-vindas, 11/12/2026).
//
// Disparada pelo front no primeiro login de uma conta nova (perfil sem
// welcome_email_sent_at). A função:
//   1. Identifica o usuário pelo JWT da sessão (verify_jwt ligado —
//      ninguém chama esta função para mandar e-mail para terceiros).
//   2. Reivindica o envio de forma atômica: update em public.users
//      marcando welcome_email_sent_at apenas se ainda estiver NULL.
//      Se outra chamada já marcou, devolve alreadySent sem enviar.
//   3. Envia o e-mail de boas-vindas pelo Resend para o e-mail da
//      própria conta. Se o Resend falhar, desfaz a marca para a
//      próxima sessão tentar de novo.
//
// Segredo necessário: RESEND_API_KEY (já salvo nos Edge Function
// Secrets). Remetente: PromptFace <noreply@promptface.com.br>.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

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

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildWelcomeEmail(firstName: string): { subject: string; html: string; text: string } {
  const greeting = firstName ? `Olá, ${firstName}!` : 'Olá!';
  const subject = 'Bem-vindo(a) ao PromptFace 📸';
  const text = [
    greeting,
    '',
    'Sua conta no PromptFace está pronta. Agora você tem acesso à biblioteca de prompts prontos para criar fotografias incrivelmente realistas com a sua foto de referência.',
    '',
    'Para começar:',
    '1. Explore a biblioteca em https://www.promptface.com.br/prompts',
    '2. Abra um prompt, copie em português ou inglês e cole na sua IA de imagens favorita junto com a sua foto.',
    '3. Favorite os que mais gostar para achar depois no seu espaço.',
    '',
    'Sua imaginação. Seu rosto. Infinitas possibilidades.',
    '',
    'Equipe PromptFace',
    'https://www.promptface.com.br',
  ].join('\n');
  const html = `<!doctype html>
<html lang="pt-BR">
  <body style="margin:0;padding:0;background:#0B0B10;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0B0B10;padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#14141C;border:1px solid rgba(255,255,255,0.08);border-radius:16px;padding:32px;">
          <tr><td style="color:#FFFFFF;font-size:22px;font-weight:bold;padding-bottom:8px;">Prompt<span style="color:#A855F7;">Face</span></td></tr>
          <tr><td style="color:#FFFFFF;font-size:18px;font-weight:bold;padding:12px 0 8px;">${escapeHtml(greeting)}</td></tr>
          <tr><td style="color:#A1A1AA;font-size:15px;line-height:1.6;padding-bottom:16px;">
            Sua conta está pronta. Agora você tem acesso à biblioteca de prompts prontos para criar fotografias incrivelmente realistas com a sua foto de referência.
          </td></tr>
          <tr><td style="color:#A1A1AA;font-size:15px;line-height:1.7;padding-bottom:24px;">
            <strong style="color:#FFFFFF;">Para começar:</strong><br/>
            1. Explore a biblioteca de prompts.<br/>
            2. Abra um prompt, copie em português ou inglês e cole na sua IA de imagens favorita junto com a sua foto.<br/>
            3. Favorite os que mais gostar para achar depois no seu espaço.
          </td></tr>
          <tr><td align="center" style="padding-bottom:24px;">
            <a href="https://www.promptface.com.br/prompts" style="display:inline-block;background:#7C3AED;color:#FFFFFF;text-decoration:none;font-weight:bold;font-size:15px;padding:14px 28px;border-radius:12px;">Explorar os prompts</a>
          </td></tr>
          <tr><td style="color:#A1A1AA;font-size:14px;line-height:1.6;">
            Sua imaginação. Seu rosto. Infinitas possibilidades.<br/><br/>
            Equipe PromptFace
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
  return { subject, html, text };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const resendKey = Deno.env.get('RESEND_API_KEY')?.trim();
    const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim();
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')?.trim();
    if (!resendKey || !supabaseUrl || !serviceRoleKey || !anonKey) {
      return jsonResponse({ error: 'Configuração de e-mail incompleta.' }, 500);
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    const authUser = authData?.user;
    if (authError || !authUser?.email) {
      return jsonResponse({ error: 'Sessão inválida.' }, 401);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);

    // Reivindica o envio: só uma chamada marca a coluna.
    const { data: claimed, error: claimError } = await admin
      .from('users')
      .update({ welcome_email_sent_at: new Date().toISOString() })
      .eq('auth_user_id', authUser.id)
      .is('welcome_email_sent_at', null)
      .select('id, name, email');
    if (claimError) {
      console.error('welcome claim failed', claimError.message);
      return jsonResponse({ error: 'Não foi possível registrar o envio.' }, 500);
    }
    if (!claimed || claimed.length === 0) {
      return jsonResponse({ ok: true, sent: false, alreadySent: true });
    }

    const profile = claimed[0] as { id: string; name: string | null; email: string | null };
    const to = (profile.email ?? authUser.email).trim();
    const firstName = (profile.name ?? '').trim().split(/\s+/)[0] ?? '';
    const email = buildWelcomeEmail(firstName);

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'PromptFace <noreply@promptface.com.br>',
        to: [to],
        subject: email.subject,
        html: email.html,
        text: email.text,
      }),
    });

    if (!resendRes.ok) {
      console.error('welcome resend failed', resendRes.status);
      // Desfaz a marca para a próxima sessão tentar de novo.
      await admin
        .from('users')
        .update({ welcome_email_sent_at: null })
        .eq('id', profile.id);
      return jsonResponse({ error: 'Falha ao enviar o e-mail de boas-vindas.' }, 502);
    }

    return jsonResponse({ ok: true, sent: true });
  } catch (err) {
    console.error('welcome unexpected', err instanceof Error ? err.message : 'unknown');
    return jsonResponse({ error: 'Erro inesperado.' }, 500);
  }
});
