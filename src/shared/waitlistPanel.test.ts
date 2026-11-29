import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWaitlistPanelLink,
  inviteTimeLeftLabel,
  maskPanelLink,
  maskWhatsApp,
  referralProgress,
  waitlistActivationBonus,
  waitlistPanelStatusLabel,
} from './waitlistPanel';

test('buildWaitlistPanelLink monta /minha-fila/<token> sem barra dupla', () => {
  assert.equal(
    buildWaitlistPanelLink('https://www.promptface.com.br/', 'abc123TOKEN'),
    'https://www.promptface.com.br/minha-fila/abc123TOKEN'
  );
  assert.equal(
    buildWaitlistPanelLink('https://www.promptface.com.br', 'x'),
    'https://www.promptface.com.br/minha-fila/x'
  );
});

test('maskPanelLink esconde o link inteiro atrás de balas', () => {
  assert.equal(
    maskPanelLink('https://www.promptface.com.br/minha-fila/abc123TOKEN'),
    '••••••••••••••••'
  );
  assert.equal(maskPanelLink('https://outro.com/qualquer'), '••••••••••••••••');
  assert.equal(maskPanelLink(''), '');
});

test('waitlistPanelStatusLabel cobre os 4 status', () => {
  assert.equal(waitlistPanelStatusLabel('waiting').label, 'Na fila prioritária');
  assert.equal(waitlistPanelStatusLabel('invited').label, 'Sua vaga abriu!');
  assert.equal(waitlistPanelStatusLabel('activated').label, 'Conta ativa');
  assert.equal(waitlistPanelStatusLabel('expired').label, 'Vaga expirada');
  assert.equal(waitlistPanelStatusLabel('qualquer-coisa').tone, 'waiting');
});

test('maskWhatsApp mostra só os 4 últimos dígitos', () => {
  assert.equal(maskWhatsApp('(11) 99999-9999'), '(••) •••••-9999');
  assert.equal(maskWhatsApp('11987654321'), '(••) •••••-4321');
  assert.equal(maskWhatsApp('9999'), '••••-9999');
  assert.equal(maskWhatsApp('12'), '••••');
  assert.equal(maskWhatsApp(''), '');
  assert.equal(maskWhatsApp(null), '');
});

test('referralProgress: 0, parcial e completo', () => {
  assert.deepEqual(referralProgress(0), { percent: 0, nextTierAt: 1, missingForNext: 1 });
  assert.deepEqual(referralProgress(2), { percent: 40, nextTierAt: 3, missingForNext: 1 });
  assert.deepEqual(referralProgress(4), { percent: 80, nextTierAt: 5, missingForNext: 1 });
  assert.deepEqual(referralProgress(5), { percent: 100, nextTierAt: null, missingForNext: 0 });
  assert.deepEqual(referralProgress(9), { percent: 100, nextTierAt: null, missingForNext: 0 });
});

test('waitlistActivationBonus: 0, +10 e +20 conforme as indicações', () => {
  assert.equal(waitlistActivationBonus(0), 0);
  assert.equal(waitlistActivationBonus(2), 0);
  assert.equal(waitlistActivationBonus(3), 10);
  assert.equal(waitlistActivationBonus(4), 10);
  assert.equal(waitlistActivationBonus(5), 20);
  assert.equal(waitlistActivationBonus(9), 20);
  assert.equal(waitlistActivationBonus(-1), 0);
});

test('inviteTimeLeftLabel: sem data, expirado e horas', () => {
  assert.equal(inviteTimeLeftLabel(null), null);
  assert.equal(inviteTimeLeftLabel(undefined), null);
  const past = new Date(Date.now() - 1000).toISOString();
  assert.equal(inviteTimeLeftLabel(past), 'expirou');
  const soon = new Date(Date.now() + 90 * 60_000).toISOString();
  assert.equal(inviteTimeLeftLabel(soon), '1h 30min restantes');
});
