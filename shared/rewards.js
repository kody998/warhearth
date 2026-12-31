// What winning gets you: eight paintings that come alive, each as a playmat, a card back and a die. Shared by the page, the server and the tests.
// Nothing is bought and nothing is left to luck. What you've won is worked out from the record the server keeps of your games, so it's yours on every device, and it can't be faked.
import { rankOf, TIERS } from './ranks.js';
// sparks, flash: how strong. spark: their color.
export const SETS = [
  { id: 'vesuvius', name: 'Midnight Eruption', from: 'after Mount Vesuvius at Midnight, Albert Bierstadt, 1868', sparks: 1.6, spark: [1, .42, .1], flash: .5 },
  { id: 'moonlight', name: 'Moonlit Harbor', from: 'after Moonlight, Claude-Joseph Vernet, 1772', sparks: .9, spark: [1, .5, .16] },
  { id: 'twilight', name: 'Burning Sky', from: 'after Twilight in the Wilderness, Frederic Edwin Church, 1860' },
  { id: 'lava', name: 'River of Fire', from: 'after An Eruption of Vesuvius, Johan Christian Dahl, 1824', sparks: 1.7, spark: [1, .46, .08] },
  { id: 'shipwreck', name: 'Shipwreck Storm', from: 'after The Shipwreck, Claude-Joseph Vernet, 1772', flash: 1 },
  { id: 'stormplains', name: 'Thunder on the Plains', from: 'after The Impending Storm, Albert Bierstadt, 1869', flash: 1.05 },
  { id: 'stormdragon', name: 'The Dragon Wakes', from: 'after Dragon, Soga Nichokuan, early 1600s', sparks: .55, spark: [1, .5, .12] },
  { id: 'islandofthedead', name: 'Island of the Dead', from: 'after Island of the Dead, Arnold Böcklin, 1880', sparks: .75, spark: [.25, .95, .72] },
];
export const KINDS = { mat: ['Playmat', 'playmats'], sleeve: ['Card back', 'card backs'], die: ['Die', 'dice'] };
// A win against computer players is one point, a win against people is three.
export const REAL = 3, pointsOf = r => (r?.npc?.w || 0) + REAL * (r?.real?.w || 0);
// The other ways to win something: [what the record says, what it takes, in words].
const FEATS = {
  run: [r => Math.max(r?.real?.best || 0, r?.npc?.best || 0), n => `Win ${n} games in a row`], people: [r => r?.real?.w || 0, n => `Win ${n} games against people`],
  cmds: [r => r?.cw || 0, n => `Win with ${n} different commanders`], cup: [r => r?.cups?.length || 0, () => 'Finish a league month in the top three'],
  rank: [r => rankOf(r?.top?.real ?? r?.real?.top ?? 0).t, n => `Reach ${TIERS[n].name} against people`], // the best you've ever been: a prize is never taken back
};
const at = (set, kind, need) => ({ id: `${kind}:${set}`, kind, set, v: kind === 'die' ? 'live-' + set : 'live:' + set, need });
// In the order they come. `points` are earned with every win. The others are for something special.
export const PRIZES = [
  at('vesuvius', 'sleeve', { points: 1 }), at('moonlight', 'mat', { points: 3 }), at('vesuvius', 'die', { points: 5 }), at('twilight', 'sleeve', { points: 8 }), at('shipwreck', 'mat', { points: 11 }), at('lava', 'die', { points: 15 }), at('moonlight', 'sleeve', { points: 19 }), at('twilight', 'mat', { points: 24 }),
  at('shipwreck', 'die', { points: 29 }), at('stormplains', 'sleeve', { points: 35 }), at('vesuvius', 'mat', { points: 42 }), at('moonlight', 'die', { points: 50 }), at('shipwreck', 'sleeve', { points: 58 }), at('stormplains', 'mat', { points: 67 }), at('twilight', 'die', { points: 77 }), at('lava', 'mat', { points: 90 }),
  at('stormplains', 'die', { run: 3 }), at('lava', 'sleeve', { run: 5 }), at('islandofthedead', 'sleeve', { cmds: 5 }), at('islandofthedead', 'mat', { cmds: 12 }), at('islandofthedead', 'die', { people: 5 }), at('stormdragon', 'sleeve', { people: 10 }), at('stormdragon', 'die', { rank: 4 }), at('stormdragon', 'mat', { cup: 1 }),
];
export const setNamed = id => SETS.find(s => s.id === id), nameOf = p => setNamed(p.set).name, prizeOf = (kind, v) => PRIZES.find(p => p.kind === kind && p.v === (v?.id || v)) || null;
// How far somebody is with one: [so far, needed].
export function progress(p, r) { const [k, n] = Object.entries(p.need)[0], have = k === 'points' ? pointsOf(r) : FEATS[k][0](r); return [Math.min(have, n), n]; }
export const has = (p, r) => { const [a, b] = progress(p, r); return a >= b; };
export const won = r => PRIZES.filter(p => has(p, r));
export const howTo = p => { const [k, n] = Object.entries(p.need)[0]; return k === 'points' ? (n === 1 ? 'Win your first game' : `${n} points`) : FEATS[k][1](n); };
// The next one on the path.
export const nextUp = r => PRIZES.find(p => p.need.points && !has(p, r)) || null;
export const newly = (before, after) => PRIZES.filter(p => !has(p, before) && has(p, after));
// May this player wear this? Everything that isn't a prize is anybody's.
export const mayWear = (kind, v, r) => { const p = prizeOf(kind, v); return p ? has(p, r) : !/^live[:-]/.test(String(v?.id || v || '')); };
