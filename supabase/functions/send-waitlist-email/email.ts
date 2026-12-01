// PromptFace — templates dos 2 e-mails da fila (Resend).
//
// Módulo PURO (sem Deno, sem fetch, sem segredos): pode ser importado
// pelos testes do repo (node:test) e pela Edge Function. A Edge Function
// (index.ts) é a única que fala com a API do Resend.
//
// Regras de conteúdo (combinadas com a JR):
// - E-mail 1 ("entrou na fila"): posição na fila + link pessoal do painel
//   + link de convite com a escada (1 amigo → prioridade na 1ª onda,
//   3 amigos → +10 créditos, 5 amigos → +20 créditos).
// - E-mail 2 ("vaga abriu"): botão para criar a conta, prazo de 48h com
//   data/hora de expiração, bônus de indicações resgatado na ativação.
//   ATENÇÃO — o link do painel no e-mail 2 é um LINK NOVO: na liberação
//   o token antigo é rotacionado (migração 19) e o link anterior deixa
//   de valer. O texto do e-mail diz isso explicitamente.
// - Personalização: só usamos o primeiro nome quando dá para derivar
//   um nome seguro do e-mail; senão o cumprimento é só "Olá!". Nunca
//   inventamos nome.
// - Layout de e-mail responsivo: tabela, largura máxima 600px, coluna
//   única, botão grande (48px, toque de celular), estilos inline,
//   marca PromptFace (preto/grafite + roxo/violeta), sem imagem externa
//   obrigatória. Cada e-mail sai com versão em texto simples junto.

export const SITE_ORIGIN = 'https://promptface.com.br';
export const PANEL_PATH = '/minha-fila';
export const EMAIL_FROM = 'PromptFace <noreply@promptface.com.br>';

export type WaitlistEmailKind = 'joined' | 'invited';

export interface JoinedEmailInput {
  email: string;
  token: string;
  queuePosition: number | null;
  referralCode: string;
  referralsCount: number;
  /** Link de convite do grupo de WhatsApp da fila; sem ele, o e-mail sai sem a seção do grupo. */
  whatsappGroupUrl?: string | null;
}

export interface InvitedEmailInput {
  email: string;
  token: string;
  referralCode: string;
  referralsCount: number;
  inviteExpiresAt: string | null;
}

export interface BuiltWaitlistEmail {
  subject: string;
  html: string;
  text: string;
}

/** O token do painel tem 32 caracteres base64url (migração 18). */
export function isSafePanelToken(token: unknown): token is string {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(token);
}

export function isValidWaitlistEmail(email: unknown): email is string {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/** Só vale convite de grupo do WhatsApp — nunca wa.me nem outra URL. */
export function isWhatsappGroupUrl(url: unknown): url is string {
  return typeof url === 'string' && /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{10,}$/.test(url.trim());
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

export function buildPanelLink(token: string): string {
  if (!isSafePanelToken(token)) throw new Error('Token do painel inválido.');
  return `${SITE_ORIGIN}${PANEL_PATH}/${token}`;
}

export function buildReferralLink(referralCode: string): string {
  return `${SITE_ORIGIN}/convite/${encodeURIComponent(referralCode)}`;
}

/** Data/hora de expiração em pt-BR, horário de São Paulo. */
export function formatExpiryBr(inviteExpiresAt: string | null): string | null {
  if (!inviteExpiresAt) return null;
  const date = new Date(inviteExpiresAt);
  if (!Number.isFinite(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

/**
 * Bônus de indicação pago na ativação (espelha `activate_waitlist_signup`:
 * 3+ amigos → +10 créditos, 5+ → +20, uma única vez).
 */
export function waitlistEmailActivationBonus(referralsCount: number): number {
  const safe = Math.max(0, Math.floor(referralsCount || 0));
  if (safe >= 5) return 20;
  if (safe >= 3) return 10;
  return 0;
}

/**
 * Anti-duplicata (puro, testável): o e-mail de um tipo só pode ser
 * enviado se o carimbo daquele tipo ainda estiver vazio na linha da
 * fila. A Edge Function marca o carimbo depois de enviar.
 */
export function alreadySent(
  sentAt: string | null | undefined,
  _kind: WaitlistEmailKind
): boolean {
  return Boolean(sentAt);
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
<p style="margin:0;font-size:22px;font-weight:bold;color:#FFFFFF;letter-spacing:0.5px;">Prompt<span style="color:#A855F7;">Face</span></p>
<p style="margin:4px 0 0 0;font-size:12px;color:#A1A1AA;letter-spacing:2px;text-transform:uppercase;">Sua imaginação. Seu rosto.</p>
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
<p style="margin:12px 0 0 0;font-size:12px;line-height:1.6;color:#71717A;">PromptFace · promptface.com.br<br />Você recebeu este e-mail porque entrou na lista de espera do PromptFace.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

export function buildJoinedEmail(input: JoinedEmailInput): BuiltWaitlistEmail {
  const email = input.email.trim().toLowerCase();
  if (!isValidWaitlistEmail(email)) throw new Error('E-mail inválido.');
  const panelLink = buildPanelLink(input.token);
  const referralLink = buildReferralLink(input.referralCode);
  const firstName = firstNameFromEmail(email);
  const greeting = firstName ? `Olá, ${firstName}!` : 'Olá!';
  const position = input.queuePosition ?? null;
  const groupUrl = isWhatsappGroupUrl(input.whatsappGroupUrl) ? input.whatsappGroupUrl.trim() : null;

  const bodyHtml = `
<p style="margin:16px 0 0 0;font-size:16px;line-height:1.6;color:#E4E4E7;">Você entrou na lista de espera do PromptFace — sua vaga na 1ª onda está reservada para <strong style="color:#FFFFFF;">${escapeHtml(email)}</strong>.</p>
${position !== null ? `<p style="margin:16px 0 0 0;font-size:16px;line-height:1.6;color:#E4E4E7;">Sua posição atual na fila: <strong style="color:#FFFFFF;">#${position}</strong></p>` : ''}
<p style="margin:16px 0 0 0;font-size:16px;line-height:1.6;color:#E4E4E7;">Este é o seu <strong style="color:#FFFFFF;">painel pessoal</strong>: é por ele que você acompanha sua posição e, quando sua vaga abrir, cria sua conta. Guarde este link — ele é só seu, não compartilhe.</p>
<p style="margin:16px 0 0 0;font-size:16px;line-height:1.6;color:#E4E4E7;">Você também será avisado por e-mail quando sua vaga abrir.</p>
${groupUrl ? `<h2 style="margin:24px 0 0 0;font-size:18px;color:#FFFFFF;">Avisos no WhatsApp 💬</h2>
<p style="margin:12px 0 0 0;font-size:15px;line-height:1.6;color:#E4E4E7;">Se preferir, entre no grupo fechado <strong style="color:#FFFFFF;">PromptFace | Acesso VIP</strong> no WhatsApp: quando sua vaga abrir, você fica sabendo por lá — e ainda vê as prévias dos cenários novos antes de todo mundo.</p>
<p style="margin:16px 0 0 0;"><a href="${escapeHtml(groupUrl)}" style="display:inline-block;background-color:#25D366;color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:bold;padding:14px 28px;border-radius:10px;">Entrar no grupo VIP</a></p>
<p style="margin:12px 0 0 0;font-size:13px;line-height:1.5;color:#A1A1AA;">Sem o grupo, o aviso chega por e-mail mesmo.</p>` : ''}
<h2 style="margin:24px 0 0 0;font-size:18px;color:#FFFFFF;">Fura-fila com amigos 🎁</h2>
<p style="margin:12px 0 0 0;font-size:15px;line-height:1.6;color:#E4E4E7;">Cada amigo que entrar na fila pelo seu link te joga para frente:</p>
<ul style="margin:12px 0 0 0;padding-left:20px;font-size:15px;line-height:1.8;color:#E4E4E7;">
<li><strong style="color:#FFFFFF;">1 amigo</strong> → prioridade na 1ª onda</li>
<li><strong style="color:#FFFFFF;">3 amigos</strong> → +10 créditos na ativação</li>
<li><strong style="color:#FFFFFF;">5 amigos</strong> → +20 créditos na ativação</li>
</ul>
<p style="margin:16px 0 0 0;font-size:15px;line-height:1.6;color:#E4E4E7;">Seu link de convite:<br /><a href="${escapeHtml(referralLink)}" style="color:#C084FC;word-break:break-all;">${escapeHtml(referralLink)}</a></p>`;

  const text = `${greeting}

Você entrou na lista de espera do PromptFace — sua vaga na 1ª onda está reservada para ${email}.
${position !== null ? `Sua posição atual na fila: #${position}\n` : ''}
Seu painel pessoal (guarde este link, ele é só seu):
${panelLink}

Você também será avisado por e-mail quando sua vaga abrir.
${groupUrl ? `\nAVISOS NO WHATSAPP\nSe preferir, entre no grupo fechado PromptFace | Acesso VIP no WhatsApp — quando sua vaga abrir, você fica sabendo por lá:\n${groupUrl}\nSem o grupo, o aviso chega por e-mail mesmo.\n` : ''}
FURA-FILA COM AMIGOS
Cada amigo que entrar na fila pelo seu link te joga para frente:
- 1 amigo → prioridade na 1ª onda
- 3 amigos → +10 créditos na ativação
- 5 amigos → +20 créditos na ativação

Seu link de convite:
${referralLink}

PromptFace · promptface.com.br`;

  return {
    subject: 'Você entrou na fila do PromptFace 🎉',
    html: layout({
      preheader: 'Seu link pessoal do painel está dentro — guarde este e-mail.',
      title: 'Você está na fila! 🎉',
      greeting,
      bodyHtml,
      buttonLabel: 'Abrir meu painel',
      buttonUrl: panelLink,
      footerNote: 'Não compartilhe o link do seu painel: quem tiver o link vê o seu painel. O link de convite é outro — use ele para chamar amigos.',
    }),
    text,
  };
}

export function buildInvitedEmail(input: InvitedEmailInput): BuiltWaitlistEmail {
  const email = input.email.trim().toLowerCase();
  if (!isValidWaitlistEmail(email)) throw new Error('E-mail inválido.');
  const panelLink = buildPanelLink(input.token);
  const firstName = firstNameFromEmail(email);
  const greeting = firstName ? `Olá, ${firstName}!` : 'Olá!';
  const expiry = formatExpiryBr(input.inviteExpiresAt);
  const bonus = waitlistEmailActivationBonus(input.referralsCount);

  const bodyHtml = `
<p style="margin:16px 0 0 0;font-size:16px;line-height:1.6;color:#E4E4E7;">Sua vaga no PromptFace abriu! Você já pode criar sua conta e começar a gerar suas fotos.</p>
<p style="margin:16px 0 0 0;font-size:16px;line-height:1.6;color:#E4E4E7;"><strong style="color:#FFFFFF;">Atenção ao prazo:</strong> você tem <strong style="color:#FFFFFF;">48 horas</strong> para ativar sua conta${expiry ? `, até <strong style="color:#FFFFFF;">${escapeHtml(expiry)}</strong> (horário de Brasília)` : ''}. Depois disso a vaga volta para a fila.</p>
${bonus > 0 ? `<p style="margin:16px 0 0 0;font-size:16px;line-height:1.6;color:#E4E4E7;">🎁 Você indicou <strong style="color:#FFFFFF;">${input.referralsCount} ${input.referralsCount === 1 ? 'amigo' : 'amigos'}</strong>: <strong style="color:#FFFFFF;">+${bonus} créditos</strong> serão adicionados na ativação da sua conta, além dos 10 créditos de boas-vindas.</p>` : `<p style="margin:16px 0 0 0;font-size:16px;line-height:1.6;color:#E4E4E7;">🎁 Na ativação você ganha <strong style="color:#FFFFFF;">10 créditos de boas-vindas</strong> — o suficiente para sua primeira foto.</p>`}
<p style="margin:16px 0 0 0;font-size:15px;line-height:1.6;color:#E4E4E7;">Seu link pessoal foi atualizado neste e-mail: <strong style="color:#FFFFFF;">o link anterior do painel deixa de valer</strong> — use o botão abaixo para entrar e criar sua conta.</p>`;

  const text = `${greeting}

Sua vaga no PromptFace abriu! Você já pode criar sua conta e começar a gerar suas fotos.

ATENÇÃO AO PRAZO: você tem 48 horas para ativar sua conta${expiry ? `, até ${expiry} (horário de Brasília)` : ''}. Depois disso a vaga volta para a fila.

${bonus > 0 ? `Você indicou ${input.referralsCount} ${input.referralsCount === 1 ? 'amigo' : 'amigos'}: +${bonus} créditos serão adicionados na ativação da sua conta, além dos 10 créditos de boas-vindas.` : 'Na ativação você ganha 10 créditos de boas-vindas — o suficiente para sua primeira foto.'}

Crie sua conta aqui (link pessoal atualizado — o link anterior do painel deixa de valer):
${panelLink}

PromptFace · promptface.com.br`;

  return {
    subject: 'Sua vaga no PromptFace abriu! ✨',
    html: layout({
      preheader: 'Você tem 48 horas para criar sua conta — o link está dentro.',
      title: 'Sua vaga abriu! ✨',
      greeting,
      bodyHtml,
      buttonLabel: 'Criar minha conta',
      buttonUrl: panelLink,
      footerNote: 'Se você não entrou na lista de espera do PromptFace, ignore este e-mail.',
    }),
    text,
  };
}
