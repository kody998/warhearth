// Two ways to play through one interface: Online (WebSocket to the server) and Local (the engine in this tab, with practice opponents).
import { createState, addPlayer, act, view } from '../shared/engine.js';
import { botMove } from '../shared/bot.js';
import { prefs, savePrefs } from './store.js';
// How long to linger on a moment, so a fast computer opponent doesn't play its whole turn in a blink.
const LINGER = { cast: 900, trigger: 700, resolve: 750, countered: 900, attack: 1000, block: 700, combat: 1200, turn: 700, wipe: 1300, move: 260, token: 450, fx: 600, life: 350, counter: 300, draw: 220, mill: 500, out: 1500, crown: 700, day: 900, control: 700, attach: 450 };
const BEAT = 240000; // free hosts put a quiet server to sleep after 15 minutes, which would end the game
class Emitter { constructor() { this.defs = {}; this.view = null; this.fn = {}; } on(k, f) { this.fn[k] = f; return this; } emit(k, ...a) { this.fn[k]?.(...a); } take(m) { Object.assign(this.defs, m.defs); this.view = m.view; this.emit('state', m.view, m.events || []); } }
export class Online extends Emitter {
  constructor(code, profile) { super(); this.code = code; this.profile = profile; this.online = true; this.tries = 0; this.open(); this.wake = () => { if (document.visibilityState === 'visible' && this.ws.readyState > 1 && !this.dead) this.open(); }; document.addEventListener('visibilitychange', this.wake); this.beat = setInterval(() => { if (this.ws.readyState === 1) this.ws.send('{"t":"ping"}'); }, BEAT); }
  open() {
    clearTimeout(this.timer); const ws = this.ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws'), key = 'seat:' + this.code;
    ws.onopen = () => ws.send(JSON.stringify({ t: 'join', code: this.code, token: prefs[key], name: this.profile.name, profile: this.profile }));
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'joined') { this.tries = 0; this.pid = m.pid; this.defs = {}; savePrefs({ [key]: m.token, last: this.code }); this.emit('link', true); } else if (m.t === 'state') this.arrive(m); else if (m.t === 'note') this.emit('note', m.message, m.kind); else if (m.t === 'error') { if (m.fatal) this.dead = true; this.emit('error', m.message, m.fatal, m.soft && m.act); } };
    ws.onclose = () => { if (this.dead || ws !== this.ws) return; this.emit('link', false); this.timer = setTimeout(() => this.open(), Math.min(8000, 600 * 2 ** this.tries++)); };
  }
  // Rules games send only what changed, and are played back at a pace people can follow.
  arrive(m) {
    if (m.delta) { const c = { ...this.last.cards }; for (const g of m.delta.gone) delete c[g]; Object.assign(c, m.view.cards); m.view.cards = c; m.view.log = [...this.last.log, ...m.view.log].slice(-160); } this.last = m.view; Object.assign(this.defs, m.defs);
    if (!m.view.rules || !m.delta) { this.line = []; clearTimeout(this.pace); this.pace = null; return this.take(m); } (this.line ||= []).push(m); if (!this.pace) this.step();
  }
  step(rush) {
    this.pace = null; const q = this.line || []; if (!q.length) return; let m = q.shift(); while (q.length && !m.events.length) m = q.shift(); this.take(m); const n = q.length, long = Math.max(0, ...m.events.map(e => LINGER[e.e] || 0)); if (!long || rush || document.hidden) return q.length ? this.step(rush) : undefined;
    this.pace = setTimeout(() => this.step(), long * (n > 40 ? .12 : n > 18 ? .35 : n > 8 ? .65 : 1));
  }
  act(a) { if (a.a === 'r' && this.line?.length) { clearTimeout(this.pace); const n = this.line.at(-1).view.ask?.n; this.step(true); if (n !== a.n && ['ok', 'cancel', 'endTurn'].includes(a.do)) return; } if (this.ws.readyState !== 1) return this.emit('error', 'Reconnecting… try that again in a second.'); this.ws.send(JSON.stringify({ t: 'act', act: a })); }
  leave() { this.dead = true; clearInterval(this.beat); document.removeEventListener('visibilitychange', this.wake); try { this.ws.send(JSON.stringify({ t: 'leave' })); } catch { /* already closed */ } this.ws.close(); savePrefs({ last: null }); }
}
export class Local extends Emitter {
  constructor(profile, saved) { super(); this.pid = 'me'; this.hist = []; this.mem = {}; this.s = saved || createState('SOLO'); if (!saved) { addPlayer(this.s, 'me', profile); act(this.s, 'me', { ...profile, a: 'profile' }); } this.timer = setInterval(() => this.bots(), 1500); this.n = this.s.order.length - 1; }
  push(events = []) { const { view: v, need } = view(this.s, 'me'), defs = {}; for (const d of need) if (this.s.defs[d]) defs[d] = this.s.defs[d]; this.take({ view: structuredClone(v), defs, events }); }
  act(a) {
    if (a.a === 'addBot') { const id = 'b' + ++this.n, r = addPlayer(this.s, id, { name: a.name || ['Bramble', 'Old Tallow', 'Pim', 'Sorrel', 'Gant'][(this.n - 1) % 5], bot: true }); if (r.error) return this.emit('error', r.error); act(this.s, id, { a: 'setDeck', deck: a.deck }); act(this.s, id, { a: 'profile', mat: { id: a.mat } }); this.s.players[id].ready = true; return this.push(); }
    const r = act(this.s, 'me', a, this.hist); if (r.error) return this.emit('error', r.error, false, r.soft && a); if (a.a === 'start') this.hist.length = 0; this.after(r.events); this.push(r.events);
  }
  after(ev) { for (const e of [...ev]) if (e.e === 'danger' && this.s.players[e.pid].bot && !this.s.players[e.pid].out) ev.push(...act(this.s, e.pid, { a: 'concede' }, this.hist).events); }
  bots() { if (this.s.status !== 'playing' || this.paused || document.hidden) return; for (const id of this.s.order) { if (!this.s.players[id].bot) continue; const m = botMove(this.s, id, (this.mem[id] ||= {})); if (!m) continue; let r = act(this.s, id, m, this.hist); if (r.error) r = act(this.s, id, { a: 'nextTurn', force: true }, this.hist); this.after(r.events); this.push(r.events); return; } }
  leave() { clearInterval(this.timer); }
}
