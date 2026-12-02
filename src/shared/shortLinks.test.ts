import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShortLinkUrl,
  isValidShortCode,
  normalizeShortCode,
  suggestShortCode,
} from './shortLinks';

test('normalizeShortCode: minúsculo e sem espaços', () => {
  assert.equal(normalizeShortCode('  Lancamento-2026 '), 'lancamento-2026');
  assert.equal(normalizeShortCode(''), '');
});

test('isValidShortCode: aceita 3 a 32 caracteres, letras, números e traço', () => {
  assert.equal(isValidShortCode('abc'), true);
  assert.equal(isValidShortCode('lancamento-dezembro'), true);
  assert.equal(isValidShortCode('a1-2b-3c'), true);
  assert.equal(isValidShortCode('ab'), false);
  assert.equal(isValidShortCode('a'.repeat(33)), false);
  assert.equal(isValidShortCode('-abc'), false);
  assert.equal(isValidShortCode('a_b'), false);
  assert.equal(isValidShortCode('Lançamento'), false);
  assert.equal(isValidShortCode(''), false);
});

test('isValidShortCode: barra códigos reservados', () => {
  assert.equal(isValidShortCode('admin'), false);
  assert.equal(isValidShortCode('login'), false);
  assert.equal(isValidShortCode('planos'), false);
  assert.equal(isValidShortCode('r'), false);
});

test('buildShortLinkUrl monta promptface.com.br/r/codigo', () => {
  assert.equal(
    buildShortLinkUrl('lancamento'),
    'https://promptface.com.br/r/lancamento'
  );
  assert.equal(buildShortLinkUrl('  Insta-2026 '), 'https://promptface.com.br/r/insta-2026');
  assert.equal(buildShortLinkUrl('ab'), null);
  assert.equal(buildShortLinkUrl('admin'), null);
});

test('suggestShortCode junta origem e campanha em slug', () => {
  assert.equal(
    suggestShortCode('instagram', 'lancamento-dezembro'),
    'instagram-lancamento-dezembro'
  );
  assert.equal(suggestShortCode('Facebook', 'Lançamento Dezembro'), 'facebook-lancamento-dezembro');
  assert.equal(suggestShortCode('', ''), '');
});
