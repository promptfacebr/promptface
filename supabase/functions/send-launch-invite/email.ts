// PromptFace — convite de lançamento para a lista do PromptShop.
//
// E-mail ÚNICO de convite para quem se cadastrou no PromptShop (site
// antigo, que será desativado). NÃO importa ninguém para a fila: quem
// quiser entra pela /lista-de-espera pelo link com UTM (origem medida
// no /admin como email · lista-antiga · lancamento-dezembro).
//
// Módulo PURO (sem Deno, sem fetch, sem segredos): pode ser importado
// pelos testes do repo (node:test) e pela Edge Function. A Edge Function
// (index.ts) é a única que fala com a API do Resend.
//
// Layout igual ao dos e-mails da fila (email.ts de send-waitlist-email):
// tabela, largura máxima 600px, coluna única, botão grande (48px),
// estilos inline, marca PromptFace (preto/grafite + roxo/violeta), sem
// imagem externa obrigatória. Cada e-mail sai com versão em texto
// simples junto.

export const SITE_ORIGIN = 'https://promptface.com.br';
export const EMAIL_FROM = 'PromptFace <noreply@promptface.com.br>';
export const LAUNCH_INVITE_URL =
  'https://promptface.com.br/?utm_source=email&utm_medium=lista-antiga&utm_campaign=lancamento-dezembro';
/** Logo oficial (lockup P + PromptFace, fundo transparente) no bucket site-images. */
export const LOGO_URL =
  'https://fbpgsastfracksfvunpd.supabase.co/storage/v1/object/public/site-images/logo-promptface-lockup.png';

export interface LaunchInviteInput {
  email: string;
}

export interface BuiltLaunchInviteEmail {
  subject: string;
  html: string;
  text: string;
}

export function isValidInviteEmail(email: unknown): email is string {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Primeiro nome derivado do e-mail ("ana.souza@..." → "Ana").
 * Só vale se for alfabético e com 2+ letras; senão devolve null e o
 * cumprimento fica neutro ("Olá!"). Nunca inventa nome.
 */
export function firstNameFromEmail(email: string): string | null {
  const local = email.split('@')[0] ?? '';
  const first = local.split(/[._\-+]+/)[0] ?? '';
  if (!/^[A-Za-zÀ-ÖØ-öø-ÿ]{2,}$/.test(first)) return null;
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}

function layout(opts: {
  preheader: string;
  title: string;
  greeting: string;
  bodyHtml: string;
  buttonLabel: string;
  buttonUrl: string;
  footerNote: string;
}): string {
  const { preheader, title, greeting, bodyHtml, buttonLabel, buttonUrl, footerNote } = opts;
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light dark" />
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#0B0B10;font-family:Arial,Helvetica,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#0B0B10;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#17171F;border:1px solid #2A2A33;border-radius:16px;overflow:hidden;">
<tr><td style="height:4px;background:linear-gradient(90deg,#A855F7,#EC4899);font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding:28px 24px 8px 24px;">
<img src="${LOGO_URL}" alt="PromptFace" width="240" style="display:block;width:240px;max-width:70%;height:auto;border:0;" />
<p style="margin:12px 0 0 0;font-size:12px;color:#A1A1AA;letter-spacing:2px;text-transform:uppercase;">Sua imaginação. Seu rosto.</p>
</td></tr>
<tr><td style="padding:16px 24px 8px 24px;">
<h1 style="margin:0;font-size:24px;line-height:1.3;color:#FFFFFF;">${escapeHtml(title)}</h1>
<p style="margin:16px 0 0 0;font-size:16px;line-height:1.6;color:#E4E4E7;">${escapeHtml(greeting)}</p>
${bodyHtml}
</td></tr>
<tr><td align="center" style="padding:20px 24px 8px 24px;">
<a href="${escapeHtml(buttonUrl)}" style="display:inline-block;background:linear-gradient(90deg,#A855F7,#EC4899);color:#FFFFFF;text-decoration:none;font-size:16px;font-weight:bold;padding:16px 32px;border-radius:12px;min-width:220px;text-align:center;">${escapeHtml(buttonLabel)}</a>
<p style="margin:12px 0 0 0;font-size:13px;line-height:1.5;color:#A1A1AA;word-break:break-all;">Se o botão não abrir, copie e cole este link no navegador:<br /><a href="${escapeHtml(buttonUrl)}" style="color:#C084FC;">${escapeHtml(buttonUrl)}</a></p>
</td></tr>
<tr><td style="padding:16px 24px 28px 24px;">
<p style="margin:0;font-size:12px;line-height:1.6;color:#71717A;">${escapeHtml(footerNote)}</p>
<p style="margin:12px 0 0 0;font-size:12px;line-height:1.6;color:#71717A;">PromptFace · promptface.com.br<br />Você recebeu este e-mail porque se cadastrou no PromptShop.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

export function buildLaunchInviteEmail(input: LaunchInviteInput): BuiltLaunchInviteEmail {
  const email = input.email.trim().toLowerCase();
  if (!isValidInviteEmail(email)) throw new Error('E-mail inválido.');
  const firstName = firstNameFromEmail(email);
  const greeting = firstName ? `Olá, ${firstName}!` : 'Olá!';

  const bodyHtml = `
<p style="margin:16px 0 0 0;font-size:16px;line-height:1.6;color:#E4E4E7;">Você se cadastrou no <strong style="color:#FFFFFF;">PromptShop</strong> para receber novidades sobre prompts e inteligência artificial. O PromptShop será desativado — mas a novidade é boa: o projeto cresceu e virou um <strong style="color:#FFFFFF;">novo lançamento</strong>, o <strong style="color:#FFFFFF;">PromptFace</strong>.</p>
<p style="margin:16px 0 0 0;font-size:16px;line-height:1.6;color:#E4E4E7;">Agora temos a <strong style="color:#FFFFFF;">nossa própria IA que cria fotografias super realistas com o seu rosto</strong> — você em qualquer lugar, situação ou estilo, sem estúdio e sem fotógrafo. É só enviar uma foto sua e soltar a imaginação.</p>
<p style="margin:16px 0 0 0;font-size:16px;line-height:1.6;color:#E4E4E7;">A lista de espera do lançamento já está aberta. Entrando agora, você garante:</p>
<ul style="margin:12px 0 0 0;padding-left:20px;font-size:15px;line-height:1.8;color:#E4E4E7;">
<li><strong style="color:#FFFFFF;">10 créditos grátis</strong> quando sua vaga abrir (1 foto grátis)</li>
<li><strong style="color:#FFFFFF;">Acesso antecipado</strong> na 1ª onda de lançamento</li>
<li><strong style="color:#FFFFFF;">Cenários novos todos os dias</strong></li>
</ul>
<p style="margin:16px 0 0 0;font-size:15px;line-height:1.6;color:#E4E4E7;">As vagas são liberadas por ondas — quem entra primeiro, entra primeiro.</p>`;

  const text = `${greeting}

Você se cadastrou no PromptShop para receber novidades sobre prompts e inteligência artificial. O PromptShop será desativado — mas a novidade é boa: o projeto cresceu e virou um novo lançamento, o PromptFace.

Agora temos a nossa própria IA que cria fotografias super realistas com o seu rosto — você em qualquer lugar, situação ou estilo, sem estúdio e sem fotógrafo. É só enviar uma foto sua e soltar a imaginação.

A lista de espera do lançamento já está aberta. Entrando agora, você garante:
- 10 créditos grátis quando sua vaga abrir (1 foto grátis)
- Acesso antecipado na 1ª onda de lançamento
- Cenários novos todos os dias

As vagas são liberadas por ondas — quem entra primeiro, entra primeiro.

Garanta sua vaga:
${LAUNCH_INVITE_URL}

PromptFace · promptface.com.br
Você recebeu este e-mail porque se cadastrou no PromptShop. Se não quiser mais receber e-mails do PromptFace, responda este e-mail com REMOVER.`;

  return {
    subject: 'Novo lançamento: PromptFace — fotos super realistas com o seu rosto',
    html: layout({
      preheader: 'O PromptShop será desativado — conheça o novo lançamento.',
      title: 'O PromptShop virou PromptFace 🚀',
      greeting,
      bodyHtml,
      buttonLabel: 'Garantir minha vaga',
      buttonUrl: LAUNCH_INVITE_URL,
      footerNote:
        'Você recebeu este e-mail porque se cadastrou no PromptShop. O PromptShop será desativado. Se não quiser mais receber e-mails do PromptFace, responda este e-mail com REMOVER.',
    }),
    text,
  };
}
