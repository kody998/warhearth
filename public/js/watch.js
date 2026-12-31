// Following along while somebody else plays. The camera goes round to whoever's turn it is, and every card they play is held up
// for the table to read before it lands. Anything you need to do yourself brings you straight back to your own seat.
import { h, icon, toast } from './ui.js';
import { cardImg, backImg } from './art.js';
import { Arrow } from './aim.js';
import { prefs, savePrefs } from './store.js';
import * as audio from './audio.js';
import { still as lessMotion } from './comfort.js';
const LONG = { step: 2700, slow: 2700, normal: 1850, fast: 950 }, IN = 460, OUT = 330, VERB = { cast: 'casts', land: 'plays', use: 'uses' };
export const follows = () => prefs.watch !== false, holdsUp = () => prefs.shows !== false;
export class Watcher {
  constructor(game) { this.g = game; this.queue = []; this.next = new Map(); this.arrow = new Arrow(game.root, lessMotion()); game.root.addEventListener('pointerdown', () => this.hurry(), true); }

  // ---- the camera
  // Whose chair to stand behind, if anyone's.
  who() { const g = this.g, v = g.view, id = v?.turn?.active; return !follows() || !g.ready || g.net.lesson || v?.solo || g.stage.calm || v.status !== 'playing' || !v.turn.n || id === v.me || !v.players[id] || v.players[id].out || this.stay === v.turn.n || (g.net.pace === 'fast' && v.players[id].bot) ? null : id; }
  // Is there something for me to do at my own side of the table?
  called() { const g = this.g, v = g.view, a = v.rules && !g.net.behind && v.ask; return !!g.mode || g.mustBlock() || !!g.my.todo?.length || !!a && !a.busy && ['block', 'pick', 'pay', 'attack', 'starter'].includes(a.kind); }
  look(turned) {
    const g = this.g, b = g.board; if (!b?.view || g.roller.mode) return; const id = this.who(), need = !!id && this.called(); // While you're reading a card or choosing something, the table stays put. The camera catches up once you're done.
    if (g.mode || g.sel && !need) { this.due = Math.max(this.due || 0, turned ? 2 : 1); if (!need) return; turned = false; } else this.due = 0; if (turned && follows() && b.focus && b.focus !== 'all') b.focus = null;
    if (!id || need) { clearTimeout(this.t); this.t = null; this.away = need; return b.follow(null); } if (this.away) { this.t ||= setTimeout(() => { this.t = null; this.away = false; this.look(); }, 1300); return; } b.follow(id);
  }
  late() { const d = this.due; if (d) { this.due = 0; this.look(d === 2); } }
  // You went back to your seat by hand, so the camera leaves you there until the next turn.
  left() { this.stay = this.g.view?.turn.n; this.g.redrawTurn(); }
  toggle(on = !follows()) { savePrefs({ watch: on }); this.stay = null; this.g.tips?.did('watch'); audio.sfx('click'); this.look(); this.g.redrawTurn(); this.g.drawView(); toast(on ? 'The camera follows whoever’s turn it is.' : 'The camera stays at your seat.'); }
  // The switch beside the name of whoever's turn it is.
  eye() { const v = this.g.view; if (v.turn.active === v.me || this.g.net.lesson) return null; const on = follows() && this.stay !== v.turn.n; return h('button.eyebtn', { type: 'button', 'aria-pressed': String(on), title: on ? 'Following their turn. Tap to stay at your own seat' : 'Follow their turn', 'aria-label': 'Follow their turn', onclick: e => { e.stopPropagation(); if (follows() && this.stay === v.turn.n) { this.stay = null; this.look(); this.g.redrawTurn(); } else this.toggle(); } }, icon('eye')); }

  // ---- the card
  // Which of these moves deserve to be held up: spells, lands from the hand, and abilities somebody chose to use.
  worth(events, v) {
    const g = this.g; if (!holdsUp() || !g.ready || g.net.lesson || document.hidden || g.roller.busy || v.status !== 'playing' || events.length > 60) return []; const out = [];
    for (const e of events) { const c = v.cards[e.iid]; if (!c || c.hidden || c.down) continue; const by = e.pid || c.ctrl, kind = e.e === 'cast' ? 'cast' : e.e === 'move' && e.to === 'battlefield' && e.from?.zone === 'hand' && /Land/.test(e.type || '') ? 'land' : e.e === 'trigger' && (e.active || c.ability && !c.trigger) ? 'use' : null; if (!kind || by === v.me || !v.players[by] || !g.net.defs[c.def]) continue; if (kind !== 'cast' && g.net.pace === 'fast') continue; out.push({ iid: e.iid, by, kind, from: e.from?.zone || e.from || 'hand', src: e.src, boss: kind === 'cast' && !!e.commander, def: g.net.defs[c.def], face: c.face || 0, aims: (c.targets || []).filter(t => v.players[t] || v.cards[t]), text: kind === 'use' ? c.text : '' }); }
    return out.slice(0, 3);
  }
  ms(x) { const t = LONG[this.g.net.pace] || LONG.normal; return x.boss ? Math.max(2300, t) : x.kind === 'land' ? t * .68 : t; }
  time(events, v) { return this.worth(events, v).reduce((n, x) => n + this.ms(x), 0); }
  // Before the table moves: what will be shown, and how long a land has to wait for its picture to come down.
  plan(events, v, lines) { this.next.clear(); const l = this.worth(events, v); let t = 0; for (const x of l) { t += this.ms(x); this.next.set(x.iid, { x, at: t }); } this.queue.push(...l.filter(x => !x.boss)); if (this.queue.length > 3) this.queue.splice(0, this.queue.length - 3); for (const k of lines) if (['cast', 'land', 'ability'].includes(k.k) && k.iids?.some(i => this.next.has(i)) && !k.big) k.shown = true; if (l.length && this.on) this.hurry(); }
  delay(iid) { const n = this.next.get(iid); return n?.x.kind === 'land' ? (n.at - 60) / 1000 : 0; }
  // How long the cards held up right now will hide the table.
  held() { return Math.max(0, ...[...this.next.values()].map(n => n.at)) / 1000; }
  hurry() { this.rush?.(); }
  async run() { if (this.on || !this.queue.length) return; this.on = true; const root = this.g.root; root.classList.add('showing'); while (this.queue.length) { const x = this.queue.shift(); try { await this.show(x); } catch { this.el?.remove(); } } root.classList.remove('showing'); this.on = false; this.g.crier.place(); }
  wait(ms) { return new Promise(ok => { const t = setTimeout(ok, ms); this.rush = () => { clearTimeout(t); ok(); }; }); }
  aim(t) { const v = this.g.view, c = v.cards[t], p = v.players[t]; if (p) return t === v.me ? 'you' : p.name; const n = this.g.name(c), o = c.ctrl || c.owner; return o === v.me ? `your ${n}` : `${v.players[o]?.name}’s ${n}`; }
  async show(x) {
    const g = this.g, v = g.view, s = g.stage, b = g.board, p = v.players[x.by], W = s.w, H = s.h, port = W / H < .8, low = H < 480, calm = s.calm, k = x.kind === 'cast' ? 1 : .8, ch = Math.round((low ? H * .72 : Math.min(H * .55, 470)) * k), cw = Math.round(ch * 63 / 88), cx = low ? W * .4 : W / 2, cy = low ? H * .47 : (port ? 136 : 84) + ch / 2 + (k < 1 ? 26 : 0), long = this.ms(x) - OUT;
    const at = q => { const r = s.screen(q); return r.ok === false ? null : { x: Math.max(-cw, Math.min(W + cw, r.x)), y: Math.max(-ch, Math.min(H + ch, r.y)) }; }, F = b.flat?.on && b.flat, start = F ? F.rect(x.kind === 'use' ? x.src : x.by) || F.rect(x.by) : at(x.kind === 'use' && b.cards.has(x.src) ? b.posOf(x.src) : x.from === 'hand' ? b.handPos(x.by) : b.pilePos(x.by, ['graveyard', 'exile', 'command', 'library'].includes(x.from) ? x.from : 'library', .4)) || { x: W / 2, y: -ch };
    const pic = cardImg(x.def, x.face, { eager: true }), sharp = cardImg(x.def, x.face, { eager: true, big: true }); sharp.decode?.().then(() => { if (pic.isConnected) pic.replaceWith(sharp); }).catch(() => { /* the usual size will do */ }); const name = x.def.faces[x.face]?.name || x.def.name, aims = x.aims.map(t => this.aim(t)), more = aims.length > 2 ? `${aims.slice(0, 2).join(', ')} and ${aims.length - 2} more` : aims.join(' and '), text = (x.text || '').replace(/\([^)]*\)/g, '').replace(/^.*?: /, '').trim(), flip = h('div.huflip', h('div.huf', pic), h('div.hub', backImg(p.sleeve, ''))), card = h('div.hucard', { style: { width: cw + 'px', height: ch + 'px' } }, flip), cap = h('div.hucap', g.hero(x.by, 'held'), h('p', h('small', `${p.name} ${VERB[x.kind]}`), h('b', name), more ? h('span', icon('star'), more) : text ? h('span', text.length > 96 ? text.slice(0, 92) + '…' : text) : null)), el = this.el = h('div.heldup', { class: x.kind, style: { '--pc': p.color } }, card, cap); g.root.append(el);
    if (low) Object.assign(cap.style, { left: cx + cw / 2 + 12 + 'px', top: cy + 'px', transform: 'translateY(-50%)', maxWidth: Math.max(150, W - cx - cw / 2 - 26) + 'px' }); else Object.assign(cap.style, { left: cx + 'px', top: cy + ch / 2 - 16 + 'px', transform: 'translateX(-50%)' });
    if (port) { const me = g.root.querySelector('.me')?.getBoundingClientRect(), r = cap.getBoundingClientRect(); if (me && r.bottom > me.top - 6) cap.style.top = Math.max(0, r.top - (r.bottom - me.top + 6)) + 'px'; }
    const put = (q, z) => `translate(${(q.x - cw / 2).toFixed(1)}px,${(q.y - ch / 2).toFixed(1)}px) scale(${z.toFixed(3)})`, mid = { x: cx, y: cy }, keep = { duration: IN, fill: 'both', easing: 'cubic-bezier(.2,.9,.25,1)' }; audio.sfx('whoosh', { v: .45, rate: 1.1 });
    if (calm) card.style.transform = put(mid, 1); else { card.animate([{ transform: put(start, .16), opacity: .2 }, { transform: put({ x: (start.x * .35 + cx * .65), y: Math.min(start.y, cy) * .4 + cy * .6 }, .8), opacity: 1, offset: .55 }, { transform: put(mid, 1), opacity: 1 }], keep); flip.animate([{ transform: `rotateY(${x.kind === 'use' ? 0 : 180}deg) rotateZ(-10deg)` }, { transform: 'rotateY(14deg) rotateZ(1deg)', offset: .8 }, { transform: 'none' }], keep); flip.animate([{ transform: 'rotateY(-7deg) rotateX(3deg)' }, { transform: 'rotateY(7deg) rotateX(-2deg)' }], { delay: IN, duration: 3000, direction: 'alternate', iterations: 3, easing: 'ease-in-out', composite: 'add' }); }
    requestAnimationFrame(() => cap.classList.add('on')); const goal = () => { if (F) { const r = F.rect(x.iid); return r && { x: r.x, y: r.y, z: Math.max(.08, Math.min(1, r.w / cw)) }; } const m = b.cards.get(x.iid), q = m && (m.visible === false || x.kind !== 'land' ? m.userData.goal.p || m.position : m.position), a = q && at(q); return a && { ...a, z: Math.max(.08, Math.min(1, s.screen(q.clone().add(b.right().multiplyScalar(b.cw * (m.userData.goal.s || 1)))).x - s.screen(q).x) / cw) }; };
    if (x.aims.length) this.wait2 = setTimeout(() => { const t = x.aims.find(t => t !== v.me && (v.players[t] || b.cards.has(t))) || x.aims[0], q = F ? F.rect(t) : at(b.posOf(t)); for (const t2 of x.aims) g.fx.ring(b.posOf(t2).setY(.15), { color: p.color, r: b.ch * 1.25, mode: 1, dur: 1.8 }); const raw = q && (F ? q : s.screen(b.posOf(t))); if (q && el.isConnected && raw.x > 8 && raw.x < W - 8 && raw.y > (port ? 92 : 8) && raw.y < H - 8) this.arrow.show(() => ({ x: cx, y: cy + ch * .1 }), q.x, q.y, 'aim', t); }, IN * .8);
    await this.wait(long); clearTimeout(this.wait2); this.arrow.hide(); cap.classList.remove('on'); const d = goal(); let out; if (calm || !d) out = card.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }); else { out = card.animate([{ transform: put(mid, 1), opacity: 1 }, { transform: put(d, d.z), opacity: 1, offset: .86 }, { transform: put(d, d.z), opacity: 0 }], { duration: OUT, fill: 'both', easing: 'cubic-bezier(.55,0,.85,.4)' }); }
    this.rush = null; await out.finished.catch(() => {}); el.remove(); if (this.el === el) this.el = null;
  }
  clear() { this.queue = []; this.next.clear(); clearTimeout(this.t); clearTimeout(this.wait2); this.arrow.hide(); this.hurry(); this.el?.remove(); this.el = null; this.t = null; this.away = false; }
}
