// Every card in the game. All names, text and art are original to this game.
//
// What a card can do, all read by score() in engine.js:
//   self(c)     extra power for this card. c describes the table from this card's side (see `seen` in engine.js)
//   aura(c, t)  extra power this card gives another card `t` in its own line
//   across      power taken from the card facing it
//   all         power taken from every card facing its line
//   silence     the card facing it loses its text
//   steady      can't be weakened or silenced
//   copy        its power is the printed power of the card facing it
//   reveal      happens once, when the card is turned up in a round. A veiled card never does this.

const C = (id, name, house, rarity, cost, power, text = '', does = {}) => ({ id, name, house, rarity, cost, power, text, ...does });

export const HOUSES = { ash: 'Ash', grave: 'Grave', tide: 'Tide', gilt: 'Gilt' };
export const RARITY = { common: 'Common', rare: 'Rare', crown: 'Crown' };

export const CARDS = [
  // Ash: burns early, burns together
  C('whelp', 'Cinder Whelp', 'ash', 'common', 0, 1, '+1 for each other Ash card in your line.', { self: c => c.kin }),
  C('scorch', 'Scorchling', 'ash', 'common', 1, 2, 'The card facing it gets −2.', { across: 2 }),
  C('torch', 'Torchbearer', 'ash', 'common', 1, 3, 'The card you played before it gets +2.', { aura: (c, t) => t.i === c.i - 1 ? 2 : 0 }),
  C('brute', 'Kiln Brute', 'ash', 'common', 2, 6),
  C('fuse', 'Fuse Runner', 'ash', 'rare', 2, 3, '+4 if played in round 1.', { self: c => c.i === 0 ? 4 : 0 }),
  C('saint', 'Pyre Saint', 'ash', 'rare', 3, 7, 'Your other Ash cards get +1.', { aura: (c, t) => t.house === 'ash' ? 1 : 0 }),
  C('hag', 'Bellows Hag', 'ash', 'rare', 3, 7, 'When revealed: gain 1 blood.', { reveal: 'blood' }),
  C('colossus', 'Burnt Colossus', 'ash', 'crown', 5, 12),

  // Grave: patient, and happiest in the dark
  C('page', 'Bone Page', 'grave', 'common', 0, 1, 'When revealed: draw a card.', { reveal: 'draw' }),
  C('wright', 'Gravewright', 'grave', 'common', 1, 2, '+3 if played in the last round.', { self: c => c.i === 3 ? 3 : 0 }),
  C('twin', 'Dust Twin', 'grave', 'rare', 1, 3, '+3 if another card in your line has the same cost.', { self: c => c.mates.some(m => m.cost === 1) ? 3 : 0 }),
  C('widow', 'Shroud Widow', 'grave', 'common', 2, 4, '+4 if veiled.', { self: c => c.veiled ? 4 : 0 }),
  C('rites', 'Last Rites', 'grave', 'rare', 2, 5, '+1 for each round your rival passed, and +1 for each you passed.', { self: c => c.passed }),
  C('choir', 'Hollow Choir', 'grave', 'rare', 3, 6, '+2 for each other Grave card in your line.', { self: c => 2 * c.kin }),
  C('bearer', 'Pallbearer', 'grave', 'common', 3, 8, 'Can’t be weakened or silenced.', { steady: true }),
  C('knight', 'Tomb Knight', 'grave', 'common', 4, 10),

  // Tide: takes things away
  C('still', 'Still Water', 'tide', 'common', 0, 1, '+3 if the card facing it costs 3 or more.', { self: c => c.facing?.cost >= 3 ? 3 : 0 }),
  C('seer', 'Fathom Seer', 'tide', 'rare', 1, 3, 'When revealed: look at your rival’s hand.', { reveal: 'peek' }),
  C('bell', 'Drowned Bell', 'tide', 'rare', 2, 2, 'Every card in your rival’s line gets −1.', { all: 1 }),
  C('siren', 'Salt Siren', 'tide', 'common', 2, 4, 'The card facing it loses its text.', { silence: true }),
  C('eel', 'Mirror Eel', 'tide', 'rare', 2, 0, 'Its power is the printed power of the card facing it.', { copy: true }),
  C('fog', 'Fog Warden', 'tide', 'common', 2, 4, 'Your veiled card gets +3.', { aura: (c, t) => t.veiled ? 3 : 0 }),
  C('tow', 'Undertow', 'tide', 'common', 3, 6, 'The card facing it gets −3.', { across: 3 }),
  C('deep', 'The Deep One', 'tide', 'crown', 5, 9, 'The card facing it gets −3.', { across: 3 }),

  // Gilt: reads the betting
  C('imp', 'Penny Imp', 'gilt', 'common', 0, 0, '+1 for each bet and raise this match, by either player.', { self: c => c.bets + c.rivalBets }),
  C('miser', 'Old Miser', 'gilt', 'common', 1, 3, '+1 for each blood you have left.', { self: c => c.blood }),
  C('fool', 'Crowned Fool', 'gilt', 'common', 1, 2, '+3 if you have no other Gilt cards in your line.', { self: c => c.kin ? 0 : 3 }),
  C('reader', 'Cold Reader', 'gilt', 'rare', 2, 3, '+2 for each bet and raise your rival made.', { self: c => 2 * c.rivalBets }),
  C('debt', 'Debt Collector', 'gilt', 'common', 2, 5, '+3 if the card facing it costs more.', { self: c => c.facing?.cost > 2 ? 3 : 0 }),
  C('booker', 'The Bookmaker', 'gilt', 'crown', 3, 5, '+2 for each bet and raise you made.', { self: c => 2 * c.bets }),
  C('roller', 'High Roller', 'gilt', 'crown', 4, 8, '+4 if you made the last bet or raise of the match.', { self: c => c.lastBet ? 4 : 0 }),
  C('ox', 'Gilded Ox', 'gilt', 'crown', 4, 9, '+3 if you have at least as much blood left as your rival.', { self: c => c.blood >= c.rivalBlood ? 3 : 0 }),
];

export const BY_ID = Object.fromEntries(CARDS.map(c => [c.id, c]));

// Three of each house, so a new player meets every idea in the first game. It has to hold its own against bought cards: see npm run balance.
export const STARTER = ['scorch', 'brute', 'torch', 'widow', 'bearer', 'knight', 'fog', 'siren', 'tow', 'imp', 'fool', 'debt'];

export const PACK = { size: 5, price: 300, odds: { common: .70, rare: .24, crown: .06 } };
