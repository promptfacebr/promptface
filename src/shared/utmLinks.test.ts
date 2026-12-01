import test from 'node:test';
import assert from 'node:assert/strict';
import { buildUtmLink, slugifyUtmValue } from './utmLinks';

test('slugifyUtmValue: minúsculo, sem acento, espaços viram traço', () => {
  assert.equal(slugifyUtmValue('Instagram'), 'instagram');
  assert.equal(slugifyUtmValue('Lançamento Dezembro'), 'lancamento-dezembro');
  assert.equal(slugifyUtmValue('  Anúncio  Pago!! '), 'anuncio-pago');
  assert.equal(slugifyUtmValue(''), '');
  assert.equal(slugifyUtmValue('---'), '');
});

test('buildUtmLink monta o link completo com os 3 parâmetros', () => {
  assert.equal(
    buildUtmLink({ path: '/', source: 'instagram', medium: 'reels', campaign: 'lancamento-dezembro' }),
    'https://promptface.com.br/?utm_source=instagram&utm_medium=reels&utm_campaign=lancamento-dezembro'
  );
  assert.equal(
    buildUtmLink({ path: '/planos', source: 'Facebook', medium: 'Post', campaign: 'Lançamento Dezembro' }),
    'https://promptface.com.br/planos?utm_source=facebook&utm_medium=post&utm_campaign=lancamento-dezembro'
  );
});

test('buildUtmLink: meio vazio vira post e destino inválido vira /', () => {
  assert.equal(
    buildUtmLink({ source: 'whatsapp', campaign: 'grupos' }),
    'https://promptface.com.br/?utm_source=whatsapp&utm_medium=post&utm_campaign=grupos'
  );
  assert.equal(
    buildUtmLink({ path: '/rota-que-nao-existe', source: 'whatsapp', medium: 'grupo', campaign: 'grupos' }),
    'https://promptface.com.br/?utm_source=whatsapp&utm_medium=grupo&utm_campaign=grupos'
  );
});

test('buildUtmLink devolve null sem origem ou sem campanha', () => {
  assert.equal(buildUtmLink({ source: '', medium: 'post', campaign: 'x' }), null);
  assert.equal(buildUtmLink({ source: 'instagram', medium: 'post', campaign: '' }), null);
  assert.equal(buildUtmLink({ source: '---', medium: 'post', campaign: 'x' }), null);
});
