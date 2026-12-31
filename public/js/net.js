// Two ways to play through one interface: Online (WebSocket to the server) and Local (the engine in this tab, with practice opponents).
import { createState, addPlayer, act, view, rolling } from '../shared/engine.js';
import { someDie, bareDie } from '../shared/dice.js';
import { botMove, botName } from '../shared/bot.js';
import { prefs, savePrefs } from './store.js';
import { tint } from './comfort.js';
import { dwell, hurry, paceOf, whose, stops, LINGER, mixing } from '../shared/pace.js';
import { tell, letters } from '../shared/tell.js';
import { fold, foldEvents, unfold, thaw } from '../shared/pile.js';
import { refill } from '../shared/pick.js';
import { mark, stop, lastRun } from './trace.js';
const BEAT = 240000; // free hosts put a quiet server to sleep after 15 minutes, which would end the game
// A combo going round and round: the numbers count up and what's new appears, without a show for every single step.
const SHOW = new Set(['cast', 'trigger', 'resolve', 'done', 'fx', 'tap', 'untap', 'attach']), calm = ev => ev.filter(e => !SHOW.has(e.e));
export class Emitter {
  constructor() { this.defs = {}; this.view = null; this.fn = {}; this.said = {}; this.veiled = new Set(); } on(k, f) { this.fn[k] = f; return this; } emit(k, ...a) { this.fn[k]?.(...a); }
  // Every new state comes with the words for what changed. Returns them.
  take(m) { Object.assign(this.defs, m.defs); if (m.view.match && this.stranger) for (const id of m.view.order) if (id !== m.view.me && !this.met?.has(id)) { (this.met ||= new Set()).add(id); if (this.stranger(m.view.players[id])) this.veiled.add(id); } for (const id of this.veiled) this.cover(m.view, id); const old = this.view, ev = m.events || []; this.view = tint(m.view); thaw(old, ev); let lines = []; const spin = m.view.ask?.loop || old?.ask?.loop; if (spin) ev.splice(0, ev.length, ...calm(ev)); if (ev.length && old && m.view.status !== 'lobby') try { lines = tell(ev, old, m.view, this.defs, m.view.me, this.said); } catch (e) { console.error('tell', e); } if (spin) lines = lines.filter(l => ['again', 'out'].includes(l.k)); this.emit('state', m.view, ev, lines); return lines; }
  // Swaps someone's own pictures for the game's, on this screen only.
  cover(v, id) { const p = v.players[id]; if (p && !p.real) v.players[id] = { ...p, face: '', mat: p.mat?.url ? { id: 'gang' } : p.mat, sleeve: /^pic:/.test(p.sleeve) ? 'classic' : p.sleeve, die: bareDie(p.die), real: { face: p.face, mat: p.mat, sleeve: p.sleeve, die: p.die } }; }
  veil(id, on) { const v = this.view, p = v?.players[id]; on ? this.veiled.add(id) : this.veiled.delete(id); if (!p) return; if (on) this.cover(v, id); else if (p.real) { const { real, ...q } = p; v.players[id] = { ...q, ...real }; } this.emit('state', v, [], []); }
  // While dice are in the air, nothing else happens on the screen.
  gate(on) { if (this.gated === on) return; this.gated = on; if (!on) this.opened?.(); }
  get pace() { return paceOf(prefs.pace); }
  // How far the screen is behind the game, and whether it's waiting for a tap on Next.
  get behind() { return this.line?.length || 0; }
  get held() { return !!this.hold && this.behind > 0 || !!this.view?.hold; }
}
export class Online extends Emitter {
  constructor(code, profile) { super(); this.code = code; this.profile = profile; this.online = true; this.tries = 0; this.open(); this.wake = () => { if (document.visibilityState === 'visible' && this.ws.readyState > 1 && !this.dead) this.open(); }; document.addEventListener('visibilitychange', this.wake); this.beat = setInterval(() => { if (this.ws.readyState === 1) this.ws.send('{"t":"ping"}'); }, BEAT); }
  open() {
    clearTimeout(this.timer); const ws = this.ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws'), key = 'seat:' + this.code; ws.binaryType = 'arraybuffer';
    ws.onopen = () => ws.send(JSON.stringify({ t: 'join', code: this.code, token: prefs[key], key: prefs.name?.trim() ? prefs.key : undefined, name: this.profile.name, profile: this.profile, died: lastRun() || undefined }));
    ws.onmessage = e => { if (typeof e.data !== 'string') return this.emit('sound', new Uint8Array(e.data)); const m = JSON.parse(e.data); if (m.t === 'joined') { this.tries = 0; this.pid = m.pid; this.defs = {}; savePrefs({ [key]: m.token, last: this.code }); this.emit('link', true); } else if (m.t === 'state') this.arrive(m); else if (m.t === 'voice') this.emit('voice', m); else if (m.t === 'poke') { if (!this.veiled.has(m.pid)) this.emit('poke', m); } else if (m.t === 'note') this.emit('note', m.message, m.kind); else if (m.t === 'again') this.emit('again'); else if (m.t === 'error') { if (m.fatal) this.dead = true; this.emit('error', m.message, m.fatal, m.soft && m.act); } };
    ws.onclose = () => { if (this.dead || ws !== this.ws) return; this.emit('link', false); this.timer = setTimeout(() => this.open(), Math.min(8000, 600 * 2 ** this.tries++)); };
  }
  // Rules games send only what changed, and are played back at a pace people can follow.
  arrive(m) {
    mark(m.view, { ...this.defs, ...m.defs });
    if (m.view.rope || this.roped) { this.roped = m.view.status === 'playing' && m.view.rope; this.emit('rope', this.roped && { ...this.roped, until: performance.now() + this.roped.left }, m.view); } // a burning rope doesn't wait for the pace of the screen
    if (m.delta) { const c = { ...this.last.cards }; for (const g of m.delta.gone) delete c[g]; Object.assign(c, m.view.cards); m.view.cards = c; m.view.log = [...this.last.log, ...m.view.log].slice(-160); refill(m.view, this.last); } this.last = m.view; Object.assign(this.defs, m.defs);
    if (!m.view.rules || !m.delta) { this.line = []; clearTimeout(this.timing); this.timing = this.hold = null; this.take(m); return; } (this.line ||= []).push(m);
    // Somebody goes infinite, or wants to know if they may: that's about now, so the screen catches up at once.
    if (m.view.ask?.loop || m.view.ask?.request?.loop) { this.hold = null; return this.step(true); }
    // While it waits for a tap, only news worth tapping for keeps it waiting.
    if (this.hold) { if (this.line.some(x => x.events.length)) return this.emit('queue'); this.hold = null; } if (!this.timing) this.step();
  }
  opened() { if (this.line?.length) this.step(); }
  step(rush) {
    // Dice are out: everything else waits. News about the roll itself still comes through.
    if (this.gated) { clearTimeout(this.timing); this.timing = null; const q = this.line || []; while (q.length && this.view?.first) this.take(q.shift()); for (let i = q.findIndex(m => m.events.some(e => e.e === 'roll' && e.fun && e.pid === m.view.me)); i >= 0; i--) this.take(q.shift()); return; }
    clearTimeout(this.timing); this.timing = this.hold = null; const q = this.line || []; if (!q.length) return; let m = q.shift(); while (q.length && !m.events.length) m = q.shift(); const old = this.view, lines = this.take(m), me = m.view.me, burst = old?.cards[old.stack.at(-1)]?.n > 1 || !!m.view.ask?.loop, /* a pile of the same trigger, resolving one after another */ theirs = !burst && !m.view.solo && m.events.some(e => LINGER[e.e] && whose(e, m.view, old) !== me), pace = theirs ? this.pace : 'fast', long = Math.max(dwell(m.events, pace, letters(lines)), theirs && !rush && Math.max(mixing(m.events, pace, me, old?.turn.n), this.linger?.(m.events, m.view) || 0) || 0), n = q.length, wait = burst ? Math.min(long, 140) : long;
    if (!long || rush || document.hidden) return n ? this.step(rush) : undefined; if (pace === 'step' && lines.some(l => !l.small && l.who !== me)) { this.hold = true; if (n && q.every(x => !x.events.length)) return this.step(); this.emit('queue'); return; }
    this.timing = setTimeout(() => this.step(), Math.min(wait, pace === 'step' ? 700 : 1e4) * hurry(pace, n));
  }
  next() { if (this.view?.hold) return this.act({ a: 'next' }); if (this.hold) this.step(); }
  // Straight to the present.
  skip() { if (this.view?.hold) return this.act({ a: 'next' }); if (this.line?.length) this.step(true); this.hold = null; this.emit('queue'); }
  act(a) { if (a.a === 'profile') { const { a: _, ...p } = a; Object.assign(this.profile, p); } if (a.a === 'r' && this.gated) return; if (a.a === 'r' && this.line?.length) { const n = this.line.at(-1).view.ask?.n; this.step(true); if (n !== a.n && ['ok', 'cancel', 'endTurn'].includes(a.do)) return; } if (this.ws.readyState !== 1) return this.emit('error', 'Reconnecting… try that again in a second.'); this.ws.send(JSON.stringify({ t: 'act', act: a })); }
  // Voice chat: a word about it, and the sound itself. On a line that can't keep up, sound is dropped, never queued.
  say(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  raw(b) { if (this.ws.readyState === 1 && this.ws.bufferedAmount < 6000) this.ws.send(b); }
  leave() { stop(); this.dead = true; clearInterval(this.beat); document.removeEventListener('visibilitychange', this.wake); try { this.ws.send(JSON.stringify({ t: 'leave' })); } catch { /* already closed */ } this.ws.close(); savePrefs({ last: null }); }
}
export class Local extends Emitter {
  constructor(profile, saved) { super(); this.pid = 'me'; this.hist = []; this.mem = {}; this.s = saved || createState('SOLO'); if (!saved) { addPlayer(this.s, 'me', profile); act(this.s, 'me', { ...profile, a: 'profile' }); act(this.s, 'me', { a: 'settings', arena: prefs.arena || 'any', table: prefs.table || 'own' }); } this.due = 0; this.timer = setInterval(() => this.bots(), 200); this.n = this.s.order.length - 1; }
  push(events = []) { const { view: v, need } = view(this.s, 'me'), defs = {}, was = this.piles, now = this.piles = fold(v, this.s.defs); now.view.hold = this.wait; for (const d of need) if (this.s.defs[d]) defs[d] = this.s.defs[d]; return this.take({ view: structuredClone(now.view), defs, events: was ? foldEvents(events, was, now) : events }); }
  // Between its opponents' moves the game leaves time to see what they did, or waits for Next.
  rest(events, old, lines) { const v = this.view, p = this.pace, mine = events.every(e => !LINGER[e.e] || whose(e, v, old) === 'me'); this.due = performance.now() + Math.max(mine ? 900 : p === 'fast' ? 1100 : 1500, dwell(events, mine ? 'fast' : p, letters(lines)), mixing(events, p, 'me', old?.turn.n), !mine && this.linger?.(events, v) || 0); if (this.s.solo) this.due = performance.now() + 420; }
  next() { this.wait = false; this.due = performance.now() + 250; this.push(); } skip() { this.next(); }
  act(a) {
    if (a.a === 'next') return this.next(); this.wait = false; if (a.a === 'start') a = { a: 'start', roll: true };
    if (a.a === 'addBot') { const id = 'b' + ++this.n, r = addPlayer(this.s, id, { name: botName(Object.values(this.s.players).map(p => p.name), a.name), bot: true }); if (r.error) return this.emit('error', r.error); act(this.s, id, { a: 'setDeck', deck: a.deck }); act(this.s, id, { a: 'profile', mat: { id: a.mat }, die: someDie() }); this.s.players[id].ready = true; return this.push(); }
    // Another game against the same computers, with the same deck or a new one, straight away.
    if (a.a === 'rematch') { if (this.s.status !== 'ended') return; act(this.s, 'me', { a: 'toLobby' }); if (a.deck) { const r = act(this.s, 'me', { a: 'setDeck', deck: a.deck }); if (r.error) return this.emit('error', r.error); } this.push(); return this.act({ a: 'start' }); }
    const r = act(this.s, 'me', unfold(a, this.piles), this.hist); if (r.error) return this.emit('error', r.error, false, r.soft && a); if (a.a === 'start') this.hist.length = 0; this.after(r.events); const old = this.view; this.rest(r.events, old, this.push(r.events));
  }
  // A deck tried out alone, against a dummy. `again` shuffles up and deals a new hand on the spot.
  alone(deck, id) { this.s.solo = { deck: id }; addPlayer(this.s, 'dummy', { name: 'Dummy', bot: true, dummy: true }); act(this.s, 'dummy', { a: 'profile', mat: { id: 'gang' } }); act(this.s, 'me', { a: 'setDeck', deck }); return this.again(); }
  again() { this.hist.length = 0; act(this.s, 'me', { a: 'toLobby' }); const r = act(this.s, 'me', { a: 'start' }); if (r.error) return this.emit('error', r.error, true); this.s.solo.n = (this.s.solo.n || 0) + 1; this.push(r.events); }
  after(ev) { for (const e of [...ev]) if (e.e === 'danger' && this.s.players[e.pid].bot && !this.s.players[e.pid].dummy && !this.s.players[e.pid].out) ev.push(...act(this.s, e.pid, { a: 'concede' }, this.hist).events); }
  bots() { if (this.s.status !== 'playing' || this.paused || document.hidden) return; if (this.s.first) { const ev = rolling(this.s); if (ev) { this.due = performance.now() + 1500; this.after(ev); this.push(ev); } return; } if (this.gated || this.wait || performance.now() < this.due) return; for (const id of this.s.order) { if (!this.s.players[id].bot) continue; const m = botMove(this.s, id, (this.mem[id] ||= {})); if (!m) continue; let r = act(this.s, id, m, this.hist); if (r.error) r = act(this.s, id, { a: 'nextTurn', force: true }, this.hist); this.after(r.events); const old = this.view; this.wait = this.pace === 'step' && stops(r.events, this.s); this.rest(r.events, old, this.push(r.events)); return; } }
  leave() { clearInterval(this.timer); }
}
