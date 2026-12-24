// The Warhearth starter set: original cards written for this game, so a table works straight away
// without importing anything. Art is painted by the client from each card's `art` key.
const mk = (id, name, cost, type, text, p, t, art, x = {}) => {
  const colors = [...new Set((cost.match(/[WUBRG]/g) || []))];
  const cmc = (cost.match(/\{[^}]+\}/g) || []).reduce((s, m) => s + (parseInt(m.slice(1), 10) || (/[WUBRG]/.test(m) ? 1 : 0)), 0);
  return { id: 'wh-' + id, name, cmc, colors, ci: x.ci || colors, art, kw: x.kw || [], tokens: (x.tokens || []).map(k => 'wh-' + k), token: x.token, faces: [{ name, cost, type, text, p, t, loy: x.loy }] };
};
const L = (id, name, sub, c, art) => mk(id, name, '', `Basic Land — ${sub}`, `{T}: Add {${c}}.`, undefined, undefined, art, { ci: [c] });
export const LANDS = { W: L('w', 'Saltwind Meadow', 'Plains', 'W', 'meadow'), U: L('u', 'Drowned Causeway', 'Island', 'U', 'sea'), B: L('b', 'Lantern Bog', 'Swamp', 'B', 'bog'), R: L('r', 'Cinder Stair', 'Mountain', 'R', 'peak'), G: L('g', 'Mossback Hollow', 'Forest', 'G', 'forest') };
const TOK = [
  mk('t-spark', 'Sparkling', '', 'Token Creature — Elemental', 'Haste', '1', '1', 'spark', { token: true, ci: ['R'], kw: ['Haste'] }),
  mk('t-sprout', 'Sproutling', '', 'Token Creature — Plant', '', '1', '1', 'sprout', { token: true, ci: ['G'] }),
  mk('t-gull', 'Lamp Gull', '', 'Token Creature — Bird', 'Flying', '1', '1', 'gull', { token: true, ci: ['W'], kw: ['Flying'] }),
  mk('t-husk', 'Bog Husk', '', 'Token Creature — Zombie', '', '2', '2', 'husk', { token: true, ci: ['B'] }),
];
const R = [
  mk('r0', 'Vashka, Kiln-Mother', '{2}{R}{G}', 'Legendary Creature — Giant Smith', 'Trample\nWhenever Vashka attacks, create two Sparkling tokens.\n{T}: Vashka deals 2 damage to any target.', '4', '4', 'smith', { kw: ['Trample'], tokens: ['t-spark'] }),
  mk('r1', 'Ember Courier', '{R}', 'Creature — Fox', 'Haste', '2', '1', 'fox', { kw: ['Haste'] }), mk('r2', 'Slagback Tortoise', '{2}{R}', 'Creature — Turtle', 'When Slagback Tortoise enters, it deals 2 damage to any target.', '2', '4', 'tortoise'),
  mk('r3', 'Forgeheart Drake', '{3}{R}{R}', 'Creature — Drake', 'Flying\n{R}: Forgeheart Drake gets +1/+0 until end of turn.', '4', '4', 'drake', { kw: ['Flying'] }), mk('r4', 'Kindle the Sky', '{1}{R}', 'Instant', 'Kindle the Sky deals 3 damage to any target.', undefined, undefined, 'bolt'),
  mk('r5', 'Furnace Tide', '{3}{R}{R}', 'Sorcery', 'Destroy all creatures.', undefined, undefined, 'tide'), mk('r6', 'Spark Parade', '{2}{R}', 'Sorcery', 'Create three Sparkling tokens.', undefined, undefined, 'spark', { tokens: ['t-spark'] }),
  mk('r7', 'Coalwing Phoenix', '{2}{R}{R}', 'Creature — Phoenix', 'Flying, haste', '3', '3', 'phoenix', { kw: ['Flying', 'Haste'] }), mk('g1', 'Thicket Warden', '{1}{G}', 'Creature — Bear', 'Vigilance', '3', '2', 'bear', { kw: ['Vigilance'] }),
  mk('g2', 'Rootbound Colossus', '{5}{G}{G}', 'Creature — Treefolk', 'Trample', '8', '8', 'treant', { kw: ['Trample'] }), mk('g3', 'Wayfinding', '{1}{G}', 'Sorcery', 'Search your library for a basic land card, put it onto the battlefield, then shuffle.', undefined, undefined, 'forest'),
  mk('g4', 'Seedstorm', '{3}{G}', 'Sorcery', 'Create four Sproutling tokens.', undefined, undefined, 'sprout', { tokens: ['t-sprout'] }), mk('g5', 'Mossmane Stag', '{3}{G}', 'Creature — Elk', 'When Mossmane Stag enters, you gain 4 life.', '4', '4', 'stag'),
  mk('g6', 'Overgrowth Blessing', '{2}{G}', 'Enchantment', 'At the beginning of combat, put a +1/+1 counter on target creature you control.', undefined, undefined, 'glyph'),
];
const B = [
  mk('b0', 'Oriel, Keeper of Lamps', '{2}{W}{U}', 'Legendary Creature — Heron Mystic', 'Flying\nWhenever Oriel attacks, draw a card and create a Lamp Gull token.', '3', '4', 'heron', { kw: ['Flying'], tokens: ['t-gull'] }),
  mk('w1', 'Causeway Sentry', '{1}{W}', 'Creature — Soldier', 'Vigilance', '2', '3', 'knight', { kw: ['Vigilance'] }), mk('w2', 'Dawnbell Ringer', '{2}{W}', 'Creature — Cleric', 'When Dawnbell Ringer enters, you gain 3 life.', '2', '3', 'bell'),
  mk('w3', 'Cast Into Light', '{1}{W}', 'Instant', 'Exile target creature. Its controller gains 3 life.', undefined, undefined, 'light'), mk('w4', 'Lighthouse Ram', '{3}{W}{W}', 'Creature — Sheep', 'Lifelink', '5', '5', 'ram', { kw: ['Lifelink'] }),
  mk('w5', 'Flock of Lamps', '{2}{W}', 'Sorcery', 'Create three Lamp Gull tokens.', undefined, undefined, 'gull', { tokens: ['t-gull'] }), mk('w6', 'Highwater Mark', '{4}{W}{W}', 'Sorcery', 'Exile all creatures.', undefined, undefined, 'tide'),
  mk('u1', 'Tidepool Scholar', '{1}{U}', 'Creature — Octopus Wizard', 'When Tidepool Scholar enters, draw a card.', '1', '3', 'octopus'), mk('u2', 'Refuse the Tide', '{1}{U}', 'Instant', 'Counter target spell.', undefined, undefined, 'ward'),
  mk('u3', 'Undertow', '{1}{U}', 'Instant', 'Return target creature to its owner\'s hand.', undefined, undefined, 'swirl'), mk('u4', 'Glass Leviathan', '{5}{U}{U}', 'Creature — Leviathan', 'Hexproof', '7', '7', 'whale', { kw: ['Hexproof'] }),
  mk('u5', 'Starlit Soundings', '{3}{U}', 'Sorcery', 'Draw three cards.', undefined, undefined, 'stars'), mk('u6', 'Moonskiff Raider', '{2}{U}', 'Creature — Pirate', 'Flying', '2', '2', 'ship', { kw: ['Flying'] }),
];
const D = [
  mk('k0', 'Morwen Undermarsh', '{2}{B}{B}', 'Legendary Creature — Toad Witch', 'Deathtouch\nWhenever Morwen attacks, each opponent loses 2 life and you gain 2 life.\n{T}: Create a Bog Husk token.', '3', '5', 'toad', { kw: ['Deathtouch'], tokens: ['t-husk'] }),
  mk('k1', 'Grave Lantern Moth', '{1}{B}', 'Creature — Insect', 'Flying', '2', '1', 'moth', { kw: ['Flying'] }), mk('k2', 'Snuff Out the Wick', '{1}{B}{B}', 'Instant', 'Destroy target creature.', undefined, undefined, 'candle'),
  mk('k3', 'Tithe of the Mire', '{3}{B}', 'Sorcery', 'Each opponent loses 3 life and you gain 3 life.', undefined, undefined, 'bog'), mk('k4', 'Rise, Rise Again', '{2}{B}', 'Sorcery', 'Create two Bog Husk tokens.', undefined, undefined, 'husk', { tokens: ['t-husk'] }),
  mk('k5', 'Barrow Hound', '{2}{B}', 'Creature — Hound', 'Menace', '3', '2', 'hound', { kw: ['Menace'] }), mk('k6', 'The Hollow Ferryman', '{4}{B}{B}', 'Creature — Spirit', 'Lifelink', '6', '5', 'ferry', { kw: ['Lifelink'] }),
  mk('k7', 'Ink-Stained Bargain', '{1}{B}', 'Sorcery', 'Draw two cards. You lose 2 life.', undefined, undefined, 'book'), mk('k8', 'Marsh Crawler', '{3}{B}', 'Creature — Crocodile', 'Deathtouch', '4', '3', 'croc', { kw: ['Deathtouch'] }),
];
const REL = [
  mk('a1', 'Hearthstone Compass', '{2}', 'Artifact', '{T}: Add one mana of any color.', undefined, undefined, 'compass'), mk('a2', 'Walking Belfry', '{4}', 'Artifact Creature — Construct', 'Vigilance', '4', '4', 'belfry', { kw: ['Vigilance'] }), mk('a3', 'Clockwork Pike', '{1}', 'Artifact Creature — Fish', '', '1', '2', 'pike'),
];
// A 60-card table-ready list: multiples are fine here because these are starter decks, not tournament lists.
const deck = (id, name, blurb, cmd, pool, lands) => ({ id, name, blurb, starter: true, cards: [{ q: 1, commander: true, def: cmd }, ...pool.map(d => ({ q: d.cmc >= 5 ? 1 : 2, def: d })), ...lands.map(([c, q]) => ({ q, def: LANDS[c] }))], tokens: TOK });
export const STARTERS = [
  deck('wh-forge', 'Kiln-Mother’s Forge', 'Big creatures, bigger fires', R[0], [...R.slice(1), ...REL], [['R', 13], ['G', 11]]),
  deck('wh-lamps', 'Keeper of Lamps', 'Fliers, card draw and exile', B[0], [...B.slice(1), ...REL], [['W', 12], ['U', 12]]),
  deck('wh-marsh', 'The Undermarsh', 'Drain everyone, slowly', D[0], [...D.slice(1), ...D.slice(1, 5), ...REL], [['B', 24]]),
];
