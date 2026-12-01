import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWaitlistReferralLink,
  buildWaitlistWhatsAppUrl,
  deriveFallbackWaitlistCode,
  deriveWaitlistOrigin,
  formatBrazilPhoneInput,
  getWaitlistRewardTiers,
  isValidBrazilPhoneOptional,
  isValidWaitlistEmail,
  isValidWhatsappGroupUrl,
  normalizeWaitlistEmail,
  parseWaitlistAttribution,
} from './waitlistUtils';

test('normalizeWaitlistEmail and isValidWaitlistEmail validate cleanly', () => {
  assert.equal(normalizeWaitlistEmail('  Maria@PromptFace.com.br '), 'maria@promptface.com.br');
  assert.equal(isValidWaitlistEmail('maria@promptface.com.br'), true);
  assert.equal(isValidWaitlistEmail('invalido@'), false);
  assert.equal(isValidWaitlistEmail('sem-arroba.com'), false);
});

test('parseWaitlistAttribution extracts utm tags and sanitized referral code', () => {
  const parsed = parseWaitlistAttribution(
    '?utm_source=instagram&utm_medium=reels&utm_campaign=lancamento&fila=pf_ab12!'
  );
  assert.deepEqual(parsed, {
    utmSource: 'instagram',
    utmMedium: 'reels',
    utmCampaign: 'lancamento',
    referredByCode: 'PF_AB12',
  });
});

test('formatBrazilPhoneInput and isValidBrazilPhoneOptional handle 10/11 digits and empty', () => {
  assert.equal(formatBrazilPhoneInput('11987654321'), '(11) 98765-4321');
  assert.equal(formatBrazilPhoneInput('1133334444'), '(11) 3333-4444');
  assert.equal(isValidBrazilPhoneOptional(''), true);
  assert.equal(isValidBrazilPhoneOptional('(11) 98765-4321'), true);
  assert.equal(isValidBrazilPhoneOptional('11987'), false);
});

test('deriveFallbackWaitlistCode, referral link, and WhatsApp share URL work deterministically', () => {
  const code = deriveFallbackWaitlistCode('Cliente@Exemplo.com');
  assert.match(code, /^PF[A-Z0-9]{6}$/);
  assert.equal(code, deriveFallbackWaitlistCode('cliente@exemplo.com'));

  const link = buildWaitlistReferralLink('https://www.promptface.com.br/', code);
  assert.equal(link, `https://www.promptface.com.br/?fila=${code}`);

  // O link do WhatsApp carrega a marcação utm_source=whatsapp, para o
  // admin distinguir quem chegou por lá de quem colou o link copiado.
  const waUrl = buildWaitlistWhatsAppUrl(link);
  assert.ok(waUrl.startsWith('https://api.whatsapp.com/send?text='));
  const decoded = decodeURIComponent(waUrl);
  assert.ok(decoded.includes(`${link}&utm_source=whatsapp&utm_medium=referral`));
  assert.ok(!decoded.includes(`${link} `));
});

test('deriveWaitlistOrigin separa WhatsApp, UTM, convite e direto', () => {
  // WhatsApp vence o convite: o link marcado carrega os dois.
  assert.deepEqual(
    deriveWaitlistOrigin({
      utmSource: 'WhatsApp',
      utmMedium: 'referral',
      referredByCode: 'PFABC123',
    }),
    { kind: 'whatsapp', label: 'WhatsApp', detail: 'indicado por PFABC123' }
  );
  assert.deepEqual(
    deriveWaitlistOrigin({ utmSource: 'instagram', utmMedium: 'reels', utmCampaign: 'lancamento' }),
    { kind: 'utm', label: 'instagram', detail: 'reels · lancamento' }
  );
  assert.deepEqual(
    deriveWaitlistOrigin({ utmSource: 'google' }),
    { kind: 'utm', label: 'google', detail: null }
  );
  assert.deepEqual(
    deriveWaitlistOrigin({ referredByCode: 'PFABC123' }),
    { kind: 'invite', label: 'Convite', detail: 'indicado por PFABC123' }
  );
  assert.deepEqual(deriveWaitlistOrigin({}), { kind: 'direct', label: 'Direto', detail: null });
  assert.deepEqual(
    deriveWaitlistOrigin({ utmSource: ' ', utmMedium: null, referredByCode: '  ' }),
    { kind: 'direct', label: 'Direto', detail: null }
  );
});

test('getWaitlistRewardTiers unlocks milestones progressively', () => {
  const zero = getWaitlistRewardTiers(0);
  assert.equal(zero.every((t) => !t.unlocked), true);

  const three = getWaitlistRewardTiers(3);
  assert.equal(three[0].unlocked, true);
  assert.equal(three[1].unlocked, true);
  assert.equal(three[2].unlocked, false);

  const five = getWaitlistRewardTiers(5);
  assert.equal(five.every((t) => t.unlocked), true);
});

test('isValidWhatsappGroupUrl só aceita convite de grupo chat.whatsapp.com', () => {
  assert.equal(isValidWhatsappGroupUrl('https://chat.whatsapp.com/HbpRSdmD1of7K1XEiNSlRQ'), true);
  assert.equal(isValidWhatsappGroupUrl('  https://chat.whatsapp.com/HbpRSdmD1of7K1XEiNSlRQ  '), true);
  assert.equal(isValidWhatsappGroupUrl('https://wa.me/5511999998888'), false);
  assert.equal(isValidWhatsappGroupUrl('https://api.whatsapp.com/send?text=oi'), false);
  assert.equal(isValidWhatsappGroupUrl('https://chat.whatsapp.com/'), false);
  assert.equal(isValidWhatsappGroupUrl('https://chat.whatsapp.com/curto'), false);
  assert.equal(isValidWhatsappGroupUrl(''), false);
  assert.equal(isValidWhatsappGroupUrl(null), false);
  assert.equal(isValidWhatsappGroupUrl(undefined), false);
});
