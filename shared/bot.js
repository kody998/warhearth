// Practice opponents. They play a land, cast what they can afford, use their triggers and attack. Not clever, but lively, and they follow the same rules you do.
import { numericPT, faceOf } from './engine.js';
import { quickActions } from './cardtext.js';
import { whyNot, read, has, choosing } from './rules.js';
// What computer players are called until somebody renames them, and more to draw from.
export const RIVALS = ['Bramble', 'Old Tallow', 'Pim', 'Sorrel', 'Gant'];
const MORE = ['Mordecai', 'Hexley', 'Vesper', 'Grizzlewick', 'Sable', 'Moth', 'Thistle', 'Crookfinger', 'Lady Ash', 'Fenwick', 'Old Nan', 'Barnaby Rune', 'Nettle', 'Quill', 'Rasp', 'Inkwell', 'Dregs', 'Marrow', 'Zephyrine', 'Tobias Hex', 'Wormwood', 'Coin-Eye', 'Ember Lil', 'Big Osric', 'Saint Mold', 'Ravenna', 'Jasper Vane', 'Mama Bones', 'Professor Gloom', 'Little Doom', 'Ulric', 'Belladonna', 'Fizzbane', 'Snickett', 'The Accountant'];
export const botName = (used, want) => { const t = new Set(used.map(n => n.toLowerCase())), free = n => n && !t.has(n.toLowerCase()); want = String(want || '').trim().slice(0, 24); return free(want) ? want : RIVALS.find(free) || MORE.find(free) || 'Rival'; };
export const newName = used => { const t = new Set(used.map(n => n.toLowerCase())); return pick([...RIVALS, ...MORE].filter(n => !t.has(n.toLowerCase()))); };
const pick = a => a[Math.floor(Math.random() * a.length)];
// Returns the next action for the bot, or null when it has nothing to do right now.
export function botMove(s, id, mem) {
  const p = s.players[id]; if (!p || p.out || s.status !== 'playing') return null; const T = c => faceOf(s, c)?.type || '', foes = s.order.filter(i => i !== id && !s.players[i].out), can = a => (s.settings.guide === false || !whyNot(s, id, a) ? a : null);
  if (!p.keep) return { a: 'keep', bottom: [] };
  if (p.peek) { const lands = p.zones.battlefield.filter(i => /Land/.test(T(s.cards[i]))).length, bad = p.peek.iids.filter(i => /Land/.test(T(s.cards[i])) === lands > 5); return p.peek.mode === 'search' ? { a: 'peekDone' } : { a: 'peekDone', top: p.peek.iids.filter(i => !bad.includes(i)), bottom: p.peek.mode === 'surveil' ? [] : bad, grave: p.peek.mode === 'surveil' ? bad : [] }; }
  if (p.todo?.length) return finish(p.todo[0]);
  if (s.stack.length) { const c = s.cards[s.stack.at(-1)]; return c.cast.by === id && !c.cast.holds.length ? { a: 'resolve', iid: c.iid, auto: true, all: true } : null; }
  if (s.combat.length && choosing(s).includes(id)) return guard();
  if (s.turn.active !== id || s.turn.n === 0 || s.turn.ending) return null;
  if (mem.turn !== s.turn.n) Object.assign(mem, { turn: s.turn.n, land: false, fought: false, used: new Set() });
  if (s.turn.phase < 3) return s.turn.go ? null : { a: 'phase', i: 3 };
  const field = p.zones.battlefield.map(i => s.cards[i]);
  if (!mem.land) { mem.land = true; const l = p.zones.hand.find(i => /Land/.test(T(s.cards[i]))), m = l && can({ a: 'move', iids: [l], to: 'battlefield' }); if (m) return m; }
  if (s.turn.phase !== 4 && s.turn.phase < 6) for (const c of [...p.zones.hand, ...p.zones.command].map(i => s.cards[i]).filter(c => !/Land/.test(T(c)) && !/counter target|\{X\}/i.test(faceOf(s, c).text + faceOf(s, c).cost)).sort((a, b) => s.defs[b.def].cmc - s.defs[a.def].cmc)) { const m = can({ a: 'cast', iid: c.iid }); if (m) return m; }
  if (s.combat.length) return can({ a: 'combatDamage' });
  if (!mem.fought && s.turn.phase <= 4) {
    mem.fought = true; const at = field.filter(c => /Creature/.test(T(c)) && (numericPT(s, c)?.p || 0) > 0 && Math.random() < 0.75 && can({ a: 'attack', list: [{ iid: c.iid }] }));
    if (at.length && foes.length) { const foe = [...foes].sort((a, b) => s.players[a].life - s.players[b].life)[Math.random() < 0.5 ? 0 : Math.floor(Math.random() * foes.length)]; return { a: 'attack', list: at.map(c => ({ iid: c.iid, target: foe })) }; }
  }
  // Leftover mana goes into whatever the board can do with it.
  if (s.turn.phase < 6) for (const c of field) for (const [k, a] of read(faceOf(s, c)).acts.entries()) { const key = c.iid + k; if (mem.used.has(key) || a.also || a.sac || a.x || /\{X\}/.test(a.cost)) continue; if (a.attach && (c.att || !field.some(x => /Creature/.test(T(x))))) continue; const m = can({ a: 'activate', iid: c.iid, k }); mem.used.add(key); if (m && Math.random() < .8) return m; }
  if (p.zones.hand.length > 7) return { a: 'move', iids: [[...p.zones.hand].sort((a, b) => (s.defs[s.cards[b].def].cmc || 0) - (s.defs[s.cards[a].def].cmc || 0))[0]], to: 'graveyard', how: 'discard' };
  return { a: 'nextTurn' };

  // Blocks when it wins the fight, or when the damage would hurt too much.
  function guard() {
    const at = s.combat.filter(x => x.target === id && !x.blocks.length).map(x => s.cards[x.iid]).sort((a, b) => numericPT(s, b).p - numericPT(s, a).p), free = p.zones.battlefield.map(i => s.cards[i]).filter(c => /Creature/.test(T(c)) && !c.tapped && !s.combat.some(x => x.blocks.includes(c.iid))), hurt = at.reduce((n, c) => n + numericPT(s, c).p, 0);
    for (const a of at) { const A = numericPT(s, a), pick = free.filter(c => !whyNot(s, id, { a: 'block', iid: c.iid, attacker: a.iid })).map(c => ({ c, q: numericPT(s, c) })).sort((x, y) => x.q.p + x.q.t - y.q.p - y.q.t), good = pick.find(x => x.q.t > A.p && !has(s, a, 'deathtouch')) || pick.find(x => x.q.p >= A.t && x.q.p + x.q.t <= A.p + A.t) || (hurt >= p.life - 5 ? pick[0] : null); if (good) return { a: 'block', iid: good.c.iid, attacker: a.iid }; }
    return { a: 'blocks' };
  }
  // Does what a card told it to: picks a sensible target, or skips it.
  function finish(t) {
    const done = { a: 'did', id: t.id }, mine = p.zones.battlefield.map(i => s.cards[i]), body = c => /Creature/.test(T(c)); if (t.legend) { const l = mine.filter(c => faceOf(s, c)?.name === t.name); return l.length > 1 ? { a: 'move', iids: [l[0].iid], to: 'graveyard', how: 'sacrifice' } : done; }
    if (mem.todo === t.id) return done; mem.todo = t.id; if (t.enters) return { ...done, yes: !!t.life && p.life > 12 }; if (t.saves) return { ...done, yes: true }; if (t.attach || /^Attach/.test(t.text)) { const good = !/−|-\d|can['’]t|destroy|don['’]t untap|gain control/.test(faceOf(s, s.cards[t.src])?.text || ''), on = good ? mine.filter(body) : foes.flatMap(f => s.players[f].zones.battlefield.map(i => s.cards[i])).filter(body); const to = pick(on.filter(c => c.iid !== t.src)); return t.src && to ? { a: 'attach', iid: t.src, to: to.iid } : done; }
    const q = quickActions({ ...s.defs[t.def], faces: [{ text: t.text }] }, 0, s.defs).filter(q => !/unless|if you do/.test(t.text) || q.act)[0]; if (!q) return done; if (q.act) return q.act.a === 'peek' && q.act.mode === 'search' ? done : { ...q.act, src: t.src || undefined }; if (q.mine) return { a: 'counter', iids: mine.filter(body).map(c => c.iid), kind: q.mine.kind, d: q.mine.d }; if (!q.target) return done;
    const k = q.target.kind, foe = pick(foes), prey = foes.flatMap(f => s.players[f].zones.battlefield.map(i => s.cards[i])).filter(c => body(c) && !has(s, c, 'hexproof') && !has(s, c, 'shroud')); if (k === 'damage') { const n = q.target.n || 2, kill = prey.filter(c => (numericPT(s, c)?.t || 99) <= n); return { a: 'damage', n, targets: [kill.length && Math.random() < .7 ? pick(kill).iid : foe], src: t.src || undefined }; }
    if (k === 'counter') { const c = pick(mine.filter(body)); return c ? { a: 'counter', iids: [c.iid], kind: q.target.ck, d: q.target.n || 1 } : done; } const big = prey.sort((a, b) => (numericPT(s, b)?.p || 0) - (numericPT(s, a)?.p || 0))[0]; if (!big) return done; return /destroy|exile|bounce/.test(k) ? { a: 'move', iids: [big.iid], to: { destroy: 'graveyard', exile: 'exile', bounce: 'hand' }[k], how: k } : k === 'control' ? { a: 'give', iid: big.iid, pid: id } : done;
  }
}
