import test from 'node:test';
import assert from 'node:assert/strict';
import {
  alreadySent,
  buildInvitedEmail,
  buildJoinedEmail,
  buildPanelLink,
  escapeHtml,
  firstNameFromEmail,
  formatExpiryBr,
  isSafePanelToken,
  isValidWaitlistEmail,
  isWhatsappGroupUrl,
  waitlistEmailActivationBonus,
} from '../../supabase/functions/send-waitlist-email/email';

const TOKEN = 'RmVkNrjKCMgGIzSjsYM_Fa3TRPGXX18C';

test('e-mail 1: assunto, link do painel, posição e escada de convites', () => {
  const built = buildJoinedEmail({
    email: 'ana.souza@teste.com',
    token: TOKEN,
    queuePosition: 9,
    referralCode: 'PFABC123',
    referralsCount: 0,
  });
  assert.equal(built.subject, 'Você entrou na fila do PromptFace 🎉');
  assert.ok(built.html.includes(`https://promptface.com.br/minha-fila/${TOKEN}`));
  assert.ok(built.html.includes('#9'));
  assert.ok(built.html.includes('Abrir meu painel'));
  assert.ok(built.html.includes('https://promptface.com.br/convite/PFABC123'));
  assert.ok(built.html.includes('1 amigo'));
  assert.ok(built.html.includes('+10 créditos'));
  assert.ok(built.html.includes('+20 créditos'));
  assert.ok(built.text.includes(`https://promptface.com.br/minha-fila/${TOKEN}`));
  assert.ok(built.text.includes('1 amigo'));
  assert.ok(built.html.includes('Olá, Ana!'));
});

test('e-mail 1 sem posição não mostra linha de posição', () => {
  const built = buildJoinedEmail({
    email: 'x@teste.com',
    token: TOKEN,
    queuePosition: null,
    referralCode: 'PFABC123',
    referralsCount: 0,
  });
  assert.ok(!built.html.includes('posição atual na fila'));
  assert.ok(built.html.includes('Olá!'));
});

test('e-mail 1 com link do grupo mostra o botão Entrar no grupo VIP', () => {
  const built = buildJoinedEmail({
    email: 'ana.souza@teste.com',
    token: TOKEN,
    queuePosition: 9,
    referralCode: 'PFABC123',
    referralsCount: 0,
    whatsappGroupUrl: 'https://chat.whatsapp.com/HbpRSdmD1of7K1XEiNSlRQ',
  });
  assert.ok(built.html.includes('Entrar no grupo VIP'));
  assert.ok(built.html.includes('https://chat.whatsapp.com/HbpRSdmD1of7K1XEiNSlRQ'));
  assert.ok(built.html.includes('PromptFace | Acesso VIP'));
  assert.ok(built.text.includes('https://chat.whatsapp.com/HbpRSdmD1of7K1XEiNSlRQ'));
});

test('e-mail 1 sem link do grupo não mostra a seção do grupo', () => {
  const built = buildJoinedEmail({
    email: 'ana.souza@teste.com',
    token: TOKEN,
    queuePosition: 9,
    referralCode: 'PFABC123',
    referralsCount: 0,
  });
  assert.ok(!built.html.includes('Entrar no grupo VIP'));
  assert.ok(!built.text.includes('grupo VIP'));
});

test('isWhatsappGroupUrl só aceita convite de grupo chat.whatsapp.com', () => {
  assert.equal(isWhatsappGroupUrl('https://chat.whatsapp.com/HbpRSdmD1of7K1XEiNSlRQ'), true);
  assert.equal(isWhatsappGroupUrl('https://wa.me/5511999998888'), false);
  assert.equal(isWhatsappGroupUrl('https://chat.whatsapp.com/'), false);
  assert.equal(isWhatsappGroupUrl('https://chat.whatsapp.com/curto'), false);
  assert.equal(isWhatsappGroupUrl('https://example.com/grupo'), false);
  assert.equal(isWhatsappGroupUrl(null), false);
});

test('e-mail 2: assunto, prazo de 48h com data e aviso do link novo', () => {
  const built = buildInvitedEmail({
    email: 'ana.souza@teste.com',
    token: TOKEN,
    referralCode: 'PFABC123',
    referralsCount: 5,
    inviteExpiresAt: '2026-12-01T19:00:00.000Z',
  });
  assert.equal(built.subject, 'Sua vaga no PromptFace abriu! ✨');
  assert.ok(built.html.includes('48 horas'));
  assert.ok(built.html.includes('Criar minha conta'));
  assert.ok(built.html.includes(`https://promptface.com.br/minha-fila/${TOKEN}`));
  assert.ok(built.html.includes('link anterior do painel deixa de valer'));
  assert.ok(built.html.includes('+20 créditos'));
  assert.ok(built.text.includes('48 horas'));
  const expiry = formatExpiryBr('2026-12-01T19:00:00.000Z');
  assert.ok(expiry && built.html.includes(expiry));
});

test('e-mail 2 sem indicações promete só os 10 créditos de boas-vindas', () => {
  const built = buildInvitedEmail({
    email: 'x@teste.com',
    token: TOKEN,
    referralCode: 'PFABC123',
    referralsCount: 0,
    inviteExpiresAt: null,
  });
  assert.ok(built.html.includes('10 créditos de boas-vindas'));
  assert.ok(!built.html.includes('+20 créditos'));
  assert.equal(waitlistEmailActivationBonus(2), 0);
  assert.equal(waitlistEmailActivationBonus(3), 10);
  assert.equal(waitlistEmailActivationBonus(5), 20);
});

test('layout responsivo: largura máxima 600px, coluna única e botão grande', () => {
  const built = buildJoinedEmail({
    email: 'x@teste.com',
    token: TOKEN,
    queuePosition: 1,
    referralCode: 'PFABC123',
    referralsCount: 0,
  });
  assert.ok(built.html.includes('max-width:600px'));
  assert.ok(built.html.includes('width=device-width, initial-scale=1'));
  // Botão de toque: 48px de altura efetiva (padding 16px + texto) e largo.
  assert.ok(built.html.includes('padding:16px 32px'));
  assert.ok(built.html.includes('min-width:220px'));
});

test('escape de HTML: nada do e-mail vira tag', () => {
  assert.equal(escapeHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
  assert.equal(escapeHtml('a&b'), 'a&amp;b');
  assert.throws(
    () =>
      buildJoinedEmail({
        email: 'não-é-email',
        token: TOKEN,
        queuePosition: 1,
        referralCode: 'X',
        referralsCount: 0,
      }),
    /E-mail inválido/
  );
  assert.throws(() => buildPanelLink('curto'), /Token do painel inválido/);
  assert.throws(() => buildPanelLink('../../etc/passwd'), /Token do painel inválido/);
});

test('validação de token e e-mail', () => {
  assert.equal(isSafePanelToken(TOKEN), true);
  assert.equal(isSafePanelToken('abc'), false);
  assert.equal(isSafePanelToken('token com espaço'), false);
  assert.equal(isSafePanelToken(null), false);
  assert.equal(isValidWaitlistEmail('a@b.com'), true);
  assert.equal(isValidWaitlistEmail('sem-arroba'), false);
  assert.equal(isValidWaitlistEmail(''), false);
});

test('primeiro nome só quando é seguro derivar do e-mail', () => {
  assert.equal(firstNameFromEmail('ana.souza@teste.com'), 'Ana');
  assert.equal(firstNameFromEmail('joao@teste.com'), 'Joao');
  assert.equal(firstNameFromEmail('x@teste.com'), null);
  assert.equal(firstNameFromEmail('joao123@teste.com'), null);
  assert.equal(firstNameFromEmail('a.b@teste.com'), null);
});

test('anti-duplicata: carimbo preenchido significa já enviado', () => {
  assert.equal(alreadySent(null, 'joined'), false);
  assert.equal(alreadySent(undefined, 'joined'), false);
  assert.equal(alreadySent('2026-11-29T20:00:00.000Z', 'joined'), true);
  assert.equal(alreadySent('2026-11-29T20:00:00.000Z', 'invited'), true);
  assert.equal(alreadySent(null, 'invited'), false);
});
