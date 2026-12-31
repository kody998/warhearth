// Doing the same thing over and over: an infinite combo. What a player does is written down, tap by tap, for as long as the phase lasts.
// "This, twenty times more" does those same taps again, one at a time, exactly the way a hand would: each waits until the engine has taken the last one.
// (The engine can play things back by itself, but then two of its threads draw at once, and in a long run they lock each other up for good.)
// Two rules keep it safe: nothing is ever passed twice, and nothing is passed at all with only what was there before on the stack. So it can't end a turn by mistake.
import { randomBytes } from 'node:crypto';
import { kindOf, plain } from './view.js';
import { mishap } from '../mishap.js';
import { MOST, begins, rounds, stepsOf } from '../../shared/again.js';
// PATIENCE: how long the others may think about whether it can run. QUIET: ms without news before the engine is taken to be done.
// GAP: how long the next question may take to follow a change. ODD: how long a question nobody expected may stand before the player gets it. SLOW: how long the list of what can be used may take. DEAF: how long the engine may say nothing at all.
// FULL: how much of its memory the engine may need before a repeat has to stop. It gets slow from there on, and the attack that comes next needs room as well.
export const PATIENCE = 15000, QUIET = 10, ODD = 900, SLOW = 4000, GAP = 400, DEAF = 9000, KEEP = 240, FULL = .67;
const refs = l => (l || []).map(r => r.ref ?? r), CARDS = 2 ** 28, bare = s => plain(s).replace(/\nTargeted:[^]*$/, '').replace(/\d+/g, '#').trim(), named = m => plain(m.message ?? m.title);
const taps = { selectCard: 'selectable', selectPlayer: 'selectablePlayers', selectStackItem: 'selectableStack' }, passes = s => s.kind === 'priority' && s.what === 'ok', soft = s => passes(s) || s.kind === 'pay';
// The question a prompt puts, without its numbers.
export const asked = p => (p ? `${kindOf(p)}|${p.priority ? '' : bare(p.message)}` : '');
// What there is to know about a card, to find it again or one just like it.
export const look = (M, k) => { const c = M.at(k); if (!c) return null; const s = M.at(c.CurrentState) || {}; return { name: c.Facedown ? '' : s.Name || '', by: c.Controller?.ref, zone: c.Zone, token: !!c.Token, tapped: !!c.Tapped, sick: !!c.Sickness, pt: `${s.Power}/${s.Toughness}` }; };
// Which of these cards stands for the one from the first time. Itself, if it can be used, but what was made in that same round has a successor in this one.
export function alike(M, s, list, mark = Infinity) {
  const keys = refs(list), here = keys.includes(s.key); if (here && !s.fresh) return s.key; if (!s.who?.name) return here ? s.key : null; let best = null, top = -1;
  for (const k of keys) { const c = look(M, k); if (!c || c.name !== s.who.name || c.by !== s.who.by || c.zone !== s.who.zone || c.token !== s.who.token) continue; const n = (s.fresh && k > mark ? 8 : 0) + (c.tapped === s.who.tapped ? 4 : 0) + (c.sick === s.who.sick ? 2 : 0) + (c.pt === s.who.pt ? 1 : 0); if (n > top) { top = n; best = k; } }
  return best ?? (here ? s.key : null);
}
// The answer in a window from the first time, put to the same question now. undefined: it can't be given any more.
export function reply(M, s, m, mark) {
  const was = s.m, v = s.value, lab = o => bare(o.label), A = was.options || [], B = m.options || []; if (v == null) return v; const same = A.length === B.length && A.every((o, i) => lab(o) === lab(B[i]));
  if (m.kind === 'option') { const i = m.labels.findIndex(l => bare(l) === bare(was.labels[v])); return i < 0 ? undefined : i; }
  if (m.kind === 'number') return v >= m.min && v <= (m.max ?? Infinity) ? v : undefined; if (m.kind === 'text') return v;
  if (m.kind === 'order') { const l = v.indices || [], all = l.length === A.length && l.every((x, i) => x === i); if (all && m.min === B.length) return { ...v, indices: B.map((_, i) => i) }; return same ? v : undefined; }
  if (Array.isArray(v) && B.length && !['distribute', 'manipulate'].includes(m.kind)) {
    const used = new Set(), out = []; for (const i of v) { const o = A[i]; if (!o) return undefined; let j = -1; if (o.card) { const free = B.filter((x, n) => x.card && !used.has(n)).map(x => x.card), k = alike(M, { key: o.card.ref, who: s.who?.[i], fresh: s.fresh?.includes(i) }, free, mark); if (k != null) j = B.findIndex((x, n) => x.card?.ref === k && !used.has(n)); } else j = B.findIndex((x, n) => !used.has(n) && lab(x) === lab(o)); if (j < 0) return undefined; used.add(j); out.push(j); }
    return out;
  }
  return same && was.amount === m.amount && was.min === m.min && was.max === m.max ? v : undefined;
}

export class Loops {
  constructor(g) { this.g = g; this.on = null; } // on: { seat, plan, at, of, j: how far into this round, t: when it began }
  // ---- what a player does, tap by tap
  // Called with everything a seat sends, just before it goes out. m: the window it answers.
  heard(seat, what, data, m) {
    if (!this.g.began || this.on?.seat === seat) return; const M = seat.mirror, G = M.game, p = seat.prompt, time = `${G.Turn}|${G.Phase}`; if (seat.tape?.time !== time) seat.tape = { time, list: [] }; const t = seat.tape, l = t.list, kind = m ? 'reply' : kindOf(p), stack = refs(G.Stack); if (what === 'reply' && !m) return;
    const undo = () => { const i = l.findLastIndex(s => s.kind === 'priority' && s.what !== 'ok'); if (i >= 0) l.length = i; }; if (what === 'undo') return undo(); if (what === 'concede' || !['priority', 'pick', 'pay', 'reply'].includes(kind)) { l.length = 0; return; }
    if (kind === 'priority') { if (what === 'cancel' && /^Undo/.test(p.cancel?.label || '')) return undo(); if (what !== 'selectCard' && (what !== 'ok' || !stack.length)) { l.length = 0; return; } } // with nothing on the stack that moves the turn along
    // Thought better of it, before it was on the stack.
    else if (what === 'cancel' && /^Cancel$/i.test(p.cancel?.label || '')) { const i = l.findLastIndex(s => s.kind === 'priority'); if (i >= 0 && l[i].what !== 'ok') { l.length = i; return; } }
    const top = this.g.top(seat)?.sig || '', key = data?.key ?? null, s = { kind, what, key, q: m ? `${m.kind}|${bare(named(m))}` : asked(p) };
    if (kind === 'priority') Object.assign(s, { stack: stack.join(), top }); if (what === 'ok' && kind === 'priority' && l.at(-1) && passes(l.at(-1)) && l.at(-1).top === top) return; // a pile of the same is let go in one step
    if (what === 'selectCard') Object.assign(s, { who: look(M, key), ...(kind === 'priority' && { mark: this.newest(M) }) }); if (what === 'selectStackItem') s.sig = this.g.sig(M, M.at(key)); if (what === 'useMana') s.data = data; if (what === 'ok' || what === 'cancel') s.label = p[what]?.label || '';
    if (m) { const o = m.options || []; Object.assign(s, { value: data, m: { kind: m.kind, labels: m.labels, options: o.length > 400 ? [] : o.map(x => ({ label: x.label, card: x.card && { ref: x.card.ref } })), amount: m.amount, min: m.min, max: m.max }, who: Object.fromEntries((Array.isArray(data) ? data : []).filter(i => o[i]?.card).map(i => [i, look(M, o[i].card.ref)])) }); }
    s.t = this.words(seat, s); l.push(s); if (l.length > KEEP) l.splice(0, l.length - KEEP);
  }
  newest(M) { let n = 0; for (const k of M.o.keys()) if (k < CARDS && k > n) n = k; return n; }
  words(seat, s) {
    const M = seat.mirror, short = x => { const l = plain(x).replace(/\.$/, ''), y = l.includes(': ') ? l.split(': ').at(-1) : l; return y.length < 48 && y ? `Choose ${y}` : 'Make a choice'; }; if (s.kind === 'pay') return 'Pay mana'; if (passes(s)) return 'Pass priority'; if (s.kind === 'reply') { const o = Array.isArray(s.value) ? s.value : s.value?.indices ? [] : [s.value], one = o.length === 1 && (s.m.options[o[0]]?.label ?? s.m.labels?.[o[0]]); return one ? short(one) : 'Make a choice'; }
    if (s.what === 'ok' || s.what === 'cancel') return /^(OK|Done|Cancel)$/i.test(s.label) ? 'Finish choosing targets' : 'Make a choice'; const n = s.what === 'selectPlayer' ? this.g.room.s.players[this.g.pidOf(M, s.key)]?.name : s.what === 'selectCard' ? s.who?.name : look(M, M.at(s.key)?.SourceCard)?.name; return `${s.kind === 'priority' ? 'Use' : /target/i.test(s.q) ? 'Target' : 'Choose'} ${n || 'a card'}`;
  }
  // The same cards used twice in the same order, and the first of them is ready again: that looks like a combo. Then the button comes up by itself.
  used(seat, k) { const c = seat.view?.cards[this.g.tag(k)], n = seat.view?.turn.n, d = c?.def && this.g.names.defs[c.def]?.name; if (!d || kindOf(seat.prompt) !== 'priority' || /Land/.test(c.type)) return; if (seat.uses?.n !== n) seat.uses = { n, list: [] }; seat.uses.list = [...seat.uses.list, d].slice(-40); }
  combo(seat) { const l = seat.uses?.n === seat.mirror.game.Turn ? seat.uses.list : [], p = rounds(l), at = l.at(-p); return !!p && (seat.playable?.cards || []).some(r => { const c = seat.view?.cards[this.g.tag(r.ref ?? r)]; return c?.def && this.g.names.defs[c.def]?.name === at; }); }
  // Where a round could begin: something they did with the stack just as it is now, with a card that's ready for it once more. The last such place, or -1.
  // ready: the places that fit, oldest first.
  ready(seat) {
    const G = seat.mirror.game, l = seat.tape?.time === `${G.Turn}|${G.Phase}` ? seat.tape.list : [], now = refs(G.Stack).join(), can = seat.playable?.cards || [], M = seat.mirror; if (!l.length || !can.length) return [];
    return l.flatMap((s, i) => { if (s.kind !== 'priority' || s.what === 'ok' || s.stack !== now) return []; const k = alike(M, s, can), c = k != null && look(M, k); return c && c.tapped === s.who?.tapped ? [i] : []; });
  }
  // 0: nothing to repeat. 1: there is. 2: and it looks like that's what they're doing.
  offer(seat) { const p = seat.prompt; return !this.on && p?.ok?.enabled && kindOf(p) === 'priority' && this.ready(seat).length ? (this.combo(seat) ? 2 : 1) : 0; }
  // ---- how often, and whether the others let it run
  ask(seat, m) { const id = 'again-' + randomBytes(6).toString('hex'); seat.asks.set(id, { t: 'request', id, ours: true, min: 1, max: 1, ...m }); seat.askedAt = Date.now(); this.g.refresh(); return id; }
  start(seat) {
    if (seat.busy || seat.asks.size) return; if (this.on) return 'Something is being repeated already.'; if (!this.offer(seat)) return 'Do it once first, and let it resolve. Then you can repeat it.'; const l = seat.tape.list, all = this.ready(seat), cut = all.find(i => i >= l.length - 60) ?? all.at(-1), steps = l.slice(cut), can = all.filter(i => i >= cut).map(i => i - cut);
    const at = begins(steps.map(s => s.t), can.at(-1)), from = can.findLast(i => i <= at) ?? can[0]; this.ask(seat, { kind: 'again', message: '', options: steps.map((s, i) => ({ label: `${i + 1}. ${s.t}` })), selected: [from], most: MOST }); seat.again = { steps, can };
  }
  // True: that window was one of these.
  answer(seat, q, v) {
    if (!q.ours) return false; if (q.loop) { const o = this.on; if (o?.hold?.delete(seat)) { if (v === 0) o.calm.add(seat); if (!o.hold.size) this.go(o); } return true; } const a = seat.again, n = Math.min(MOST, Math.floor(+v?.n) || 0); seat.again = null; if (!a || n < 1 || this.on) return true;
    const want = Math.floor(+v.from) || 0, from = a.can.findLast(i => i <= want) ?? a.can[0], plan = this.plan(a.steps, from); this.on = { seat, plan, of: n, at: 1, j: 0, calm: new Set(), hold: new Set(), t: Date.now(), last: Date.now(), time: seat.tape.time, base: refs(seat.mirror.game.Stack), known: new Set(plan.filter(passes).map(s => s.top)), mark: this.newest(seat.mirror), did: [], words: stepsOf(plan.map(s => s.t)) };
    // Whoever could respond says whether it may run. Without an answer they keep the chance to respond.
    const o = this.on, { players } = this.g.room.s, message = `${players[seat.p.id].name} wants to repeat this ${n} ${n === 1 ? 'time' : 'times'}:\n${o.words.map(s => `${s.t}${s.n > 1 ? ` ×${s.n}` : ''}`).join('\n')}\n\nLet it run and you pass each time. Or keep the chance to respond every time round.`;
    for (const x of this.g.table.seats.values()) if (x !== seat && players[x.p.id]?.connected && !x.view?.players[x.p.id]?.out && !x.asks.size) o.hold.add(x); for (const x of [...o.hold]) this.ask(x, { kind: 'option', loop: true, labels: ['Let it run', 'I may respond'], default: 0, message });
    if (o.hold.size) o.late = setTimeout(() => { this.recall(o); this.go(o); }, PATIENCE); else this.go(o); return true;
  }
  recall(o) { for (const x of o.hold) for (const [id, q] of x.asks) if (q.loop) x.asks.delete(id); o.hold.clear(); this.g.refresh(); }
  // The steps of one round. What was made in the course of it is marked, unless they went back to the very same one in the round before as well.
  plan(steps, from) { const l = steps.slice(from), n = l.length, mark = l[0].mark ?? Infinity, was = i => steps[from - n + i]; return l.map((s, i) => { const twice = from >= n && was(i)?.t === s.t && was(i)?.key === s.key; if (s.kind === 'reply') return { ...s, fresh: (Array.isArray(s.value) ? s.value : []).filter(x => s.m.options[x]?.card?.ref > mark) }; return { ...s, fresh: s.what === 'selectCard' && s.key > mark && !twice }; }); }
  // Before every question the engine puts the whole game aside, so that a move can be taken back. With hundreds of creatures out that takes nearly all of its time and memory.
  // Nobody takes back a round in the middle of a hundred, so it's left out until the last one, or until a loop that runs by itself is over.
  quick(on) { if (!!this.fast === on || this.g.closed) return; this.fast = on; this.g.table.host.link.send('setSetting', { key: 'undoMode', value: on ? 'Off' : 'Free' }); }
  go(o) { clearTimeout(o.late); if (this.on !== o) return; o.hold = null; const { seat } = o; Object.assign(seat, { let: null, run: null, wishes: [] }); clearTimeout(seat.passing); seat.passing = null; o.t = o.last = Date.now(); this.tell(seat); if (o.of > 3) this.quick(true); this.stir(o); }
  tell(seat) { const { g } = this, n = this.on.of, w = this.on.words[0]?.t, text = `repeats it ${n} ${n === 1 ? 'time' : 'times'}${w ? `, starting with ${w}` : ''}`; for (const s of g.table.seats.values()) { g.line(s, { pid: seat.p.id, kind: 'again', text }); g.flush(s, [{ e: 'repeat', pid: seat.p.id, n }]); } }
  // Somebody who wanted to respond has seen enough, or changes their mind again. Good for this one repeat only.
  calm(seat, on) { const o = this.on; if (!o && seat.spin?.on) { seat.spin.calm = on; return this.g.soon(seat); } if (!o || o.seat === seat) return; o.calm[on ? 'add' : 'delete'](seat); this.lane(seat); this.g.soon(seat); }
  calmed(seat) { return this.on ? this.on.calm.has(seat) && this.on.known.has(this.g.top(seat)?.sig) : !!(seat.spin?.on && seat.spin.calm); }
  // The round that's going is finished first, as long as that takes only a moment.
  stop(seat) { const o = this.on; if (o?.seat !== seat || o.off) return; if (o.hold) { this.recall(o); return this.end(); } o.off = true; o.quit = setTimeout(() => this.on === o && this.end(), 2500); this.stir(o); }

  // The engine has just counted what's in use. A game that outgrows its memory is lost for everybody, so a repeat never gets that far.
  full(x) { const o = this.on; if (o && !o.hold && !o.off && x > FULL) { o.off = 'full'; this.stir(o); } if (x > .85 && !this.told) { this.told = true; for (const i of this.g.order) this.g.room.tell(i, 'There’s nearly more on this table than the rules engine can hold. If it gets much more, the game has to end here.'); } }

  // ---- the repeat itself
  // Everything the engine says comes by here first.
  near(seat, m) { const o = this.on; if (!o || o.hold) return; if (o.seat !== seat) { const top = refs(seat.mirror.game.Stack)[0]; if (m.t === 'state' && seat.on !== top) { seat.on = top; seat.due = false; } if (m.t === 'prompt') seat.due = true; return void (['state', 'prompt', 'playable'].includes(m.t) && this.lane(seat)); } o.last = Date.now(); if (m.t === 'state') { o.stale = true; if (o.sent) o.sent.news = true; } if (m.t === 'prompt') o.stale = false; if (m.t === 'playable') o.can = true; if (refs(seat.mirror.game.Stack)[0] !== o.passed) o.passed = null; this.stir(o); }
  stir(o, ms = QUIET) { clearTimeout(o.wait); o.wait = setTimeout(() => { try { this.drive(o); } catch (e) { mishap('repeat', e); this.halt(o); } }, ms); }
  // True: this prompt belongs to the repeat, not to the player.
  prompt(seat) { return this.on?.seat === seat && !this.on.hold; }
  // Everyone else passes without waiting for their screen: at once if they let it run, a moment later if they have nothing to respond with.
  // on: what's on top of their stack. due: they've been asked since it got there. lane: the last one they let go by this way.
  lane(seat) {
    const o = this.on; clearTimeout(seat.laned); if (!o || o.hold) return; seat.laned = setTimeout(() => { const p = seat.prompt, t = this.g.top(seat), calm = o.calm.has(seat); if (this.on !== o || this.g.closed || !t || !o.known.has(t.sig) || seat.asks.size || kindOf(p) !== 'priority' || p.ok?.label !== 'OK' || !p.ok.enabled || !calm && (!seat.auto || seat.playable?.cards?.length) || !seat.due || seat.lane === t.key) return; seat.lane = t.key; this.g.send(seat, 'ok'); }, o.calm.has(seat) ? QUIET : 90);
  }
  // Whether the engine has taken the last tap. It repeats the old question first, and that isn't an answer.
  taken(o) {
    const s = o.sent, { seat } = o, p = seat.prompt; if (!s) return true; if (s.top != null) return refs(seat.mirror.game.Stack)[0] !== s.top; if (s.pick != null && asked(p) === s.q) return !!p.highlighted?.includes(s.pick) || ![...refs(p.selectable), ...refs(p.selectablePlayers), ...refs(p.selectableStack)].includes(s.pick);
    return !!s.news || asked(p) !== s.q;
  }
  send(o, what, data, more) { const { seat } = o; this.g.asked = Date.now(); o.last = Date.now(); o.can = false; o.sent = { q: asked(seat.prompt), ...more }; seat.link.send(what, data); this.stir(o, 1000); }
  // Nothing to do yet. If it stays like that for this long, something isn't the way it was.
  bide(o, ms, why) { const left = ms * this.g.weight(o.seat) - (Date.now() - o.last); if (left <= 0) this.halt(o, why); else this.stir(o, Math.min(left + 5, 1000)); }
  drive(o) {
    const { g } = this, { seat, plan } = o; if (this.on !== o || o.hold || g.closed) return; if (g.over) return this.end(); if (seat.asks.size) return this.halt(o); const M = seat.mirror, G = M.game, p = seat.prompt, k = kindOf(p), list = refs(G.Stack), q = asked(p), idle = Date.now() - o.last; if (`${G.Turn}|${G.Phase}` !== o.time) return this.halt(o);
    if (/^Waiting for/.test(p.message) || g.elsewhere(seat)) return this.stir(o, 1000); if (!this.taken(o)) return this.bide(o, DEAF);
    // Things have changed, and the question that goes with it is still to come. Until then a tap is lost on the engine.
    if (o.stale && idle < GAP) return this.stir(o, GAP - idle); let j = o.j; while (plan[j] && soft(plan[j])) j++; const s = plan[j]; /* what has to come next, passes and payments aside */
    if (k === 'priority') {
      if (!p.ok?.enabled || p.ok.label !== 'OK') return this.bide(o, DEAF); const up = list.length - o.base.length; if (up < 0 || o.base.some((r, i) => r !== list[up + i])) return this.halt(o);
      if (!up) { if (!s) return this.lap(o); if (s.kind !== 'priority' || s.stack !== plan[0].stack) return this.bide(o, ODD, s); o.j = j; return this.use(o, s, idle); }
      const top = g.top(seat), n = plan.findIndex((x, i) => i >= o.j && i <= (s ? j : plan.length) && passes(x) && x.top === top.sig); if (n >= 0) { o.j = n + 1; return this.pass(o, list[0], top); }
      if (s?.kind === 'priority' && s.stack !== plan[0].stack && s.top === top.sig) { o.j = j; return this.use(o, s, idle); }
      // More of what they let go by before: one creature more, one trigger more.
      if (o.known.has(top.sig)) { if (s && s.kind !== 'priority' && idle < 60) return this.stir(o, 60 - idle); return this.pass(o, list[0], top); } return this.halt(o, null, list[0]);
    }
    if (k === 'pay') { const x = plan[o.j]?.kind === 'pay' ? plan[o.j] : plan.find(x => x.kind === 'pay' && x.what === 'ok'); if (!x) return this.bide(o, ODD); if (x === plan[o.j]) o.j++; o.did.push(x); if (x.what === 'useMana') return this.send(o, 'useMana', x.data); if (x.what === 'selectCard') { const key = alike(M, x, p.selectable, o.mark); return key == null ? (p.ok?.enabled ? this.send(o, 'ok') : this.halt(o, x)) : this.send(o, 'selectCard', { key, menu: false, x: 0, y: 0 }); } return p[x.what]?.enabled ? this.send(o, x.what) : this.halt(o, x); }
    const open = p.selectable?.length || p.selectablePlayers?.length || p.selectableStack?.length || p.ok?.enabled; if (k !== 'pick' || !s || s.kind !== 'pick' || s.q !== q) return this.bide(o, open ? ODD : DEAF, s); o.j = j;
    if (s.what === 'ok' || s.what === 'cancel') { if (!p[s.what]?.enabled || p[s.what].label !== s.label) return this.bide(o, ODD, s); if (o.sent?.press && o.sent.q === q && idle < 150) return this.stir(o, 150 - idle); /* the same question twice in a row, or a late echo of the first */ o.j++; o.did.push(s); return this.send(o, s.what, undefined, { press: true }); }
    const l = p[taps[s.what]], key = s.what === 'selectCard' ? alike(M, s, l, o.mark) : s.what === 'selectPlayer' ? (refs(l).includes(s.key) ? s.key : null) : refs(l).find(r => g.sig(M, M.at(r)) === s.sig); if (key == null) return this.bide(o, open ? ODD : DEAF, s); o.j++; o.did.push({ ...s, key }); this.send(o, s.what, s.what === 'selectCard' ? { key, menu: false, x: 0, y: 0 } : { key }, { pick: key });
  }
  use(o, s, idle) { const key = alike(o.seat.mirror, s, o.seat.playable?.cards, o.mark); if (key == null || !o.can && o.sent && idle < 400) return this.bide(o, o.seat.playable?.cards?.length ? ODD : SLOW, s); /* an empty list may still be on its way */ o.j++; o.did.push({ ...s, key, stack: refs(o.seat.mirror.game.Stack).join(), mark: o.mark }); this.send(o, 'selectCard', { key, menu: false, x: 0, y: 0 }); }
  pass(o, top, t) { if (o.passed === top) return this.bide(o, DEAF); o.passed = top; o.did.push({ kind: 'priority', what: 'ok', key: null, q: 'priority|', top: t.sig, stack: refs(o.seat.mirror.game.Stack).join(), label: 'OK', t: 'Pass priority' }); this.send(o, 'ok', undefined, { top }); }
  // One round is done. People who are leaving go now, while nothing is going on.
  lap(o) {
    const { g } = this; o.did = []; if (o.off || o.at >= o.of) { if (o.at < o.of) this.note(o, `stops repeating after ${o.at} of ${o.of} rounds`); if (o.off === 'full' && o.at < o.of) g.room.tell(o.seat.p.id, `The repeat stopped after ${o.at} of ${o.of} rounds. The table is about as full as the rules engine can take, and the rest of the game needs some room too.`); return this.end(); } if (g.leaving()) { o.rest = true; g.partings(); return this.stir(o, 200); } if (o.rest) { o.rest = false; o.sent = null; o.can = true; }
    o.at++; o.j = 0; if (o.at === o.of) this.quick(false); if (o.plan.some(s => s.fresh === true || s.fresh?.length)) o.mark = this.newest(o.seat.mirror); this.drive(o);
  }
  // A window the engine opens. While something is repeated it's answered the way the player answered it the first time.
  asks(seat, m) {
    const o = this.on; if (o?.seat !== seat || o.hold || m.kind === 'reveal') return false; if (m.kind === 'order' && m.options?.length > 1 && m.options.every(x => !x.card && bare(x.label) === bare(m.options[0].label))) return false; let j = o.j; while (o.plan[j] && soft(o.plan[j])) j++;
    const s = o.plan[j], v = s?.kind === 'reply' && s.q === `${m.kind}|${bare(named(m))}` ? reply(seat.mirror, s, m, o.mark) : undefined; if (v === undefined) { this.halt(o, s?.kind === 'reply' ? s : null); return false; } o.j = j + 1; o.did.push(s); seat.asks.delete(m.id); this.send(o, 'reply', { id: m.id, value: v }); return true;
  }
  // It can't go on. The player hears why, and has the game in hand again just where it stands.
  halt(o, s, item) {
    if (this.on !== o) return; const { g } = this, M = o.seat.mirror, it = item != null && M.at(item), by = it && g.pidOf(M, it.ActivatingPlayer), n = it && look(M, it.SourceCard)?.name, me = o.seat.p.id, where = `The repeat stopped in round ${o.at} of ${o.of}`; const mid = o.j > 0 || refs(M.game.Stack).length > o.base.length;
    const why = it && by && by !== me ? `${g.room.s.players[by].name} responded${n ? ` with ${n}` : ''}` : it && n ? `${n} is new` : s?.kind === 'priority' ? `${s.who?.name || 'The next card'} can’t be used again` : s?.t && !/^(Make|Finish)/.test(s.t) ? `${s.t.replace(/^(Target|Choose) /, '')} can’t be chosen any more` : ''; this.end(); if (g.over || g.closed) return;
    g.room.tell(me, `${where}${why ? `: ${why}` : ''}.${mid ? ' It’s your move from here.' : ''}`); this.note(o, `stops repeating in round ${o.at} of ${o.of}`);
  }
  note(o, text) { for (const x of this.g.table.seats.values()) this.g.line(x, { pid: o.seat.p.id, kind: 'again', text }); }
  end() { const o = this.on; if (!o) return; this.quick(false); for (const t of [o.wait, o.late, o.quit]) clearTimeout(t); this.on = null; const { seat } = o, p = seat.prompt; if (seat.tape?.time === o.time) seat.tape.list.push(...o.did); /* a round broken off goes on by hand, and then it's a whole one again */ seat.busy = seat.cleared = false; seat.live = true; seat.promptN++; seat.face = JSON.stringify([p.message, p.ok, p.cancel, p.priority]); for (const s of this.g.table.seats.values()) { clearTimeout(s.laned); this.g.soon(s); } }

  // ---- loops nobody has to ask for
  // Triggers that keep setting each other off go round with nobody doing a thing. After three rounds that's clear: then the passes go quickly,
  // the rounds are counted for everybody, and one word lets the rest of it run. Something else on top of the stack ends it, and so does an empty one.
  watch(seat) {
    const list = refs(seat.mirror.game.Stack), s = seat.spin ||= { seen: [], list: [] }, t = this.g.top(seat); clearTimeout(s.wait); if (!t) { s.wait = setTimeout(() => this.spun(seat), 500); s.wait.unref?.(); return; }
    // A spell or ability that somebody plays, by hand or with "repeat this", isn't a loop running by itself.
    if (this.on || !t.trigger) { this.spun(seat); seat.spin.seen = list; return; }
    const fresh = !s.seen.includes(list[0]) && !list.includes(s.seen[0]); s.seen = list; if (!fresh) return; /* one more on a pile isn't another round */ if (s.on) { if (s.list.at(-s.on) !== t.sig) return this.spun(seat, t.sig); s.list.push(t.sig); s.list.shift(); s.n += 1 / s.on; return; }
    s.list = [...s.list, t.sig].slice(-60); const l = s.list, p = rounds(l); if (!p || l.length < 3 * p || l.slice(-3 * p, -2 * p).some((x, i) => x !== l[l.length - p + i])) return; this.quick(true); Object.assign(s, { on: p, n: 3, pid: this.g.pidOf(seat.mirror, seat.mirror.at(list[0])?.ActivatingPlayer) }); this.g.soon(seat);
  }
  spun(seat, next) { const s = seat.spin, was = s?.on; if (!s) return; seat.spin = { seen: s.seen, list: next ? [next] : [] }; if (was) { if (!this.on && ![...this.g.table.seats.values()].some(x => x.spin?.on)) this.quick(false); this.g.soon(seat); } }
  // What everybody sees of it.
  news(seat) { const o = this.on, w = seat.spin; if (o?.hold) return null; if (!o) return w?.on ? { pid: w.pid, at: Math.floor(w.n), self: true, ...(w.calm && { calm: true }) } : null; const s = (Date.now() - o.t) / 1000, done = o.at - 1; return { pid: o.seat.p.id, at: o.at, of: o.of, ...(o.calm.has(seat) && { calm: true }), ...(s > 3 && done > 2 && { left: Math.ceil(s / done * (o.of - done)) }) }; }
}
