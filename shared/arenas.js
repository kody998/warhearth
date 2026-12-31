// The places a table can stand. Each has three things on the table to play with, and everybody sitting there sees the same ones in the same spots.
export const ARENAS = {
  vault: { name: 'The Vault', ci: '', say: 'A treasure vault by candlelight.', kit: ['candles', 'hoard', 'orb'], play: 'Blow out the candles, rattle the gold, wake the crystal ball.' },
  ember: { name: 'The Ember Forge', ci: 'R', say: 'A smithy inside a volcano.', kit: ['brazier', 'anvil', 'egg'], play: 'Change the color of the fire, strike the anvil, and see what happens if you keep bothering the dragon egg.' },
  tide: { name: 'The Drowned Dome', ci: 'U', say: 'An observatory at the bottom of the sea.', kit: ['clam', 'sphere', 'basin'], play: 'Tease the giant clam, spin the star globe, toss a coin in the wishing pool.' },
  crypt: { name: 'The Bone Crypt', ci: 'B', say: 'Green fire, old bones, a cold moon.', kit: ['skulls', 'cauldron', 'coffin'], play: 'Make the skull chatter, stir the brew, and open the coffin if you dare.' },
  grove: { name: 'The Lantern Grove', ci: 'G', say: 'Giant trees on a warm night.', kit: ['mushrooms', 'lantern', 'bloom'], play: 'Play a tune on the mushrooms, let the fireflies out, wake the flower.' },
  dawn: { name: 'The Dawn Court', ci: 'W', say: 'White marble above the clouds.', kit: ['bell', 'hourglass', 'scales'], play: 'Ring the bell, tip the scales, and turn the hourglass: it runs for exactly one minute.' },
};
export const PLACES = Object.keys(ARENAS), isPlace = x => typeof x === 'string' && Object.hasOwn(ARENAS, x);
// What a host may choose: one of the places, or a different one every game.
export const choice = x => (x === 'any' || isPlace(x) ? x : 'vault');
// Where the next game is played. "Somewhere new" never goes to the same place twice in a row.
export function travel(s, rnd = Math.random) { const l = PLACES.filter(k => k !== s.place); s.place = s.arena === 'any' ? l[Math.floor(rnd() * l.length)] : choice(s.arena); return s.place; }
export const placeOf = s => (isPlace(s?.place) ? s.place : isPlace(s?.arena) ? s.arena : 'vault');
// The gaps between the seats, seen from chair `me`: [angle, distance, which of the three things, size, number]. A gap has the same number and holds the same thing for everyone.
export function spots(n, me = 0) {
  const q = Math.PI / 2; me = Math.max(0, me); if (n < 2) return [[q, 14.6, 0, 1.25, 0], [-q, 14.6, 2, 1.2, 1], [q * 1.5, 14.4, 1, 1.1, 2], [-q * 1.5, 14.4, 0, 1.05, 3]];
  if (n === 2) return [.53, 1, 1.47, -1.47, -1, -.53].map((a, j) => { const id = me ? (j + 3) % 6 : j, far = j % 3 !== 1; return [a * q, far ? 15.1 : 14.4, [2, 1, 0][id % 3], far ? 1.12 : 1.2, id]; });
  return Array.from({ length: n }, (_, j) => { const id = (me - j - 1 + 2 * n) % n; return [(j + .5) * 2 * Math.PI / n, n === 3 ? 14.6 : 15.1, n === 4 ? [0, 1, 0, 2][id] : id % 3, n === 3 ? 1.3 : n === 4 ? 1.05 : n === 5 ? .92 : .8, id]; });
}
// Somebody touched thing `i`: which part of it, and how it stands now. Nothing else is passed on.
export function touch(m) { const n = (x, max) => (Number.isInteger(x) && x >= 0 && x <= max ? x : null), i = n(m?.i, 5), k = n(m?.k ?? 0, 15), v = n(m?.v ?? 0, 99); return i == null || k == null || v == null ? null : { i, k, v }; }
