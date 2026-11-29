import test from 'node:test';
import assert from 'node:assert/strict';
import { pickNextHeroImage, type HeroShowcaseImage } from './heroRotation';

function makePool(n: number): HeroShowcaseImage[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `hero-${i}`,
    label: `Foto ${i}`,
    caption: `Foto ${i}`,
    image: `https://example.com/hero-${i}.webp`,
  }));
}

test('pickNextHeroImage escolhe uma foto fora da vitrine', () => {
  const pool = makePool(6);
  const visible = pool.slice(0, 4);
  const next = pickNextHeroImage(pool, visible, () => 0);
  assert.equal(next?.id, 'hero-4');
});

test('pickNextHeroImage retorna null quando a vitrine cobre o pool', () => {
  const pool = makePool(4);
  assert.equal(pickNextHeroImage(pool, pool), null);
});

test('vitrine de 1 card nunca repete a foto atual', () => {
  const pool = makePool(13);
  let current = pool[0];
  for (let step = 0; step < 200; step += 1) {
    const next = pickNextHeroImage(pool, [current]);
    assert.ok(next, 'sempre há outra foto no pool');
    assert.notEqual(next.id, current.id);
    current = next;
  }
});

test('rotação simulada nunca repete as 4 visíveis', () => {
  const pool = makePool(13);
  let visible = pool.slice(0, 4);
  let slot = 0;
  for (let step = 0; step < 200; step += 1) {
    const next = pickNextHeroImage(pool, visible);
    assert.ok(next, 'sempre há foto fora da vitrine com pool maior que 4');
    const copy = [...visible];
    copy[slot % 4] = next;
    slot += 1;
    visible = copy;
    assert.equal(new Set(visible.map((item) => item.id)).size, 4);
  }
});
