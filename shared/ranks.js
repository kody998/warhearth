// Ranks and how a game moves them. The server uses this to keep score, the browser to draw it.
// Points only ever come from finished games. There are two separate ladders: 'real' (games with at least two people) and 'npc' (you against computer players).
export const TIERS = [
  { id: 'apprentice', name: 'Apprentice', color: '#aab3c0' }, { id: 'conjurer', name: 'Conjurer', color: '#4fdc93' }, { id: 'sorcerer', name: 'Sorcerer', color: '#5fe3f5' }, { id: 'warlock', name: 'Warlock', color: '#ff7681' },
  { id: 'necromancer', name: 'Necromancer', color: '#b5e84a' }, { id: 'archmage', name: 'Archmage', color: '#83abff' }, { id: 'shadow', name: 'Shadow Wizard', color: '#c496ff' },
];
// Each rank's badge. The number goes up when a badge is drawn anew, so nobody keeps seeing the old one.
const DRAWN = { archmage: 2 }; export const badgeUrl = id => `assets/ranks/${id}${DRAWN[id] || ''}.webp`;
export const STEP = 100, WIDE = STEP * 3, TOP = WIDE * (TIERS.length - 1), BOARDS = { real: 'Real players', npc: 'Computer' };
const ROMAN = ['III', 'II', 'I'];
// Where a number of points stands: its tier, its step (III, then II, then I) and how far through that step.
export function rankOf(p) {
  p = Math.max(0, Math.round(p || 0)); const t = Math.min(TIERS.length - 1, Math.floor(p / WIDE)), T = TIERS[t], top = t === TIERS.length - 1, k = top ? 0 : Math.floor((p - t * WIDE) / STEP), lo = t * WIDE + (top ? 0 : k * STEP);
  return { ...T, t, k, top, step: top ? '' : ROMAN[k], title: top ? T.name : `${T.name} ${ROMAN[k]}`, lo, next: top ? null : lo + STEP, into: top ? 1 : (p - lo) / STEP, points: p, level: top ? TOP / STEP : t * 3 + k };
}
// Losing costs nothing at the bottom, half at the second tier and three quarters at the third. Above that you have to hold your own.
const SOFT = [0, .5, .75], ease = (p, d) => (d >= 0 ? d : d * (SOFT[rankOf(p).t] ?? 1)), K = 60, SIDE = .3, SPREAD = 800, LEAST = 10, WORST = -50;
const settle = (p, d) => { const q = Math.max(0, Math.round(p + ease(p, d))); return { was: p, now: q, d: q - p }; };
// People against each other. list: [{ id, p: points, place: 1 is first }], winner: the id that won, or null.
// Everyone is compared with everyone else. Being ahead of or behind the winner counts in full, and the order among the rest for less.
export function scoreReal(list, winner) {
  const out = {}; for (const a of list) { let d = 0; for (const b of list) if (b !== a) d += K * (a.id === winner || b.id === winner ? 1 : SIDE) * ((a.place < b.place ? 1 : a.place > b.place ? 0 : .5) - 1 / (1 + 10 ** ((b.p - a.p) / SPREAD))); if (a.id === winner) d = Math.max(LEAST, d); out[a.id] = settle(a.p, Math.max(WORST, d)); } return out;
}
// One person against computer players: more of them at the table make a win worth more.
export const scoreNpc = (p, won, bots, drawn) => settle(p, drawn ? 0 : won ? 5 + 10 * bots : -10);
// Everyone gets two turns before a game counts, unless it was won without anybody giving up.
export const counts = (turn, seats, gaveUp) => turn > seats * 2 || !gaveUp;
export const rate = b => (b?.n ? Math.round(b.w / b.n * 100) : 0);
export const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
// A player's key: 20 letters and digits without the ones that look alike. It is the whole of an account, so it stays private.
export const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', cleanKey = k => { k = String(k || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return k.length === 20 && [...k].every(c => ABC.includes(c)) ? k : null; };
export const newKey = () => { let s = ''; while (s.length < 20) for (const x of crypto.getRandomValues(new Uint8Array(32))) if (x < 248 && s.length < 20) s += ABC[x % 31]; return s; };
export const dashed = (k, n = 4) => k.replace(new RegExp(`(.{${n}})(?=.)`, 'g'), '$1-');
