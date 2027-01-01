// The full table: everybody's real playmat side by side, with what's on it, so the whole game can be read at a glance.
// It only shows. Taps, drags and long looks still go to the 3D table underneath, which asks here what's under the finger,
// so choosing a target or an attacker works the same way, and nothing you were in the middle of is lost when you switch.
import { h, icon } from './ui.js';
import { cardImg, backImg, matUrl, portrait } from './art.js';
import { cell, order, pack, bands } from '../shared/flat.js';
import { badge } from '../shared/badge.js';
import { numericPT } from '../shared/engine.js';
import { brief, stats } from '../shared/brief.js';
import { alike } from '../shared/pile.js';
import * as cmdr from './cmdr.js';
import { prefs } from './store.js';
const inside = (r, x, y) => r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

export class Flat {
  constructor(g) { this.g = g; this.near = false; this.mats = new Map(); this.el = h('div.fulltab', { hidden: true, role: 'group', 'aria-label': 'The full table' }); g.labels.before(this.el); }
  get on() { return !this.el.hidden; }
  // Shown whenever that's the view you picked, except while you've gone up to one of the mats to look closer.
  wants() { const g = this.g, f = g.board?.focus, v = g.view; return prefs.view === 'full' && !!v && !g.net.lesson && g.ready && !g.prep && v.status === 'playing' && v.turn.n > 0 && !g.roller?.mode && !this.near && (!f || f === 'all'); }
  // Asked on every frame, so it's never a step behind the table.
  frame() {
    const w = this.wants(); if (w !== this.on) { this.el.hidden = !w; this.g.root.classList.toggle('flaton', w); this.sets = null; if (w) { this.el.classList.add('fresh'); setTimeout(() => this.el.classList.remove('fresh'), 420); this.draw(); } this.g.settle(); this.g.seatPill(this.g.board.focus); }
    if (!w) return; const b = this.g.board, s = [b.sel, b.hot, b.usable, this.g.doom]; if (!this.sets || s.some((x, i) => x !== this.sets[i] || (x?.size || 0) !== this.sizes[i])) { this.sets = s; this.sizes = s.map(x => x?.size || 0); this.marks(); }
    const t = performance.now(); if (t - (this.at || 0) > 240) { this.at = t; const r = this.room(); if (this.g.army || ['x', 'y', 'w', 'h'].some(k => Math.abs(r[k] - (this.box?.[k] ?? -99)) > 3)) this.draw(); }
  }
  // The part of the screen nothing else stands on: under the bar at the top, and above your hand and whatever is being asked.
  room() {
    const g = this.g, W = g.root.clientWidth, H = g.root.clientHeight, low = H < 480, slim = W <= 600, r = e => (e?.offsetWidth ? e.getBoundingClientRect() : null); let top = 8, left = 6, right = W - 6, end = H - 8;
    if (low) { const t = r(g.chips.parentNode.querySelector('.tools')); if (t) right = Math.min(right, t.left > W * .7 ? W - 6 : right); top = Math.max(t?.bottom || 0, r(g.phases)?.bottom || 0) + 5; } else for (const e of [g.root.querySelector('.tools'), g.phases, g.phases.querySelector('.sub'), slim ? g.prac?.el : null]) { const q = r(e); if (q && q.top < H * .3) top = Math.max(top, q.bottom + 6); }
    const hand = [...g.handEls.values()].reduce((n, e) => Math.min(n, r(e)?.top ?? n), H), me = r(g.me)?.top ?? H, turn = r(g.turn)?.top ?? H, tucked = g.root.classList.contains('tucked'); end = Math.min(end, (tucked ? Math.min(me, turn) : Math.min(hand, low ? H : me, slim ? turn : H)) - 8);
    if (W > 900) { const q = r(g.stackBox); if (q && q.left < 60) left = q.right + 8; } // on a wide screen the stack gets a column of its own
    if (W > 900 && g.prac?.open) { const q = r(g.prac.el); if (q && q.left > W * .6) right = q.left - 8; } // and so do the odds, so they never lie over somebody's totals
    const ask = [...g.mid.children].reduce((n, e) => { const q = r(e); return q && q.width > W * (slim ? .5 : .3) ? Math.min(n, q.top) : n; }, H); end = Math.max(top + (H - top) * (low ? .42 : slim ? .3 : .38), Math.min(end, ask - 8)); return { x: left, y: top, w: right - left, h: end - top };
  }
  draw() {
    if (!this.on) return; const g = this.g, v = g.view; this.fights = g.army ? g.sending({ army: g.army }) : v.combat; const box = this.box = this.room(), ids = order(v.order, v.me), low = box.h < 300, big = box.w > 900, cells = cell(ids.length, box.w, box.h, 6); g.root.style.setProperty('--fend', box.y + box.h - (box.w > 900 ? 60 : 44) + 'px'); for (const [id, m] of this.mats) if (!ids.includes(id)) { m.el.remove(); this.mats.delete(id); }
    ids.forEach((id, i) => { const c = cells[i]; this.mat(id, { x: box.x + c.x, y: box.y + c.y, w: c.w, h: c.h }, low, big); }); this.marks();
  }
  mat(id, r, low, big) {
    const g = this.g, v = g.view, p = v.players[id], me = id === v.me; let m = this.mats.get(id); if (!m) { m = { el: h('section.fmat', { role: 'group' }), art: h('i.fart', { 'aria-hidden': 'true' }), head: h('button.fhead', { type: 'button', onclick: () => g.tap({ who: id, flat: true }) }), body: h('div.fbody'), tiles: new Map() }; m.el.append(m.art, m.body, m.head); this.mats.set(id, m); this.el.append(m.el); }
    m.r = r; Object.assign(m.el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); m.el.style.setProperty('--pc', p.color); const active = v.turn.active === id && !p.out; m.el.classList.toggle('active', active); m.el.classList.toggle('out', !!p.out); m.el.classList.toggle('mine', me);
    const url = matUrl(p.mat, !big); if (m.url !== url) { m.url = url; m.art.style.backgroundImage = `url("${url.replace(/["\\]/g, '')}")`; }
    const hh = m.hh = low ? 28 : r.w < 260 ? 46 : 38; m.head.style.height = hh + 'px'; m.el.classList.toggle('tall', hh > 40); m.el.classList.toggle('slim', low && r.w < 260); m.el.classList.toggle('thin', r.w < 130); this.top(m, id, p, active);
    const zone = p.zones.battlefield.map(i => v.cards[i]).filter(Boolean), boss = Object.values(v.cards).filter(c => c.commander && c.owner === id && c.zone === 'command'), sets = bands(zone, c => g.type(c)).map(l => (l.kind === 'land' ? alike(v, l.ids).map(a => ({ iid: a.find(i => g.board.usable?.has(i)) || a[0], n: a.reduce((n, i) => n + (v.cards[i].n || 1), 0), land: true })) : l.ids.map(i => ({ iid: i, n: v.cards[i].n || 1 }))));
    if (boss.length) { const l = boss.map(c => ({ iid: c.iid, n: 1, boss: true })), at = sets.findIndex(s => !s.some(t => /Creature|Planeswalker/.test(g.type(v.cards[t.iid])))); at < 0 ? sets.push(l) : sets[at][0].land ? sets.splice(at, 0, l) : sets[at].unshift(...l); } const pad = low ? 3 : 5, W = r.w - pad * 2, H = r.h - hh - pad, at = pack(sets, W, H, { max: big ? Math.min(118, r.h * .34) : low ? 62 : 74 }), live = new Set(); m.rects = [];
    for (const t of at) { live.add(t.iid); this.tile(m, t, pad, hh); } for (const [i, e] of m.tiles) if (!live.has(i)) { e.remove(); m.tiles.delete(i); }
  }
  // Who it is and how they're doing: life first, then what you'd ask across the table.
  top(m, id, p, active) {
    const g = this.g, v = g.view, cd = cmdr.worst(p), hit = g.fc?.players[id], live = g.live && hit && (hit.dmg || hit.poison) && !p.out, tax = Object.values(p.tax || {}).reduce((a, b) => a + b, 0) * 2, sig = JSON.stringify([p.name, p.life, p.face, p.sleeve, p.zones.hand.length, p.zones.library, p.zones.graveyard.length, p.zones.exile.length, cd, p.poison, active, p.out, v.monarch === id, v.initiative === id, live && [hit.dmg, hit.poison, hit.out], tax, m.hh, g.hero(id, 'flat').set]); if (m.sig === sig) return; const was = m.life; m.sig = sig; m.life = p.life; const some = (k, i, n, say, cls = '') => n > 0 && h('span.fs', { class: cls, title: say }, icon(i), String(n));
    m.head.setAttribute('aria-label', `${p.name}, ${p.out ? 'out of the game' : `${p.life} life`}${active ? ', their turn' : ''}, ${p.zones.hand.length} cards in hand${cd ? `, ${cd} of ${cmdr.lethal(v)} commander damage` : ''}`); const lf = h('b.flife', { class: brief(p.life).length > 3 ? 'long' : '' }, p.out ? icon('skull') : brief(p.life)); if (was != null && was !== p.life) lf.classList.add(p.life < was ? 'down' : 'up');
    m.head.replaceChildren(h('i.fface', g.hero(id, 'flat')), h('span.fname', h('b', id === v.me ? 'You' : p.name), v.monarch === id && icon('crown'), v.initiative === id && icon('flag'), active && h('em', 'Turn')), lf, live ? h('em.fin', { class: hit.out ? 'dire' : '' }, hit.dmg ? `−${brief(hit.dmg)}` : `+${hit.poison} poison`) : '', h('span.fst', h('span.fs', { title: 'Cards in hand' }, backImg(p.sleeve, 'fbk'), String(p.zones.hand.length)), !(m.r.w < (m.hh < 40 ? 330 : 260) && (cd || p.poison)) && some('l', 'stack', p.zones.library, 'Cards in the library'), some('g', 'skull', p.zones.graveyard.length, 'Cards in the graveyard'), some('x', 'moon', p.zones.exile.length, 'Exiled cards'), cd > 0 && h('span.fs', { class: cmdr.hot(v, cd) ? 'hot' : '', title: 'Most damage taken from one commander' }, icon('sword'), `${cd}/${cmdr.lethal(v)}`), some('p', 'mote', p.poison, 'Poison counters', 'hot')));
  }
  tile(m, t, pad, hh) {
    const g = this.g, v = g.view, c = v.cards[t.iid], d = g.def(c), x = pad + t.x, y = hh + t.y; let e = m.tiles.get(t.iid); m.rects.push({ iid: t.iid, x: m.r.x + x, y: m.r.y + y, w: t.w, h: t.h });
    if (!e) { e = h('div.ft', { role: 'button', tabindex: 0, onclick: () => g.tap({ iid: t.iid }), onkeydown: k => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); k.stopPropagation(); g.tap({ iid: t.iid }); } } }); e.style.cssText = ''; m.tiles.set(t.iid, e); m.body.append(e); }
    Object.assign(e.style, { left: x + 'px', top: y + 'px', width: t.w + 'px', height: t.h + 'px' }); e.style.setProperty('--fs', Math.max(10.5, Math.min(17, t.w * .27)) + 'px');
    const f = d?.faces[c.face || 0], down = c.hidden || !d, creature = /Creature/.test(g.type(c)), pt = creature && !down || c.pt ? numericPT(g.rs, c) : null, b = badge(g.rs, c, f), fight = this.fights.find(a => a.iid === t.iid), stop = v.combat.some(a => a.blocks.includes(t.iid)), foe = fight && (v.players[fight.target] || v.players[v.cards[fight.target]?.ctrl]), up = t.land && !c.tapped, name = down ? 'Face-down card' : g.name(c), loy = c.loy ?? c.counters?.loyalty;
    const sig = JSON.stringify([c.def, c.face, down, pt && [pt.p, pt.t], c.dmg, b?.sig, t.n, c.tapped, !!fight, foe?.color, stop, c.note, t.boss, loy, t.w > 63]); if (e.sig === sig) return; const isNew = !e.sig; e.sig = sig; e.className = ['ft', c.tapped && 'tapped', t.land && 'land', c.commander && 'boss', t.boss && 'waits', fight && 'fights', stop && 'blocks', t.n > 1 && 'many', c.sick && creature && 'sick', isNew && this.dealt && !g.stage.calm && 'pop'].filter(Boolean).join(' ');
    e.setAttribute('aria-label', [name, pt && `${pt.p}/${pt.t}`, t.n > 1 && `${t.n} of them`, c.tapped && 'tapped', fight && `attacking ${foe ? (foe === g.my ? 'you' : foe.name) : ''}`, stop && 'blocking', t.boss && 'in the command zone'].filter(Boolean).join(', '));
    const pic = `${c.def}|${c.face || 0}|${down}`; if (e.pic !== pic) { e.pic = pic; e.im = down ? backImg(v.players[c.owner]?.sleeve, 'fbk') : cardImg(d, c.face || 0, { small: true, eager: true, cls: 'fim' }); e.im.alt = ''; }
    const ks = b?.ks.filter(([k]) => k !== 'loyalty') || []; e.replaceChildren(...[h('i.fcrop', e.im), t.w > 63 && h('span.ftn', name), t.n > 1 && h('b.fnum', `×${brief(t.n)}`), ks.length && t.w > 30 && h('span.fk', { class: ks[0][0] === '+1/+1' ? 'pl' : ks[0][0] === '-1/-1' ? 'mi' : '' }, brief(ks[0][1])), pt ? h('b.fpt', { class: c.dmg ? 'dmg' : b?.text ? 'chg' : '' }, stats(pt.p, pt.t)) : loy != null ? h('b.fpt.loy', String(loy)) : null, foe && h('i.fto', { style: { '--pc': foe.color }, title: `Attacking ${foe === g.my ? 'you' : foe.name}` }, portrait(foe)), stop && h('i.fsh', icon('shield')), c.tapped && !fight && t.w > 30 && h('i.ftap', icon('tap')), up && t.w < 0 && ''].filter(Boolean));
  }
  // What the table lights up is lit up here too: what you picked, what you may pick, what's in the fight.
  marks() { const b = this.g.board, has = (s, i) => !!s?.has?.(i); for (const m of this.mats.values()) for (const [i, e] of m.tiles) { e.classList.toggle('sel', has(b.sel, i)); e.classList.toggle('hot', has(b.hot, i)); e.classList.toggle('can', has(b.usable, i)); e.classList.toggle('doom', has(this.g.doom, i)); } this.dealt = true; }
  // ---- what the table underneath asks
  hit(x, y) {
    const o = this.g.root.getBoundingClientRect(); x -= o.left; y -= o.top; const no = { iid: undefined, pile: undefined, dial: false, seat: null, flat: true };
    for (const [pid, m] of this.mats) { if (!inside(m.r, x, y)) continue; const t = m.rects.find(r => inside({ x: r.x - 1, y: r.y - 1, w: r.w + 2, h: r.h + 2 }, x, y)), seat = { pid, x: Math.min(.78, Math.max(.06, (x - m.r.x) / m.r.w * .8)), y: Math.min(.95, Math.max(.05, (y - m.r.y - m.hh) / Math.max(1, m.r.h - m.hh))) }; return { ...no, iid: t?.iid, seat, who: !t && y < m.r.y + m.hh ? pid : undefined }; }
    return no;
  }
  // Where a card or a player is on the screen.
  rect(id) { const o = this.g.root.getBoundingClientRect(), m = this.mats.get(id); let r = m?.r && { ...m.r, h: m.hh }; if (!r) for (const k of this.mats.values()) { r = k.rects.find(q => q.iid === id); if (r) break; } return r ? { x: o.left + r.x + r.w / 2, y: o.top + r.y + r.h / 2, w: r.w, l: o.left + r.x, r: o.left + r.x + r.w } : null; }
  mark(pid) { for (const [id, m] of this.mats) m.el.classList.toggle('aimed', id === pid); }
}
