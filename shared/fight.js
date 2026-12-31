// Works out a fight before it happens: who dies, what gets through, and what life is left. The table uses it to show what a block
// would do, and tables without the rules engine use it to deal the damage, so what you're shown is what you get.
// It knows the rules that decide most fights. Tricks, shields and "whenever" effects can still change things, so it's a forecast.
import { has, shielded } from './rules.js';

const words = c => (c.kw || []).map(x => String(x).toLowerCase());
const fighter = (s, c, size) => { const q = size(s, c) || { p: 0, t: 0 }, k = w => has(s, c, w), tox = words(c).map(x => /^toxic (\d+)/.exec(x)).find(Boolean); return { iid: c.iid, c, p: Math.max(0, q.p), t: q.t - (c.dmg || 0), took: 0, minus: 0, hurt: false, fs: k('first strike'), ds: k('double strike'), dt: k('deathtouch'), tr: k('trample'), ind: k('indestructible'), ll: k('lifelink'), inf: k('infect'), wit: k('wither') || k('infect'), tox: tox ? +tox[1] : 0 }; };
const dead = u => u.t - u.minus <= 0 || !u.ind && (u.hurt || u.took >= u.t - u.minus);
const strike = (s, from, to, n) => { if (n <= 0 || shielded(s, to.c, from.c)) return 0; if (from.wit) to.minus += n; else to.took += n; if (from.dt) to.hurt = true; return n; };

// One attacker against whoever stands in its way. `best` lets the attacker finish off the easiest blockers first, as a person would.
function duel(s, A, B, best) {
  const out = { through: [], heal: 0, back: 0, on: {}, by: {}, kills: [], dies: false }, two = [A, ...B].some(u => u.fs || u.ds), stopped = B.length > 0;
  for (const early of two ? [true, false] : [false]) {
    const hits = u => !dead(u) && (early ? u.fs || u.ds : !two || u.ds || !u.fs), power = u => Math.max(0, u.p - u.minus), live = B.filter(u => !dead(u)), blows = [];
    if (hits(A)) {
      let left = power(A); if (!stopped) blows.push(() => { out.through.push(left); if (A.ll) out.heal += left; }); else {
        const need = u => (A.dt ? 1 : Math.max(1, u.t - u.minus - u.took)), last = u => (u.ind || shielded(s, u.c, A.c) ? 1e6 : 0) + need(u), order = best ? [...live].sort((x, y) => last(x) - last(y)) : live, give = [];
        order.forEach((u, i) => { const n = i === order.length - 1 && !A.tr ? left : Math.min(left, need(u)); give.push([u, n]); left -= n; }); const over = A.tr ? left : 0; blows.push(() => { let sum = over; for (const [u, n] of give) { const d = strike(s, A, u, n); if (d) out.on[u.iid] = (out.on[u.iid] || 0) + d; sum += d; } if (over) out.through.push(over); if (A.ll) out.heal += sum; });
      }
    }
    for (const u of live) if (hits(u)) { const n = power(u); blows.push(() => { const d = strike(s, u, A, n); if (d) out.by[u.iid] = (out.by[u.iid] || 0) + d; if (u.ll) out.back += d; }); }
    blows.forEach(f => f());
  }
  out.dies = dead(A); out.kills = B.filter(dead).map(u => u.iid); return out;
}

// The whole fight. `size(s, c)` gives a creature's power and toughness. Answers with a lane for every attacker, and what each player is left with.
// Attackers that lie in one pile fight as that many. Players who would be out say why: life, poison or commander.
export function forecast(s, size, { combat = s.combat, best = true } = {}) {
  const lanes = [], hit = {}, on = {}, gain = {}, P = id => (hit[id] ||= { dmg: 0, poison: 0, from: {}, n: 0 }), G = (id, n) => { if (n) gain[id] = (gain[id] || 0) + n; };
  for (const x of combat) {
    const c = s.cards[x.iid]; if (!c) continue; const n = Math.max(1, x.n || 1), bl = x.blocks.map(b => s.cards[b]).filter(Boolean), each = bl.flatMap(b => Array(Math.max(1, Math.min(60, Math.round((b.n || 1) / n)))).fill(b)), A = fighter(s, c, size), B = each.map(b => fighter(s, b, size)), r = duel(s, A, B, best), t = r.through.reduce((a, b) => a + b, 0) * n, p = s.players[x.target], w = s.cards[x.target];
    const lane = { iid: x.iid, target: x.target, blocks: bl.map(b => b.iid), n, pow: A.p * (A.ds ? 2 : 1) * n, through: t, dies: r.dies, kills: [...new Set(r.kills)], on: r.on, by: r.by, need: has(s, c, 'menace') && bl.length === 1 && (bl[0].n || 1) < 2 ? 2 : 0 }; lanes.push(lane);
    G(c.ctrl, r.heal * n); if (bl[0]) G(bl[0].ctrl, r.back * n); lane.heal = r.heal * n; lane.back = r.back * n; lane.tox = p ? A.tox * r.through.filter(Boolean).length * n : 0;
    if (p) { const h = P(p.id ?? x.target); h.n += n; if (t) { if (A.inf) h.poison += t; else h.dmg += t; h.poison += lane.tox; if (c.commander) h.from[x.iid] = (h.from[x.iid] || 0) + t; } } else if (w) { const h = (on[x.target] ||= { dmg: 0, n: 0 }); h.dmg += t; h.n += n; }
  }
  const players = {}; for (const [id, h] of Object.entries(hit)) { const p = s.players[id], left = p.life - h.dmg + (gain[id] || 0), venom = (p.poison || 0) + h.poison, chief = Object.entries(h.from).find(([i, n]) => (p.cmdDmg?.[i] || 0) + n >= (s.settings?.cmdLethal || 21)); players[id] = { ...h, gain: gain[id] || 0, life: p.life, left, venom, out: left <= 0 ? 'life' : venom >= 10 ? 'poison' : chief ? 'commander' : null, chief: chief?.[0] }; }
  const cards = {}; for (const [id, h] of Object.entries(on)) { const k = s.cards[id].counters || {}, have = s.cards[id].loy ?? k.loyalty ?? k.defense ?? 0; cards[id] = { ...h, have, left: Math.max(0, have - h.dmg) }; }
  return { lanes, players, cards, gain };
}
export const doomed = f => { const l = new Set(); for (const x of f.lanes) { if (x.dies) l.add(x.iid); x.kills.forEach(i => l.add(i)); } return l; };

// What one lane comes to, in a few words from where you're sitting. `side` is 'in' for the one defending and 'out' for the one attacking.
export function verdict(s, x, side) {
  const p = s.players[x.target], you = side === 'in'; if (!x.blocks.length) return { k: 'hit', t: `${x.through} damage`, n: x.through };
  const own = x.kills.length, all = own === x.blocks.length, over = x.through ? `, ${x.through} ${p ? 'gets through' : 'hits it'}` : '', mine = you ? (own ? all : 0) : x.dies, theirs = you ? x.dies : own; if (x.need) return { k: 'bad', t: 'Needs two blockers' };
  if (x.dies && own) return { k: 'even', t: (all ? x.blocks.length > 1 ? 'All of them die' : 'Both die' : 'It dies, and one of its blockers') + over }; if (theirs) return { k: 'good', t: (you ? 'It dies' : all ? x.blocks.length > 1 ? 'You kill them all' : 'You kill it' : 'You kill one') + over }; if (mine || own) return { k: 'bad', t: (you ? x.blocks.length > 1 ? 'You lose one' : 'Yours dies' : 'Yours dies') + over }; return { k: 'even', t: 'Nothing dies' + over };
}
// Who could step in front of this attacker. `can` is the table's own check for one blocker.
export const walls = (s, pid, can) => (s.players[pid]?.zones.battlefield || []).map(i => s.cards[i]).filter(c => c && !c.tapped && !c.phased && can(c));
