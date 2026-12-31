// The places a table can stand. Each has three things on the table to play with, and everybody sitting there sees the same ones in the same spots.
export const ARENAS = {
  vault: { name: 'The Vault', ci: '', say: 'A treasure vault by candlelight.', top: ['Oak and Gold', 'Dark oak bound in gold.'], kit: ['candles', 'hoard', 'orb'], play: 'Blow out the candles, rattle the gold, wake the crystal ball.' },
  ember: { name: 'The Ember Forge', ci: 'R', say: 'A smithy inside a volcano.', top: ['Living Basalt', 'Black stone with fire in the cracks.'], kit: ['brazier', 'anvil', 'egg'], play: 'Change the color of the fire, strike the anvil, and see what happens if you keep bothering the dragon egg.' },
  tide: { name: 'The Drowned Dome', ci: 'U', say: 'An observatory at the bottom of the sea.', top: ['Sea Mosaic', 'Thousands of little stones, laid in waves.'], kit: ['clam', 'sphere', 'basin'], play: 'Tease the giant clam, spin the star globe, toss a coin in the wishing pool.' },
  crypt: { name: 'The Bone Crypt', ci: 'B', say: 'Green fire, old bones, a cold moon.', top: ['Silver and Bone', 'Cold slate, inlaid with silver and bone.'], kit: ['skulls', 'cauldron', 'coffin'], play: 'Make the skull chatter, stir the brew, and open the coffin if you dare.' },
  grove: { name: 'The Lantern Grove', ci: 'G', say: 'Giant trees on a warm night.', top: ['Great Tree', 'One slice of a giant tree, ring by ring.'], kit: ['mushrooms', 'lantern', 'bloom'], play: 'Play a tune on the mushrooms, let the fireflies out, wake the flower.' },
  dawn: { name: 'The Dawn Court', ci: 'W', say: 'White marble above the clouds.', top: ['Marble Sun', 'A sun of marble in deep blue stone.'], kit: ['bell', 'hourglass', 'scales'], play: 'Ring the bell, tip the scales, and turn the hourglass: it runs for exactly one minute.' },
};
export const PLACES = Object.keys(ARENAS), isPlace = x => typeof x === 'string' && Object.hasOwn(ARENAS, x);
// What a host may choose: one of the places, or a different one every game.
export const choice = x => (x === 'any' || isPlace(x) ? x : 'vault');
// The table comes with the room, unless the host wants another one in there. The things to play with stand on it, so they come along.
export const board = x => (x === 'any' || isPlace(x) ? x : 'own');
// Where the next game is played, and at which table. "Somewhere new" never goes to the same place twice in a row, and neither does a table that changes.
export function travel(s, rnd = Math.random) { const other = was => { const l = PLACES.filter(k => k !== was); return l[Math.floor(rnd() * l.length)]; }; s.place = s.arena === 'any' ? other(s.place) : choice(s.arena); retable(s, rnd); return s.place; }
// Only the table is another one: the room stays.
export function retable(s, rnd = Math.random) { const l = PLACES.filter(k => k !== s.top); if (board(s.table) === 'own') delete s.top; else s.top = s.table === 'any' ? l[Math.floor(rnd() * l.length)] : s.table; }
export const placeOf = s => (isPlace(s?.place) ? s.place : isPlace(s?.arena) ? s.arena : 'vault'), topOf = s => (isPlace(s?.top) ? s.top : placeOf(s));
// The gaps between the seats, seen from chair `me`: [angle, distance, which of the three things, size, number]. A gap has the same number and holds the same thing for everyone.
export function spots(n, me = 0) {
  const q = Math.PI / 2; me = Math.max(0, me); if (n < 2) return [[q, 14.6, 0, 1.25, 0], [-q, 14.6, 2, 1.2, 1], [q * 1.5, 14.4, 1, 1.1, 2], [-q * 1.5, 14.4, 0, 1.05, 3]];
  if (n === 2) return [.53, 1, 1.47, -1.47, -1, -.53].map((a, j) => { const id = me ? (j + 3) % 6 : j, far = j % 3 !== 1; return [a * q, far ? 15.1 : 14.4, [2, 1, 0][id % 3], far ? 1.12 : 1.2, id]; });
  return Array.from({ length: n }, (_, j) => { const id = (me - j - 1 + 2 * n) % n; return [(j + .5) * 2 * Math.PI / n, n === 3 ? 14.6 : 15.1, n === 4 ? [0, 1, 0, 2][id] : id % 3, n === 3 ? 1.3 : n === 4 ? 1.05 : n === 5 ? .92 : .8, id]; });
}
// Somebody touched thing `i`: which part of it, and how it stands now. Nothing else is passed on.
export function touch(m) { const n = (x, max) => (Number.isInteger(x) && x >= 0 && x <= max ? x : null), i = n(m?.i, 5), k = n(m?.k ?? 0, 15), v = n(m?.v ?? 0, 99); return i == null || k == null || v == null ? null : { i, k, v }; }
