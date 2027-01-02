// What playing gets you: eight paintings that come alive, six worlds with real depth, and eight creatures that won't stay on their card. Paintings and worlds are a playmat, a card back and a die. Shared by the page, the server and the tests.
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
// The worlds under the glass (public/js/worlds.js). There's one for every rank above the first. `say` is what it does at the table.
export const DEEP = [
  { id: 'clockwork', name: 'The Great Clock', from: 'The works of a clock as big as a table', say: 'Its hands show the real time. It strikes when your turn comes and races when you attack.' },
  { id: 'grove', name: 'The Listening Oak', from: 'The hollow under the oldest tree there is', say: 'It opens its eyes on your turn, sends its roots at whoever you attack, and blossoms when you gain life.' },
  { id: 'kraken', name: 'What the Ships Met', from: 'The bottom of the sea, and who lives there', say: 'It wakes on your turn, slams its arms over the edge when you attack, and pulls them in when it’s hurt.' },
  { id: 'boneyard', name: 'Unquiet Graves', from: 'Graves that nobody closed', say: 'Its eyes light up on your turn, and its hands come for every creature of yours that dies.' },
  { id: 'stars', name: 'The Open Sky', from: 'A hole in the table, with everything behind it', say: 'The planets keep turning. A comet flies when you attack, and they all line up for your commander.' },
  { id: 'dragon', name: 'The Dragon’s Hoard', from: 'A dragon asleep on its gold', say: 'It watches what you play. It rears up and breathes fire when you attack, and growls when you’re hit.' },
];
// Who lives on the sleeves that won't stay closed (public/js/beasts.js). `say` is what they do, `glow` the color of their sparks.
export const POPS = [
  // Everybody has this one from their first game. Its moon fills up as you finish more: the later ones are the same sleeve, further along, and you wear whichever you like.
  { id: 'tide', name: 'Tideglass', phase: 'First light', from: 'A window that somebody took off a ship. The sea came with it', say: 'Tap it and the whale leaps out of the window, over the edge, and back into the sea.', glow: '#8fe9dc', games: 0 },
  { id: 'tide-2', of: 'tide', name: 'Tideglass', phase: 'Half tide', from: 'The moon is half full, and the marks on its back begin to shine', say: 'The water is higher now. Tap it and the whale leaps.', glow: '#b9f2e0', games: 3 },
  { id: 'tide-3', of: 'tide', name: 'Tideglass', phase: 'High tide', from: 'A full moon, lights in the sky, and it isn’t alone any more', say: 'Every mark shines, and a calf swims along. Tap it and they both leap.', glow: '#ffeac5', games: 10 },
  { id: 'mimic', name: 'Hungry Hoard', from: 'A treasure chest with very good teeth', say: 'Tap it and it opens wide. It spits out its gold, then bites.', glow: '#ffcf5a', games: 1, rank: 1 },
  { id: 'hydra', name: 'Hydra’s Brood', from: 'Cut one off, and two grow back', say: 'It grows another head every time you tap it, and every time you’re hit.', glow: '#7dff6a', games: 6, rank: 2 },
  { id: 'lich', name: 'The Restless Grave', from: 'A king who read his own gravestone and didn’t like it', say: 'He climbs out, and laughs so hard that his crown comes off.', glow: '#4dffb0', games: 14, rank: 2 },
  { id: 'lurker', name: 'Deepgrasp', from: 'It came up with the wreck, and kept it', say: 'It watches you. Tap it and it rears up and slams the table.', glow: '#4fe0ff', games: 24, rank: 3 },
  { id: 'tome', name: 'The Watching Tome', from: 'It reads you first', say: 'It opens by itself, and the words fly out. Then it slams shut.', glow: '#c58bff', games: 36, rank: 4 },
  { id: 'seraph', name: 'Seraph’s Vigil', from: 'Six hundred years over one sword', say: 'The wings open, and there’s light.', glow: '#ffe7a0', games: 55, rank: 5 },
  { id: 'wyrm', name: 'Emberwyrm', from: 'The last thing many heroes saw', say: 'It follows you with its eyes. Tap it and it breathes fire.', glow: '#ff7a2a', games: 80, rank: 6 },
];
export const KINDS = { mat: ['Playmat', 'playmats'], sleeve: ['Card back', 'card backs'], die: ['Die', 'dice'] };
// A win against computer players is one point, a win against people is three.
export const REAL = 3, pointsOf = r => (r?.npc?.w || 0) + REAL * ((r?.real?.w || 0) + (r?.fun?.w || 0));
// The other ways to win something: [what the record says, what it takes, in words].
const FEATS = {
  run: [r => Math.max(r?.real?.best || 0, r?.npc?.best || 0, r?.fun?.best || 0), n => `Win ${n} games in a row`], people: [r => (r?.real?.w || 0) + (r?.fun?.w || 0), n => `Win ${n} games against people`],
  cmds: [r => r?.cw || 0, n => `Win with ${n} different commanders`], cup: [r => r?.cups?.length || 0, () => 'Finish a league month in the top three'],
  games: [r => (r?.real?.n || 0) + (r?.npc?.n || 0) + (r?.fun?.n || 0), n => `Finish ${n} game${n === 1 ? '' : 's'}`], // won or lost, against anybody
  rank: [r => rankOf(r?.top?.real ?? r?.real?.top ?? 0).t, n => `Reach ${TIERS[n].name} against people`], // the best you've ever been: a prize is never taken back
};
const at = (set, kind, need) => ({ id: `${kind}:${set}`, kind, set, v: kind === 'die' ? 'live-' + set : 'live:' + set, need });
// Each world comes whole with a rank, on either ladder, or piece by piece for the games you finish: the die, then the card back, then the playmat.
const under = (set, rank, ...games) => ['die', 'sleeve', 'mat'].map((kind, i) => ({ ...at(set, kind, { games: games[i], rank }), v: (kind === 'die' ? 'deep-' : 'deep:') + set, deep: true }));
const loose = POPS.map(p => ({ id: 'sleeve:' + p.id, kind: 'sleeve', set: p.id, v: 'pop:' + p.id, need: { games: p.games, ...(p.rank && { rank: p.rank }) }, pop: true })).sort((a, b) => a.need.games - b.need.games);
export const best = r => rankOf(Math.max(r?.top?.real ?? r?.real?.top ?? 0, r?.top?.npc ?? r?.npc?.top ?? 0)).t;
// In the order they come. `points` are earned with every win. The others are for something special.
export const PRIZES = [
  at('vesuvius', 'sleeve', { points: 1 }), at('moonlight', 'mat', { points: 3 }), at('vesuvius', 'die', { points: 5 }), at('twilight', 'sleeve', { points: 8 }), at('shipwreck', 'mat', { points: 11 }), at('lava', 'die', { points: 15 }), at('moonlight', 'sleeve', { points: 19 }), at('twilight', 'mat', { points: 24 }),
  at('shipwreck', 'die', { points: 29 }), at('stormplains', 'sleeve', { points: 35 }), at('vesuvius', 'mat', { points: 42 }), at('moonlight', 'die', { points: 50 }), at('shipwreck', 'sleeve', { points: 58 }), at('stormplains', 'mat', { points: 67 }), at('twilight', 'die', { points: 77 }), at('lava', 'mat', { points: 90 }),
  at('stormplains', 'die', { run: 3 }), at('lava', 'sleeve', { run: 5 }), at('islandofthedead', 'sleeve', { cmds: 5 }), at('islandofthedead', 'mat', { cmds: 12 }), at('islandofthedead', 'die', { people: 5 }), at('stormdragon', 'sleeve', { people: 10 }), at('stormdragon', 'die', { rank: 4 }), at('stormdragon', 'mat', { cup: 1 }),
  ...under('clockwork', 1, 1, 3, 5), ...under('grove', 2, 10, 15, 20), ...under('kraken', 3, 28, 34, 40), ...under('boneyard', 4, 50, 57, 65), ...under('stars', 5, 78, 86, 95), ...under('dragon', 6, 110, 130, 150), ...loose,
];
export const setNamed = id => [...SETS, ...DEEP, ...POPS].find(s => s.id === id), nameOf = p => { const s = setNamed(p.set); return s.phase ? `${s.name}: ${s.phase}` : s.name; }, prizeOf = (kind, v) => PRIZES.find(p => p.kind === kind && p.v === (v?.id || v)) || null;
// How far somebody is with one: [so far, needed].
export function progress(p, r) { const [k, n] = Object.entries(p.need)[0], have = k === 'points' ? pointsOf(r) : (p.deep || p.pop) && (best(r) >= p.need.rank || r?.own?.includes(p.set)) ? n : FEATS[k][0](r); return [Math.min(have, n), n]; }
export const has = (p, r) => { const [a, b] = progress(p, r); return a >= b; };
export const won = r => PRIZES.filter(p => has(p, r));
export const howTo = p => { const [k, n] = Object.entries(p.need)[0]; return !n ? 'Yours from the start' : k === 'points' ? (n === 1 ? 'Win your first game' : `${n} points`) : p.need.rank && k === 'games' ? `Reach ${TIERS[p.need.rank].name}, or ${FEATS[k][1](n).toLowerCase()}` : FEATS[k][1](n); };
// The next one on the path.
export const nextUp = r => PRIZES.find(p => p.need.points && !has(p, r)) || null;
// The next piece of a world: the one that takes the fewest games from here.
export const nextDeep = r => PRIZES.filter(p => p.deep && !has(p, r)).sort((a, b) => a.need.games - b.need.games)[0] || null;
// The next creature.
export const nextPop = r => PRIZES.find(p => p.pop && !has(p, r)) || null;
export const newly = (before, after) => PRIZES.filter(p => !has(p, before) && has(p, after));
// May this player wear this? Everything that isn't a prize is anybody's.
export const mayWear = (kind, v, r) => { const p = prizeOf(kind, v); return p ? has(p, r) : !/^(?:live|deep|pop)[:-]/.test(String(v?.id || v || '')); };
