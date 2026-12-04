import test from 'node:test';
import assert from 'node:assert/strict';
import { answerFlag, countFlags, shortIsFine } from '../lib/questionKinds.js';

test('tény és zárt kérdésre a rövid válasz nem gyanús', () => {
  for (const [q, a] of [
    ['Mi a minecraft felhasználóneved?', 'knyx'],
    ['Mi a discord felhasználóneved?', 'kris'],
    ['Hány éves vagy?', '14'],
    ['Mióta vagy a közösség tagja?', 'mióta elstartolt'],
    ['Mennyi időt tudsz aktívan a szerverre fordítani?', '2-3 ora'],
    ['Tisztában vagy-e a szabályokkal és betudod-e azt tartatni?', 'Igen'],
    ['Le vagy tesztelve a tierlistán?', 'Igen'],
    ['Tudsz helyesen gépelni?', 'Igen'],
    ['Elfogadod, ha egy magasabb rangú staff felülbírál?', 'Igen'],
    ['Van-e valami hasonló Staff tapasztalatod bárhol?', 'Nem'],
    ['Van valami egyéb dolog amit szeretnél hogy tudjunk rólad?', 'Nem'],
    ['Van jó mikrofonod?', 'Nincs'],
    ['Hetente körülbelül hány órát tudnál rááldozni?', '3–7 óra'],
  ]) assert.equal(answerFlag(q, a), null, q);
});

test('kifejtős kérdésre a feltűnően rövid válasz jelezve van', () => {
  assert.equal(answerFlag('Miért téged válasszunk?', 'mert jó vagyok'), 'short');
  assert.equal(answerFlag('Mit tennél ha egy másik Regulator tévedne?', 'szólnék neki'), 'short');
  assert.equal(answerFlag('Miért téged válasszunk?', 'Mert megbízható vagyok, és sokat tudok segíteni a közösségnek.'), null);
});

test('üres válasz mindig jelezve van, a fejléc összesítő pedig csak a valódi problémákat számolja', () => {
  assert.equal(answerFlag('Hány éves vagy?', '   '), 'empty');
  const answers = [
    { q: 'Hány éves vagy?', a: '14' },
    { q: 'Miért téged válasszunk?', a: 'jó vagyok' },
    { q: 'Mit tennél, ha nem lennél biztos valamiben?', a: '' },
  ];
  assert.deepEqual(countFlags(answers), { short: 1, empty: 1 });
  assert.equal(shortIsFine('Miért téged válasszunk?'), false);
});
