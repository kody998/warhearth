// Doing the same thing over and over, on the screen: the bar above your hand that offers it and shows how far it is, and the window that asks how often.
import { h, btn, ibtn, rich } from './ui.js';
import { about, stepsOf } from '../shared/again.js';
import * as audio from './audio.js';
const num = n => Number(n).toLocaleString('en-US'), QUICK = [5, 10, 25, 50, 100, 250, 1000];

export class Repeat {
  constructor(g) { this.g = g; this.el = h('div.enc', { role: 'status', 'aria-live': 'off' }); g.mid.append(this.el); }
  draw() {
    const { g, el } = this, a = g.ask, v = g.view, l = v.status === 'playing' && a.loop, off = a.request || a.opening || a.first || v.status !== 'playing', kept = !off && !l && v.stack.length > 0 && a.keeps?.length && this.kept(a.keeps), offer = !off && !l && a.again === 2 && !g.net.behind && !g.my.out;
    const sig = l ? JSON.stringify([l, !!a.playable?.length, a.auto, a.keeps]) : kept ? 'kept' + kept : offer ? 'offer' : ''; if (el.dataset.sig === sig) return; el.dataset.sig = sig; el.className = 'enc' + (sig ? ' on' : '') + (l ? ' run' : ''); if (!l?.self) delete el.dataset.k; if (!sig) return el.replaceChildren();
    if (kept) return el.replaceChildren(h('span', kept), this.mine());
    if (!l) return el.replaceChildren(h('span', 'Going infinite?'), btn('Repeat this', 'redo', () => this.ask()));
    if (l.self) { this.need = this.need && el.dataset.k === 'self' || a.playable?.length || !a.auto; el.dataset.k = 'self'; this.bar = null; const who = v.players[l.pid], k = v.players[v.me]?.out ? '' : l.calm ? 'ask' : this.need ? 'calm' : ''; return el.replaceChildren(h('div.enct', h('b', `It runs by itself: round ${num(l.at)}`), h('small', a.keeps?.length ? this.kept(a.keeps) : who ? `${l.pid === v.me ? 'Your' : `${who.name}’s`} triggers set each other off` : 'Triggers set each other off')), h('i.encb.free', h('i')), h('span.enck', k && k !== 'ask' && this.pass(k), a.keeps?.length ? this.mine() : k === 'ask' && this.pass(k))); }
    const mine = !l.self && l.pid === v.me, done = Math.min(l.of, Math.max(0, l.at - 1)), who = mine ? 'Repeating' : `${v.players[l.pid]?.name} repeats a combo`;
    // The bar itself stays, so it glides along instead of starting over with every number.
    if (!this.bar?.isConnected) el.replaceChildren(h('div.enct', this.what = h('b'), this.when = h('small')), this.bar = h('i.encb', h('i')), this.keys = h('span.enck'));
    const count = `${num(l.at)} of ${num(l.of)}`; this.what.textContent = mine ? `${who}: ${count}` : who; this.when.textContent = [!mine && count, l.left && about(l.left)].filter(Boolean).join(' · '); this.bar.firstChild.style.width = `${Math.round(done / l.of * 100)}%`;
    const k = mine ? 'stop' : v.players[v.me]?.out ? '' : l.calm ? 'ask' : 'calm'; if (this.keys.dataset.k === k) return; this.keys.dataset.k = k;
    this.keys.replaceChildren(...(k ? [this.pass(k)] : []));
  }
  // An answer the player left to the table, and the way to take it back.
  kept(l) { const { g } = this, v = g.view, x = l.at(-1); return x.say ? `Always “${x.say}”` : `Always ${x.id === v.me ? 'you' : v.players[x.id]?.name || (v.cards[x.id] ? g.name(v.cards[x.id]) : 'the same')}`; }
  mine() { return btn('Let me choose', null, () => { audio.sfx('click'); this.g.act({ a: 'r', n: this.g.ask.n, do: 'same', on: false }); }); }
  send(o) { audio.sfx('click'); this.g.act({ a: 'r', n: this.g.ask.n, do: 'again', ...o }); }
  pass(k) { return btn({ stop: 'Stop', calm: 'Let it run', ask: 'Let me respond' }[k], null, () => this.send(k === 'stop' ? { stop: true } : { calm: k === 'calm' })); }
  ask() { const { g } = this; if (g.stale()) return; if (!g.ask.again) return g.refused('Do your combo once first, and let it resolve. Then you can repeat it.'); audio.sfx('click'); g.r({ do: 'again' }); }
}
// How often, and from which step on. The first guess is nearly always right, so the steps only have to be read.
export function askRepeat(q, say, make, foot) {
  const all = (q.options || []).map(o => o.label), most = q.most || 1000; let n = 10, from = q.selected?.[0] ?? 0, more = false;
  const list = h('ol.encs'), i = h('input', { id: 'q-num', type: 'number', inputMode: 'numeric', min: 1, max: most, value: n, 'aria-label': 'How many times', oninput: () => { n = Math.min(most, Math.max(1, parseInt(i.value, 10) || 1)); mark(); }, onblur: () => { i.value = n; } });
  const set = x => { n = Math.min(most, Math.max(1, x)); i.value = n; mark(); }, quick = h('div.encq', QUICK.filter(x => x <= most).map(x => h('button', { type: 'button', onclick: () => { audio.sfx('click'); set(x); } }, num(x)))), go = () => say({ from, n }), ok = btn('Repeat', 'redo', go, 'go');
  const mark = () => { for (const b of quick.children) b.setAttribute('aria-pressed', String(b.textContent === num(n))); ok.querySelector('span').textContent = n === 1 ? 'Repeat once' : `Repeat ${num(n)} times`; };
  const start = at => { audio.sfx('click'); from = at; draw(); }, step = (s, on, cls = '') => h('li', { class: cls }, h('button', { type: 'button', 'aria-pressed': String(on), onclick: () => start(s.i) }, h('span', rich(s.t)), s.n > 1 && h('b', `×${s.n}`), on && h('em', 'Starts here')));
  const draw = () => { const before = stepsOf(all.slice(0, from)), round = stepsOf(all, from); list.replaceChildren(...(more ? before.map(s => step(s, false, 'no')) : before.length ? [h('li', h('button.encm', { type: 'button', onclick: () => { more = true; draw(); } }, 'It starts earlier'))] : []), ...round.map((s, k) => step(s, !k))); };
  make('Repeat your combo', h('form.encf', { onsubmit: e => { e.preventDefault(); go(); } }, all.length ? h('div', h('h4', 'One round'), list) : q.message && h('p.qm', q.message), h('div', h('h4', 'How many more times?'), h('div.step', ibtn('Less', 'minus', () => set(n - 1)), i, ibtn('More', 'plus', () => set(n + 1))), quick), h('p.dim', 'Every round really happens, and you can stop at any time.')), { wide: false, cls: 'again' });
  draw(); foot(btn('Not now', null, () => say(null), 'quiet'), ok); mark();
}
