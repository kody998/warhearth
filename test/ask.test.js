// The engine's yes-or-no questions, in plain words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HOME, plainAsk } from '../shared/ask.js';
test('a triggered ability: which card, what it says, and what set it off', () => {
  assert.deepEqual(plainAsk('Use triggered ability of Masked Admirers (212)?\n(Whenever you cast a creature spell, you may pay {G}{G}.)\nTriggered by: Priest of Titania (87)'), { main: 'Use Masked Admirers?', lead: 'Whenever you cast a creature spell, you may pay {G}{G}. It was set off by Priest of Titania.' });
  assert.deepEqual(plainAsk('Use triggered ability of Serra Angel?\n(When this enters (or dies), draw a card.)\nTriggered by: Serra Angel (3)'), { main: 'Use Serra Angel?', lead: 'When this enters (or dies), draw a card.' }, 'not that it set off itself');
  assert.deepEqual(plainAsk('Use triggered ability of Assault Suit?\nAttacker: Grizzly Bears (9)'), { main: 'Use Assault Suit?', lead: 'The attacker is Grizzly Bears.' });
});
test('an effect instead of something else: on which card, if there’s one', () => {
  assert.deepEqual(plainAsk('Apply replacement effect of Stinkweed Imp?\r\nDredge 5 (If you would draw a card, you may mill five cards instead.)'), { main: 'Use Stinkweed Imp?', lead: 'Dredge 5 (If you would draw a card, you may mill five cards instead.)' });
  assert.equal(plainAsk('Apply replacement effect of Clone (4) to Clone (4)?\r\nYou may have it enter as a copy.').main, 'Use Clone?'); assert.equal(plainAsk('Apply replacement effect of Leyline of the Void (4) to Island (8)?\r\nExile it instead.').main, 'Use Leyline of the Void on Island?');
});
test('a commander on its way to a hand or a library, and everything else is left alone', () => {
  const t = "If a commander would be put into its owner's hand or library from anywhere, its owner may put it into the command zone instead."; assert.ok(HOME.test(`Apply replacement effect of Commander Effect?\n${t}`)); assert.equal(HOME.exec(`Apply replacement effect of Commander Effect to Isamaru, Hound of Konda (31)?\r\n${t}`)[1], 'Isamaru, Hound of Konda (31)');
  assert.ok(!HOME.test('Apply replacement effect of Leyline of the Void?\nIf a card would be put into a graveyard, exile it.')); for (const x of ['Sacrifice Command Beacon?', '', null, 'Choose a creature']) assert.equal(plainAsk(x), null);
});
