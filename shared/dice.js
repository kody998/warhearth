// Dice you can throw. The physics of a twenty-sided die in a tray, the roll that decides who goes first, and the dice to choose from.
// The number itself always comes from whoever runs the game, so a throw can't be aimed. Every screen works out the same tumble from
// the same throw, looks which face comes up, and turns the die beforehand so that this face carries the number.
import { SETS, DEEP } from './rewards.js';
export const DICE = [
  ['shadow', 'Shadow Wizard', 'Violet glass, with the mob’s mark on the 20.'], ['vault', 'Vault Gold', 'Solid gold, a little scratched.'], ['money', 'Mob Money', 'Pressed from fresh banknotes.'],
  ['blood', 'Dragon’s Blood', 'Deep red, and still warm.'], ['obsidian', 'Obsidian', 'Black glass with gold numbers.'], ['bone', 'Old Bone', 'Best not to ask whose.'], ['frost', 'Frostheart', 'Ice that never melts.'],
  ['ember', 'Emberforged', 'Cracked black rock, burning inside.'], ['star', 'Starfall', 'A piece of the night sky.'], ['amethyst', 'Amethyst', 'Cut from a single purple crystal.'], ['elder', 'Elderwood', 'Carved from an old tree, with moss in the cuts.'],
  ['jade', 'Jade Idol', 'Smooth green jade and gold.'], ['rot', 'Grave Rot', 'It glows. Wash your hands.'], ['pearl', 'Moon Pearl', 'Changes color as it turns.'], ['storm', 'Stormcaller', 'Lightning in deep blue glass.'],
  ['mana', 'Five Colors', 'White, blue, black, red and green.'], ['brass', 'Clockwork', 'Riveted brass, gone green at the edges.'], ['moon', 'Blood Moon', 'Black marble with red veins.'], ['mithril', 'Mithril', 'Hammered silver.'], ['rose', 'Rose Quartz', 'Pale pink with rose gold.'],
  ['dragon', 'Dragonscale', 'Shed, not taken. Probably.'], ['void', 'Void Rift', 'Don’t look into the middle for long.'], ['stained', 'Cathedral Glass', 'Colored glass set in lead.'], ['tome', 'Old Spellbook', 'Bound in leather, tooled in gold.'], ['opal', 'Black Opal', 'Every color, hiding in the dark.'],
  ['rune', 'Runestone', 'The lines light up when it’s thrown.'], ['china', 'Porcelain', 'Painted by hand. Throw it gently.'], ['tiger', 'Tiger’s Eye', 'Bands of gold that follow you.'], ['lapis', 'Lapis', 'Deep blue with flecks of gold.'], ['sun', 'Sunforged', 'White gold, bright as noon.'],
  ['ooze', 'Ooze', 'Still bubbling.'], ['aurora', 'Northern Lights', 'Caught on the coldest night.'], ['damascus', 'Folded Steel', 'Folded a thousand times.'], ['royal', 'Royal Velvet', 'Crimson, with a gold border.'], ['amber', 'Amber', 'Older than the dragons.'],
  ['spirit', 'Spirit Glass', 'Somebody is in there.'], ['jester', 'Court Jester', 'It laughs when you roll a 1.'], ['potion', 'Mixed Potion', 'Nobody remembers what went in.'], ['turq', 'Turquoise', 'Desert stone with dark veins.'], ['foil', 'Foil', 'Shiny. Everyone wants one.'],
].map(([id, name, note]) => ({ id, name, note }));
// The ones you win. They're alive inside.
export const LIVE = SETS.map(s => ({ id: 'live-' + s.id, name: s.name, note: 'Alive inside. You won it.' })).concat(DEEP.map(s => ({ id: 'deep-' + s.id, name: s.name, note: 'Somebody lives in it.' }))), given = id => DICE.find(d => d.id === id) || LIVE.find(d => d.id === id);
export const someDie = (rnd = Math.random) => DICE[Math.floor(rnd() * DICE.length)].id;

// ---- dice players make themselves. One is written as a single line: what it's made of, its colors, its numbers, and where its pictures go.
// The pictures travel as one sheet that holds all twenty sides, so a die is never more than one picture to load.
export const MADE = [['smooth', 'Smooth'], ['marble', 'Marble'], ['swirl', 'Swirl'], ['crystal', 'Crystal'], ['smoke', 'Smoke'], ['glitter', 'Glitter'], ['cracks', 'Cracked'], ['night', 'Starry'], ['scales', 'Scales'], ['beaten', 'Hammered'], ['grain', 'Wood'], ['checks', 'Diamonds'], ['fade', 'Fade'], ['pair', 'Two-tone']];
export const FINISH = [['satin', 'Satin'], ['gloss', 'Glossy'], ['glass', 'Glass'], ['metal', 'Metal'], ['pearl', 'Pearl']], NUMS = [['old', 'Classic'], ['plain', 'Clean'], ['fine', 'Elegant'], ['roman', 'Roman'], ['gothic', 'Gothic']];
export const GLOW = 1, TRIM = 2, BARE = 4, GILT = 8, TINY = 16, HUGE = 32; // glowing numbers, a trim round each side, no number on a side with its own picture, metal numbers, small numbers, large ones
const OWN = /^own:([a-z]{2,10})\.([0-9a-f]{6})\.([0-9a-f]{6})\.([0-9a-f]{6})\.([0-9a-f]{6})\.([a-z]{3,6})\.([a-z]{3,6})\.(\d{1,2})(?:\.([nbe])([0-9a-f]{1,5})\.([^\s"'\\()]+))?$/, among = (l, k) => l.some(x => x[0] === k);
// `m` is the picture round the whole die: none, one big one, or the same on every side. `k` has a bit for each number whose side has a picture of its own.
export function readDie(v) {
  const x = typeof v === 'string' && v.startsWith('own:') && OWN.exec(v); if (!x) return null; const o = +x[8]; if (!(among(MADE, x[1]) || DICE.some(d => d.id === x[1])) || !among(FINISH, x[6]) || !among(NUMS, x[7]) || o > 63 || o >= TINY + HUGE) return null;
  const d = { p: x[1], a: '#' + x[2], b: '#' + x[3], n: '#' + x[4], t: '#' + x[5], f: x[6], s: x[7], o, m: 'n', k: 0, url: '' }; if (x[11]) { d.m = x[9]; d.k = parseInt(x[10], 16) & 0xfffff; d.url = x[11]; if (d.m === 'n' && !d.k) d.url = ''; } return d;
}
export const writeDie = (d, url = d.url) => `own:${[d.p, ...[d.a, d.b, d.n, d.t].map(c => c.slice(1).toLowerCase()), d.f, d.s, d.o].join('.')}${url && (d.m !== 'n' || d.k) ? `.${d.m}${d.k.toString(16)}.${url}` : ''}`;
// What a player asks to throw, once checked. `ok` says whether a picture's address may be shown; a die keeps everything else without it.
export function cleanDie(v, ok = () => true) { if (given(v)) return v; const d = readDie(v); return d ? writeDie(d, d.url && ok(d.url) ? d.url : '') : undefined; }
export const bareDie = v => { const d = readDie(v); return d?.url ? writeDie(d, '') : v; }, hasArt = v => !!readDie(v)?.url;
export const dieOf = id => given(id) || (readDie(id) ? { id, name: 'One of a kind', note: '' } : DICE[0]);

// ---- the shape: twelve corners, twenty faces, numbered like a real one (opposite sides add up to 21)
const T = (1 + Math.sqrt(5)) / 2, L = Math.sqrt(1 + T * T);
export const CORNERS = [[-1, T, 0], [1, T, 0], [-1, -T, 0], [1, -T, 0], [0, -1, T], [0, 1, T], [0, -1, -T], [0, 1, -T], [T, 0, -1], [T, 0, 1], [-T, 0, -1], [-T, 0, 1]].map(v => v.map(x => x / L));
export const FACES = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
export const NUMBERS = [1, 7, 15, 5, 13, 17, 19, 11, 18, 12, 16, 6, 14, 20, 8, 3, 9, 4, 2, 10];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], len = a => Math.sqrt(dot(a, a)), unit = a => mul(a, 1 / (len(a) || 1));
export const NORMALS = FACES.map(f => unit(f.reduce((s, i) => add(s, CORNERS[i]), [0, 0, 0])));
export const INNER = dot(NORMALS[0], CORNERS[FACES[0][0]]); // from the middle to a face, when a corner is 1 away
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qnorm = q => { const l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
export const turn = (q, v) => { const u = [q[0], q[1], q[2]], t = mul(cross(u, v), 2); return add(add(v, t, q[3]), cross(u, t)); };
// The shortest way from one direction to another.
export const between = (a, b) => { const d = dot(a, b); if (d < -.99999) { const x = Math.abs(a[0]) < .9 ? [1, 0, 0] : [0, 1, 0], c = unit(cross(a, x)); return [c[0], c[1], c[2], 0]; } const c = cross(a, b); return qnorm([c[0], c[1], c[2], 1 + d]); };
// Quaternion from three perpendicular axes.
const fromAxes = (x, y, z) => { const m = [x, y, z], tr = x[0] + y[1] + z[2]; if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; return qnorm([(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]); } const i = x[0] > y[1] && x[0] > z[2] ? 0 : y[1] > z[2] ? 1 : 2, j = (i + 1) % 3, k = (i + 2) % 3, s = Math.sqrt(1 + m[i][i] - m[j][j] - m[k][k]) * 2, q = [0, 0, 0, (m[j][k] - m[k][j]) / s]; q[i] = s / 4; q[j] = (m[j][i] + m[i][j]) / s; q[k] = (m[k][i] + m[i][k]) / s; return qnorm(q); };
const frame = (f, corner) => { const y = NORMALS[f], v = CORNERS[FACES[f][corner]], z = unit(add(v, y, -dot(v, y))); return [cross(y, z), y, z]; };
// Which way up a number reads: towards the first corner of its face.
export const headOf = f => frame(f, 0)[2];
// The turn of the whole die that puts one face exactly where another one is. There are three; `corner` says which.
export function swap(from, to, corner = 0) { const a = fromAxes(...frame(from, 0)), b = fromAxes(...frame(to, corner)); return qmul(b, [-a[0], -a[1], -a[2], a[3]]); }
export const faceUp = q => { let best = 0, y = -2; NORMALS.forEach((n, i) => { const k = turn(q, n)[1]; if (k > y) { y = k; best = i; } }); return best; };

// ---- the throw
export const TRAY = 5.3, SIZE = 1.12; // inside of the tray, and corner to middle of a die
const G = 54, DT = 1 / 240, KEEP = 4, num = (x, a, b) => (Number.isFinite(+x) ? Math.min(b, Math.max(a, +x)) : 0), r3 = x => Math.round(x * 1000) / 1000;
// What a player's hand did, seen from their own chair: x to the right, z towards them, y up from the floor of the tray.
export function tidy(v) { const a = Array.isArray(v) && v.length === 13 ? v : null; if (!a) return null; const p = [num(a[0], -9, 9), num(a[1], 1.4, 9), num(a[2], -9, 14)], u = [num(a[3], -46, 46), num(a[4], -30, 14), num(a[5], -46, 46)], w = [num(a[6], -40, 40), num(a[7], -40, 40), num(a[8], -40, 40)]; let q = a.slice(9).map(x => num(x, -1, 1)); q = Math.hypot(...q) < .1 ? [0, 0, 0, 1] : qnorm(q); return [...p, ...u, ...w, ...q].map(r3); }
// A fair, ordinary throw: for computer players, and for anyone who only taps.
export function toss(rnd = Math.random, k = 1) { const R = (a, b) => a + rnd() * (b - a), x = R(-2.4, 2.4), side = R(-1, 1) * 5; return tidy([x, R(3, 4.2), R(7.4, 8.6), -x * .9 + side, R(-1, 3), -R(17, 25) * k, -R(9, 20) * k, R(-9, 9), -x * 3 + R(-8, 8), R(-1, 1), R(-1, 1), R(-1, 1), R(-1, 1)]); }
// Follows one die until it lies still. `others` are dice already lying there, as [x, z]; `room` is how far it may roll from the middle.
export function fling(v, others = [], room = TRAY) {
  let [p, u, w, q] = [v.slice(0, 3), v.slice(3, 6), v.slice(6, 9), qnorm(v.slice(9, 13))]; const S = SIZE, I = .4 * S * S * .8, path = [], hits = [], wall = room - .06; let inside = false, still = 0, t = 0, quiet = 0;
  // However it is thrown, it comes down inside the tray.
  { const fall = (u[1] + Math.sqrt(u[1] * u[1] + 2 * G * Math.max(.2, p[1] - S))) / G, x = p[0] + u[0] * fall, z = p[2] + u[2] * fall, l = Math.sqrt(x * x + z * z), max = room * .5; if (l > max || p[2] + u[2] * fall > room * .6) { const k = Math.min(1, max / (l || 1)), tx = x * k, tz = z * k, gx = (tx - p[0]) / fall, gz = (tz - p[2]) / fall, need = Math.sqrt(gx * gx + gz * gz) || 1, had = Math.sqrt(u[0] * u[0] + u[2] * u[2]), f = Math.max(1, Math.min(had / need, 1.7)); u[0] = gx * f; u[2] = gz * f; } }
  const hit = (kind, power) => { if (power < 1.6 || t - quiet < .025) return; quiet = t; hits.push({ t, power, kind }); };
  const push = (r, n, vn, bounce, mu, kind) => { // one bump at one corner
    const rn = cross(r, n), j = -(1 + (vn < -3 ? bounce : 0)) * vn / (1 + dot(rn, rn) / I); u = add(u, n, j); w = add(w, rn, j / I); if (vn < -1.6) hit(kind, -vn); if (!mu) return;
    const c = add(u, cross(w, r)), s = add(c, n, -dot(c, n)), l = len(s); if (l < 1e-4) return; const d = mul(s, -1 / l), rd = cross(r, d), k = Math.min(mu * j, l / (1 + dot(rd, rd) / I)); u = add(u, d, k); w = add(w, rd, k / I);
  };
  for (let i = 0; i < 240 * 3.4; i++, t += DT) {
    if (i % KEEP === 0) path.push([...p, ...q].map(Math.fround)); u[1] -= G * DT; let low = 0, touch = 0, out = 0; const R = CORNERS.map(c => mul(turn(q, c), S));
    for (let k = 0; k < 4; k++) for (const r of R) {
      const y = p[1] + r[1]; if (y < .012) { low = Math.min(low, y + .006); if (!k) touch++; const vn = u[1] + w[2] * r[0] - w[0] * r[2]; if (vn < 0) push(r, [0, 1, 0], vn, .55, .3, 0); }
      if (inside) { const x = p[0] + r[0], z = p[2] + r[2], l = Math.sqrt(x * x + z * z); if (l > wall) { out = Math.max(out, l - wall); const n = [-x / l, 0, -z / l], vn = dot(add(u, cross(w, r)), n); if (vn < 0) push(r, n, vn, .5, .04, 1); } }
    }
    if (!inside && Math.sqrt(p[0] * p[0] + p[2] * p[2]) < wall - S) inside = true;
    if (inside) for (const o of others) { const dx = p[0] - o[0], dz = p[2] - o[1], dy = p[1] - S * INNER, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, m = S * 1.98; if (l >= m) continue; const n = unit([dx / l, Math.max(0, dy / l) * .6, dz / l]), vn = dot(u, n); if (vn < 0) { u = add(u, n, -1.45 * vn); w = add(w, [n[2], 0, -n[0]], -vn * .5); if (vn < -1.6) hit(2, -vn); } p = add(p, n, (m - l) * .3); }
    if (low < 0) p[1] -= low * .4; if (out > 0) { const l = Math.sqrt(p[0] * p[0] + p[2] * p[2]) || 1; p[0] -= p[0] / l * out * .5; p[2] -= p[2] / l * out * .5; }
    if (touch) { const k = 1 - DT * .9; w = mul(w, k); u = [u[0] * (1 - DT * .5), u[1], u[2] * (1 - DT * .5)]; }
    // Nearly still: it tips the rest of the way onto a face, and away from the wall it leans on.
    if (touch && dot(w, w) < 40 && dot(u, u) < 30) { const f = faceUp(q), n = turn(q, NORMALS[f]); w = add(mul(w, 1 - DT * 3), cross(n, [0, 1, 0]), 90 * DT); const l = Math.sqrt(p[0] * p[0] + p[2] * p[2]); if (l > wall - S * .98) u = add(u, [-p[0] / l, 0, -p[2] / l], 14 * DT); for (const o of others) { const dx = p[0] - o[0], dz = p[2] - o[1], d = Math.sqrt(dx * dx + dz * dz) || 1; if (d < S * 2.05) u = add(u, [dx / d, 0, dz / d], 20 * DT); } }
    p = add(p, u, DT); q = qnorm(add4(q, qmul([w[0], w[1], w[2], 0], q), DT / 2));
    const calm = dot(u, u) < .2 && dot(w, w) < .5; still = calm && touch >= 2 ? still + 1 : 0; if (still > 14 && turn(q, NORMALS[faceUp(q)])[1] > .996) break;
  }
  // The last breath: flat on the leather, exactly.
  const f = faceUp(q), up = turn(q, NORMALS[f]), q1 = qmul(between(up, [0, 1, 0]), q), p0 = p; for (let k = 1; k <= 8; k++) { const x = k / 8; path.push([p0[0], p0[1] + (S * INNER - p0[1]) * x, p0[2], ...qnorm(mix4(q, q1, x))].map(Math.fround)); }
  return { path, step: DT * KEEP, time: (path.length - 1) * DT * KEEP, hits, face: f, q: q1, at: [p0[0], p0[2]] };
}
const add4 = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k, a[3] + b[3] * k], mix4 = (a, b, x) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return a.map((v, i) => v * (1 - x) + b[i] * s * x); };
// How the die has to be turned beforehand so that it ends with `n` on top, reading as upright as it can for someone looking along -z (after `seat`, the thrower's place at the table).
export function dress(roll, n, seat = [0, 0, 0, 1]) { const from = NUMBERS.indexOf(n); let best = null, k = -9; for (let c = 0; c < 3; c++) { const fix = swap(from, roll.face, c), z = turn(seat, turn(qmul(roll.q, fix), headOf(from)))[2]; if (-z > k) { k = -z; best = fix; } } return best; }

// ---- who goes first
// Everyone rolls a d20 and the highest roll starts. Players who tie for highest roll again.
// With `winner` given (the rules engine has already drawn one, at random), the fair rolls are dealt out so that this player has the highest. Every player is equally likely to be drawn, so nobody's chances change.
export function rollOff(order, winner = null, rnd = Math.random) {
  const rounds = []; let who = [...order]; for (;;) { const r = Object.fromEntries(who.map(i => [i, 1 + Math.floor(rnd() * 20)])); rounds.push(r); const top = Math.max(...Object.values(r)); who = who.filter(i => r[i] === top); if (who.length < 2) break; }
  const got = who[0], to = winner && order.includes(winner) ? winner : got, name = i => (i === got ? to : i === to ? got : i); return { rounds: rounds.map(r => Object.fromEntries(Object.entries(r).map(([i, n]) => [name(i), n]))), winner: to };
}
// After a tie there's a breath before the next throw counts. It has to be shorter than the .7 s the screen takes to put the die back in your hand (roller.js).
const WAIT = 30000, SLOW = 90000, LAND = 3400, BREATH = 400;
export function openRolls(s, winner, now = Date.now(), rnd = Math.random) { const { rounds, winner: w } = rollOff(s.order, winner, rnd); s.first = { id: s.first?.id || 1 + Math.floor(rnd() * 1e9), rounds, winner: w, k: 0, who: Object.keys(rounds[0]), got: {}, thrown: {}, here: {}, at: now, done: 0 }; return s.first; }
// The table is laid out, but the rules engine hasn't said yet who starts.
export function holdRolls(s, rnd = Math.random) { s.first = { id: 1 + Math.floor(rnd() * 1e9), k: 0, who: [...s.order], got: {}, thrown: {}, here: {} }; }
// What one player may see: dice that have left the hand, and what their own will show, so that it can fly without waiting for the network.
export const seeRolls = (f, pid) => (f ? { id: f.id, k: f.k, who: f.who, got: f.got, thrown: f.thrown, wait: !f.rounds, mine: f.rounds?.[f.k][pid] } : null);
// Somebody's screen shows the tray, so the clock may start for them.
export function atTray(s, pid, now = Date.now()) { const f = s.first; if (f?.rounds && !f.here[pid]) f.here[pid] = now; }
export function throwDie(s, pid, v, ev, now = Date.now(), rnd = Math.random) {
  const f = s.first; if (!f?.rounds || f.done || !f.who.includes(pid) || f.got[pid]) return 'There’s no die for you to throw right now.'; if (now < (f.open || 0)) return 'One moment. The dice are being picked up.';
  const n = f.rounds[f.k][pid], t = tidy(v) || toss(rnd); f.got[pid] = n; f.thrown[pid] = t; f.last = now; ev.push({ e: 'throw', pid, r: n, v: t, k: f.k });
  if (f.who.every(i => f.got[i])) { f.done = now + LAND; f.over = f.k + 1 >= f.rounds.length; }
}
// Computer players throw a moment after a person has, and nobody can keep the table waiting. Returns the winner once it's settled.
export function rollTick(s, ev, now = Date.now(), rnd = Math.random) {
  const f = s.first; if (!f?.rounds) return null; if (f.done) { if (now < f.done) return null; if (f.over) { const i = s.order.indexOf(f.winner), w = [...s.order.slice(i), ...s.order.slice(0, i)].find(x => !s.players[x].out) || f.winner; s.first = null; ev.push({ e: 'first', pid: w }); return w; } Object.assign(f, { k: f.k + 1, got: {}, thrown: {}, done: 0, open: now + BREATH, at: now, last: 0 }); f.who = Object.keys(f.rounds[f.k]); for (const i in f.here) f.here[i] = now; ev.push({ e: 'again', who: f.who }); return null; }
  if (now < (f.open || 0)) return null; const here = Object.values(f.here), seen = here.length ? Math.min(...here) : 0, people = f.who.filter(i => !s.players[i].bot), lead = f.last || (!people.length ? (seen || f.at) + 500 : seen && now - seen > 9000 && f.who.length > people.length ? now : 0);
  f.who.forEach((i, n) => { if (f.got[i]) return; const p = s.players[i], due = p.bot ? lead && lead + 420 + n * 260 : !p.connected || p.out ? f.at + 9000 : f.here[i] ? f.here[i] + WAIT : f.at + SLOW; if (due && now >= due && (!p.bot || !ev.length)) throwDie(s, i, null, ev, now, rnd); }); return null;
}
