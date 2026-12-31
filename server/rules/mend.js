// Putting a game right by hand, once everybody who is still playing has said yes. Never in a match against strangers, and a game that was put right doesn't count for ranks or prizes.
// Only the server speaks to the engine's own correction commands, one agreed correction at a time. They're switched on just for that moment.
import { vet, words } from '../../shared/mend.js';
import { kindOf, plain } from './view.js';
const WAIT = 60e3, CALM = 15e3, TALK = 6000;
// The engine's own names for kinds of counters: P1P1 is +1/+1, M0M1 is -0/-1, and STUN is stun.
const flat = s => String(s).replace(/^([PM])(\d)([PM])(\d)$/, (x, a, n, b, k) => `${a === 'P' ? '+' : '-'}${n}/${b === 'P' ? '+' : '-'}${k}`).toLowerCase().replace(/[^a-z0-9+/-]/g, ''), same = (a, b) => flat(a) === flat(b);
export class Mend {
  constructor(g) { this.g = g; this.n = 0; this.open = null; this.at = null; }
  get on() { return !!this.at; }
  // The people who have a say: everybody at the table who is still in the game. Computer players go along with it.
  who() { const g = this.g, v = g.table.host.view; return [...g.table.seats.values()].map(s => s.p.id).filter(i => !v?.players[i]?.out && !g.gave.includes(i)); }
  // What the screens are told: the wish, who has agreed, and who is still to say.
  news() { const o = this.open || this.at?.o; return o ? { id: o.id, by: o.by, k: o.m.k, text: o.text, iid: o.m.iid, pid: o.m.pid, yes: [...o.yes], left: this.who().filter(i => !o.yes.has(i)), until: o.until } : undefined; }
  act(pid, a) {
    const g = this.g; if (g.room.s.match) return 'In a match the rules decide everything.'; if (g.over || g.room.s.first || !g.table.host.view) return 'There’s nothing to put right just now.'; const who = this.who();
    if (a.do === 'ask') {
      if (!who.includes(pid)) return 'Only people who are still playing can do that.'; if (this.open || this.at) return 'Something is being put right already.'; if (!who.includes(g.table.host.p.id)) return `Without ${g.room.s.players[g.table.host.p.id]?.name || 'the first player'} the rules can’t be corrected by hand any more.`;
      const away = who.filter(i => !g.room.s.players[i]?.connected && i !== pid); if (away.length) return `Everyone has to agree, and ${g.room.s.players[away[0]].name} isn’t here right now.`; const v = g.table.host.view, m = vet(v, a.m); if (typeof m === 'string') return m;
      const c = m.iid && v.cards[m.iid], p = g.room.s.players[m.pid || c.ctrl], d = c && !c.down && g.names.defs[c.def], text = words(m, p.name, c ? (d ? (d.faces[c.face || 0] || d.faces[0]).name : undefined) : ''); this.open = { id: ++this.n, by: pid, m, text, yes: new Set([pid]), until: Date.now() + WAIT }; clearTimeout(this.clock);
      this.clock = setTimeout(() => this.drop('Not everybody answered, so nothing was changed.'), WAIT); this.clock.unref(); this.settle(); return void g.refresh();
    }
    const o = this.open; if (!o || a.id !== o.id || !who.includes(pid)) return; if (a.do === 'no') return this.drop(pid === o.by ? '' : `${g.room.s.players[pid].name} would rather leave it as it is.`, pid); if (a.do === 'yes') { o.yes.add(pid); this.settle(); g.refresh(); }
  }
  drop(why, pid) { const g = this.g, o = this.open; clearTimeout(this.clock); this.open = null; if (!o || g.closed) return; if (why) for (const i of this.who()) if (i !== pid) g.room.tell?.(i, why); g.refresh(); }
  // Everybody has said yes. It happens in the next quiet moment, when nobody is halfway through a choice.
  settle() { const o = this.open; if (!o || this.at || this.who().some(i => !o.yes.has(i))) return; clearTimeout(this.clock); o.ready ||= Date.now(); this.near(); }
  quiet() { const g = this.g, l = [...g.table.seats.values()], v = g.table.host.view; return !g.closed && !g.over && !g.loops.on && !g.leaving() && !g.parting() && l.every(s => !s.asks.size && !s.busy && !s.march && !s.run && (!s.prompt || ['wait', 'priority'].includes(kindOf(s.prompt)))) && l.some(s => s.prompt && kindOf(s.prompt) !== 'wait') && !v.first; }
  near() {
    const o = this.open, g = this.g; clearTimeout(this.soon); if (!o?.ready || this.at || g.closed) return; if (!this.quiet()) { if (Date.now() - o.ready > CALM) return this.drop('The game was too busy to change anything, so it’s as it was. Try again in a quiet moment.'); this.soon = setTimeout(() => this.near(), 120); this.soon.unref(); return; }
    const v = g.table.host.view, m = vet(v, o.m); if (typeof m === 'string') return this.drop(`${m} Nothing was changed.`); const key = m.iid && g.keys.get(m.iid); if (m.iid && key == null) return this.drop('That card can’t be changed by hand.');
    const x = this.at = { m, key, o, link: g.table.host.link, before: g.table.host.prompt, plan: [], rounds: 0, told: 0 }; this.open = null; this.mute = { iid: m.iid, pid: m.pid, until: Infinity }; x.clock = setTimeout(() => this.done(false), TALK); x.link.send('setSetting', { key: 'devMode', value: 'true' }); this.round(); x.look = setInterval(() => this.look(), 50); g.refresh();
  }
  // How it stands in the engine right now: a number, or whether it's tapped, or whether it's still there.
  life(pid) { const M = this.g.table.host.mirror; return M.at((M.game.Players || []).find(r => this.g.pidOf(M, r) === pid))?.Life; }
  now() {
    const x = this.at, M = this.g.table.host.mirror, l = M.list(M.game.Players); if (x.m.k === 'life') return this.life(x.m.pid); const on = l.some(p => (p.Battlefield || []).some(r => (r?.ref ?? r) === x.key)); if (x.m.k === 'exile') return !on; if (!on) return null;
    const c = M.at(x.key); return x.m.k === 'tap' ? !!c.Tapped : Object.entries(c.Counters || {}).find(([k]) => same(k.replace(/_/g, ' '), x.m.c))?.[1] || 0;
  }
  // The engine's own commands for it. Counters that are put on aren't passed on to the screens until something else happens, but ones that come off are: so one too many goes on, and comes off again.
  // Something on the table may double what comes in, so it looks again afterwards and sets it straight until it fits.
  round() {
    const x = this.at, { m } = x, d = m.n - (x.rounds ? this.now() : m.was); if (++x.rounds > 4) return this.done(false); const add = n => ({ action: 'addCountersToPermanent', n, q: 3 }), take = n => ({ action: 'removeCountersFromPermanent', n, q: 3 });
    x.plan = m.k === 'life' ? [{ action: 'setPlayerLife', n: m.n, q: 2 }] : m.k === 'tap' ? [{ action: m.on ? 'tapPermanents' : 'untapPermanents', q: 0 }] : m.k === 'exile' ? [{ action: 'exileCardsFromBattlefield', q: 2 }] : d > 0 ? [add(d + 1), take(1)] : [take(-d)]; this.next();
  }
  next() { const x = this.at; x.told = 0; x.step = x.plan.shift(); x.left = x.step.q; x.link.send('dev', { action: x.step.action }); }
  // The engine asks its questions of the first seat. They're answered here, and nobody ever sees them. Returns whether the message was one of those.
  hears(seat, m) {
    const x = this.at, g = this.g; if (!x || seat !== g.table.host) return false; if (m.t === 'devState') { if (x.m.k !== 'tap') { if (x.plan.length) this.next(); else x.told = Date.now(); } return true; } if (m.t === 'prompt') return x.m.k === 'tap' && this.picks(m); if (m.t !== 'request' || !(x.left > 0)) return false;
    x.left--; seat.asks.delete(m.id); const say = value => x.link.send('reply', { id: m.id, value: m.kind === 'order' ? { indices: value || [], remember: false } : value }), M = seat.mirror, n = x.step.n, at = f => { const i = (m.options || []).findIndex(f); if (i < 0) x.lost = true; say(i < 0 ? [] : [i]); return true; };
    if (m.kind === 'number') say(n); else if (m.kind === 'text') say(String(n)); else if (m.options?.some(q => q.player)) return at(q => q.player && g.pidOf(M, q.player) === (x.m.pid || seat.view.cards[x.m.iid]?.ctrl)); else if (m.options?.some(q => q.card)) return at(q => (q.card?.ref ?? q.card) === x.key); else return at(q => same(plain(q.label), x.m.c)); return true;
  }
  // With only one card to choose from, the question closes by itself, and an OK too many would pass that player's turn on. So OK is only said when the question is still there a moment later.
  picks(m) { const x = this.at, keys = l => (l || []).map(k => k?.ref ?? k); x.held = 0; if (['wait', 'priority'].includes(kindOf(m))) { x.open = false; return false; } x.ask = m; x.open = !(x.picked && !m.selectable?.length && !m.highlighted?.length); if (keys(m.highlighted).includes(x.key)) x.held = Date.now(); else if (!x.picked && keys(m.selectable).includes(x.key)) { x.picked = true; x.link.send('selectCard', { key: x.key, menu: false, x: 0, y: 0 }); } return true; }
  // Has it happened? The board itself says so, not the engine's word for it.
  look() { const x = this.at, { m } = x, n = this.g.closed ? null : this.now(), want = m.k === 'exile' ? true : m.k === 'tap' ? m.on : m.n; if (this.g.closed) return this.end(); if (x.lost) return this.done(false); if (x.held && Date.now() - x.held > 120) { x.held = 0; x.link.send('ok'); return; } if (m.k === 'tap' && n === want) return x.open ? undefined : this.done(true); if (x.told && !x.plan.length && (n === want || n === null)) return this.done(true); if (x.told && Date.now() - x.told > 350 && ['life', 'counters'].includes(m.k)) this.round(); }
  // The first seat may not hear anything new after the question about tapping, when it's somebody else's move. So it gets back what it was told before.
  done(ok) {
    const x = this.at, g = this.g; if (!x) return; if (x.ask && g.table.host.prompt === x.ask) g.table.host.prompt = x.before; const now = this.now(), moved = x.m.was != null && now != null && now !== x.m.was; this.at = null; clearTimeout(x.clock); clearInterval(x.look); this.mute.until = Date.now() + 400; if (x.open) x.link.send('cancel'); x.link.send('setSetting', { key: 'devMode', value: 'false' }); if (g.closed) return;
    if (!ok) { if (moved) g.room.s.mended = (g.room.s.mended || 0) + 1; for (const i of this.who()) g.room.tell?.(i, moved ? `The rules wouldn’t have it exactly like that: it’s ${now} now, not ${x.m.n}.` : 'That couldn’t be changed. The game is as it was.'); return g.refresh(); }
    g.room.s.mended = (g.room.s.mended || 0) + 1; for (const s of g.table.seats.values()) { g.line(s, { pid: x.o.by, kind: 'mend', text: `put something right, and everyone agreed: ${x.o.text}` }); g.flush(s, [{ e: 'mend', pid: x.o.by, text: x.o.text }]); }
  }
  // A correction isn't damage, and it isn't a gain of life. So the table doesn't play it out as one.
  hush(ev) { const m = this.mute; if (!m || Date.now() > m.until) return ev; return ev.map(e => (e.iids?.includes(m.iid) && ['counter', 'tap', 'untap'].includes(e.e) ? { ...e, iids: e.iids.filter(i => i !== m.iid) } : e)).filter(e => !(e.e === 'life' && e.pid === m.pid) && !(e.iids && !e.iids.length)); }
  end() { clearTimeout(this.clock); clearTimeout(this.soon); clearTimeout(this.at?.clock); clearInterval(this.at?.look); this.open = this.at = null; }
}
