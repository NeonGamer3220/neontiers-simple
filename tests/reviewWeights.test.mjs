import test from 'node:test';
import assert from 'node:assert/strict';
import { pointsOf, weightOf } from '../lib/reviewWeights.js';

test('nevekre, korra, szabályzat-elfogadásra nincs pont, az elérhetőségre van', () => {
  for (const q of ['Mi a minecraft felhasználóneved?', 'Mi a discord felhasználóneved?', 'Hány éves vagy?', 'Mióta vagy a közösség tagja?', 'Ismered a szabályzatot és be is tudod azt tartani?']) {
    assert.equal(weightOf('regulator', 0, q), 0, q);
  }
  for (const q of ['Mennyi időt tudsz aktívan a szerverre fordítani?', 'Milyen gyakran tudnál várólistát indítani?', 'Mikor vagy általában elérhető?']) {
    assert.ok(weightOf('teszter', 0, q) > 0, q);
  }
});

test('a súly a kérdés szövegétől függ, a sorrendtől nem (régi és új sorrendű jelentkezés ugyanúgy pontozódik)', () => {
  assert.equal(weightOf('teszter', 3, 'Mit tennél ha egy külföldi embert tesztelnél?'), 2);
  assert.equal(weightOf('teszter', 11, 'Mit tennél ha egy külföldi embert tesztelnél?'), 2);
  assert.equal(weightOf('teszter', 14, 'Miért téged válasszunk?'), 1);
  assert.equal(weightOf('moderator', 6, 'Tudsz helyesen gépelni?'), 0);
});

test('összpont: súlyozott pontok és a maximum', () => {
  const answers = [{ q: 'Hány éves vagy?' }, { q: 'Mennyi időt tudsz aktívan a szerverre fordítani?' }, { q: 'Miért téged válasszunk?' }];
  const items = [{ n: 2, score: 10 }, { n: 3, score: 5 }];
  assert.deepEqual(pointsOf('regulator', answers, items), { got: 25, max: 30 });
});

test('a záró "egyéb dolog" kérdésre nincs pont, a bemutatkozásra és a miért téged kérdésre van', () => {
  assert.equal(weightOf('regulator', 19, 'Van valami egyéb dolog amit szeretnél hogy tudjunk rólad?'), 0);
  assert.equal(weightOf('partner_manager', 7, 'Van még valami, amit tudnunk kellene rólad?'), 0);
  assert.equal(weightOf('regulator', 18, 'Írj magadról pár mondatot!'), 1);
  assert.equal(weightOf('regulator', 17, 'Miért téged válasszunk?'), 1);
});
