// The table while the rules engine is in charge. It shows what you may do, asks the questions the cards ask,
// and sends back your choices. Everything else about the table is the same as Game.
import { h, $, btn, ibtn, toast, sheet, ask, cost, icon, rich } from './ui.js';
import { Game, small } from './hud.js';
import { howMany, num, count } from './many.js';
import { cardImg, backImg } from './art.js';
import { gameMenu, tog } from './menu.js';
import * as audio from './audio.js';
import * as cmdr from './cmdr.js';
import { whyNot, has } from '../shared/rules.js';
const coarse = () => matchMedia('(pointer:coarse)').matches, plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// The engine's wording, tidied: "1 card(s)" becomes "1 card", and a phase name on a line of its own goes, since the turn box shows it.
export const tidy = t => String(t || '').replace(/^(?:Cleanup|Upkeep|Draw|Main|Combat|End)[\w ,]* (?:Phase|Step)\s*\n+/i, '').replace(/\b(\d+|an?|one) ((?:more |other |target )?[\w'’-]+)\(s\)/gi, (_, n, w) => `${n} ${w}${/^(1|an?|one)$/i.test(n) ? '' : 's'}`).replace(/\(s\)/g, 's').replace(/ - /g, ': ').replace(/\.\.\./g, '…');
const LABEL = { OK: 'Done', Auto: 'Pay', Yes: 'Yes', No: 'No' }, STEPS = [['UPKEEP', 'Upkeep'], ['DRAW', 'Draw'], ['MAIN1', 'First main'], ['COMBAT_BEGIN', 'Combat begins'], ['COMBAT_DECLARE_ATTACKERS', 'Attackers'], ['COMBAT_DECLARE_BLOCKERS', 'Blockers'], ['COMBAT_END', 'Combat ends'], ['MAIN2', 'Second main'], ['END_OF_TURN', 'End step']];

export class RuledGame extends Game {
  constructor(...a) { super(...a); this.root.classList.add('ruled'); this.net.on('rope', (r, v) => this.rope(r, v)); }
  // In a match, whoever thinks for too long sees a rope burn down. Everyone else sees whose it is.
  rope(r, v) {
    clearInterval(this.burn); this.ropeEl?.remove(); this.ropeEl = null; if (!r || !this.root.isConnected) return; const mine = r.pid === v.me, n = h('b'), end = r.until, all = 30e3, e = this.ropeEl = h('div.rope', { class: mine ? 'mine' : '', role: 'status', style: { '--pc': v.players[r.pid]?.color } }, h('span', mine ? 'Your choice. The rope is burning' : `Waiting for ${v.players[r.pid]?.name}`, n), h('i', h('i', { style: { animationDuration: all + 'ms', animationDelay: `-${Math.max(0, all - (end - performance.now()))}ms` } })));
    let was = 99; const tick = () => { const s = Math.max(0, Math.ceil((end - performance.now()) / 1000)); n.textContent = String(s); if (mine && s < was && s < 11 && s) audio.sfx('tap2', { v: .7 }); was = s; }; tick(); this.burn = setInterval(tick, 250); this.root.append(e); if (mine) { audio.sfx('toll', { v: .5 }); navigator.vibrate?.(80); }
  }
  get ask() { return this.view.ask || {}; }
  get canBack() { return this.ask.kind === 'priority' && /^Undo/.test(this.ask.cancel?.label || ''); }
  act(a) { if (a.a === 'undo') return this.canBack ? this.r({ do: 'undo' }) : this.refused('There’s nothing to take back right now. Once a card is drawn or revealed, or someone else has acted, a move stays as it is.'); super.act(a); }
  drawBack() { this.backBtn.disabled = !this.canBack; this.backBtn.title = this.canBack ? 'Take back your last move. Everyone is told.' : 'Nothing to take back right now'; }
  drawTodo() {}
  steps() { this.stepTap(); }
  // What the table is asking about decides whether your hand is any use right now.
  away() { const a = this.ask, v = this.view; if (super.away()) return true; if (a.busy) return !!this.wasAway; const all = [...(a.cards || []), ...(a.playable || [])]; return this.wasAway = !a.request && !a.opening && !a.first && v.status === 'playing' && (['attack', 'block'].includes(a.kind) || ['pay', 'pick'].includes(a.kind) && !all.some(i => v.cards[i]?.zone === 'hand')); }
  tuckKey() { const a = this.ask; if (!a.busy) this.kindK = a.request ? 'q' : a.kind; return super.tuckKey() + '|' + this.kindK; }
  defend() {}
  mustBlock() { return false; }
  why() { return null; }
  r(o) { this.movedAt = performance.now(); this.net.act({ a: 'r', n: this.ask.n, ...o }); }
  // Buttons go quiet until the table moves on, so a double tap can't pass twice.
  press(o) {
    const now = performance.now(); if (this.ask.busy || now - (this.caught || 0) < 350) return; if (this.stale()) { audio.sfx('click'); this.caught = now; return this.net.skip(); } if (this.sent === this.ask.n && now - this.sentAt < 1500) return;
    this.sent = this.ask.n; this.sentAt = now; audio.sfx('click'); this.select(null); this.turn.classList.add('sent'); clearTimeout(this.unsend); this.unsend = setTimeout(() => this.turn.classList.remove('sent'), 1500); this.r(o);
  }
  // The screen is still showing the last move, and the question on it has already been answered.
  stale() { const l = this.net.behind && this.net.last?.ask; return !!l && l.n !== this.ask.n; }
  // Your commander, or anything else you may cast from outside your hand, can be dragged out to cast it.
  canMove(i) { const v = this.view, c = v.cards[i]; return !!c && !this.net.lesson && !c.hidden && c.owner === v.me && !['battlefield', 'stack', 'library', 'hand'].includes(c.zone) && (c.zone === 'command' && !!c.commander || !!this.ask.playable?.includes(i)); }
  // A pull with an arrow becomes the engine's questions, one at a time: go to combat, choose who, send this one.
  canFling(i) { const a = this.ask, v = this.view, c = v.cards[i]; if (!this.mine(c) || a.request || a.busy || this.net.behind || !/Creature/.test(this.type(c)) || c.tapped) return null; if (a.kind === 'block') return this.incoming().length ? 'block' : null; if (this.net.lesson && a.kind !== 'attack') return null; if (a.kind === 'attack') return this.crew().some(x => x[0] === i) ? 'attack' : null; return a.kind === 'priority' && this.myTurn && v.turn.raw === 'MAIN1' && !v.stack.length && !(c.sick && !has(this.rs, c, 'haste')) ? 'attack' : null; }
  source() { const a = this.ask; return !a.request && !a.busy && a.kind === 'pick' && a.card && this.view.cards[a.card] && (a.players?.length || a.cards?.some(i => this.view.cards[i]?.zone === 'battlefield') || a.stack?.length) ? { iid: a.card, kind: 'aim' } : null; }
  valid(id) { const a = this.ask; return !!(a.players?.includes(id) || a.cards?.includes(id) || a.stack?.includes(id)); }
  fling(kind, iid, at) { this.plan = { kind, iid, at, until: performance.now() + 9000, turn: this.view.turn.n }; this.follow(); }
  follow() {
    const p = this.plan, a = this.ask, v = this.view; if (!p || a.busy || p.n === a.n) return; const stop = () => { this.plan = null; }, go = o => { p.n = a.n; this.r(o); }; if (performance.now() > p.until || v.turn.n !== p.turn || a.request || this.my.out) return stop(); const target = v.players[p.at] ? p.at : v.cards[p.at]?.ctrl;
    if (p.kind === 'attack') {
      if (a.kind === 'priority') return this.myTurn && !v.stack.length && /^(MAIN1|COMBAT_BEGIN)$/.test(v.turn.raw) ? go({ do: 'ok' }) : stop(); if (a.kind === 'wait' || !a.kind) return; if (a.kind !== 'attack') return stop(); if (v.combat.find(x => x.iid === p.iid)?.target === p.at) return stop();
      if (!p.aimed && (v.cards[p.at] || this.against() !== v.players[target]?.name)) { p.aimed = true; return go(v.cards[p.at] ? { do: 'card', iid: p.at } : { do: 'player', pid: p.at }); } if (p.sent) return stop(); if (v.cards[p.iid]?.n > 1) { stop(); return this.choose(p.iid); } p.sent = true; return go({ do: 'card', iid: p.iid });
    }
    if (p.kind === 'unblock') { if (a.kind === 'wait' || !a.kind) return; if (a.kind !== 'block') return stop(); const on = v.combat.find(x => x.blocks.includes(p.iid)); if (!on) { stop(); if (p.then) this.fling('block', p.iid, p.then); return; } if (a.attacker !== on.iid) { if (p.aimed) return stop(); p.aimed = true; return go({ do: 'card', iid: on.iid }); } if (p.sent) return stop(); p.sent = true; if (v.cards[p.iid]?.n > 1) { stop(); return this.choose(p.iid); } return go({ do: 'card', iid: p.iid }); }
    if (p.kind === 'block') { if (a.kind === 'wait' || !a.kind) return; if (a.kind !== 'block' || v.combat.some(x => x.iid === p.at && x.blocks.includes(p.iid))) return stop(); if (!p.aimed && a.attacker !== p.at) { p.aimed = true; return go({ do: 'card', iid: p.at }); } if (p.sent) return stop(); if (v.cards[p.iid]?.n > 1) { stop(); return this.choose(p.iid); } p.sent = true; return go({ do: 'card', iid: p.iid }); }
    // A spell dropped on its target answers its own first question.
    if (a.kind === 'pick') { stop(); if (this.valid(p.at)) this.choose(p.at); } else if (!['wait', 'priority', 'pay', undefined].includes(a.kind)) stop();
  }
  setMode() {}
  aim() {}
  peek() {}
  zoneName(z) { return { library: 'library', hand: 'hand', graveyard: 'graveyard', exile: 'exile', command: 'command zone', battlefield: 'battlefield', stack: 'stack' }[z]; }
  update(v, ev, lines) { const a = v.ask || {}; if (a.n !== this.askN) { this.askN = a.n; this.askAt = performance.now(); } if (a.n !== this.sent && !a.busy) this.turn.classList.remove('sent'); this.mode = !a.request && (a.kind === 'attack' || a.kind === 'pick' && a.players?.length) ? { players: true } : null; super.update(v, ev, lines); if (ev.some(e => e.e === 'draw-game')) this.over(null); this.follow(); this.mean(); if (!this.source() && !this.flying) this.arrow?.hide(); }
  // A creature that didn't step in front says why.
  expect(iid, at, n = 0) { clearTimeout(this.expT); this.expT = setTimeout(() => { const v = this.view, a = this.ask; if (!this.root.isConnected || a.kind !== 'block' && !a.busy || !v.cards[iid] || !v.cards[at] || v.combat.some(x => x.blocks.includes(iid))) return; if ((a.busy || this.plan) && n < 8) return this.expect(iid, at, n + 1); const why = this.clash.bar(iid, at) || `${this.name(v.cards[iid])} can’t block ${this.name(v.cards[at])}.`; this.clash.nope(iid, why) || this.refused(why); }, n ? 250 : 480); }
  drawAll() { super.drawAll(); this.drawAsk(); this.request(); this.settle(); }

  // ---- what can be chosen
  // The engine asks this one in full rulebook language, so it gets a plain version.
  returning() { const v = this.view, m = /^(.+?): If a commander is in a graveyard or in exile/s.exec(this.ask.text || ''); if (!m) return null; const c = Object.values(v.cards).find(c => c.commander && c.owner === v.me && this.name(c) === m[1].trim()) || Object.values(v.cards).find(c => c.commander && c.owner === v.me && ['graveyard', 'exile'].includes(c.zone)); return { name: m[1].trim(), zone: c?.zone === 'exile' ? 'exile' : 'graveyard', more: (v.players[v.me].tax?.[c?.iid] || 0) * 2 }; }
  against() { const m = /attack (.+?) or select/i.exec(this.ask.text || ''); return m?.[1]; }
  mine(c) { return c && c.ctrl === this.view.me && c.zone === 'battlefield'; }
  incoming() { const v = this.view; return v.combat.filter(a => a.target === v.me || v.cards[a.target]?.ctrl === v.me); }
  wants(id) {
    const a = this.ask, v = this.view, c = v.cards[id]; if (a.request || a.busy || !c) return false; const cr = /Creature/.test(this.type(c));
    if (a.kind === 'attack') return this.mine(c) ? cr : c.zone === 'battlefield' && /Planeswalker|Battle/.test(this.type(c)); if (a.kind === 'block') return v.combat.some(x => x.iid === id) || this.mine(c) && cr;
    if (a.kind === 'pay') return this.mine(c) && a.playable.includes(id) || !!a.cards?.includes(id); return a.kind === 'pick' || a.opening === 'bottom' ? a.cards.includes(id) || a.stack.includes(id) : false;
  }
  choose(id) { audio.sfx('click'); if (this.stale()) { this.net.skip(); if (!this.wants(id)) return; } const v = this.view; if (this.ask.kind === 'pay' && !(v.cards[id]?.n > 1)) (this.used ||= new Map()).set(id, performance.now()); if (v.players[id]) return this.r({ do: 'player', pid: id }); if (this.ask.stack?.includes(id)) return this.r({ do: 'stack', iid: id }); if (v.cards[id]?.n > 1 && this.some(id)) return; this.r({ do: 'card', iid: id }); }
  // How many a question still wants, when it says so.
  needs() { const t = this.ask.text || '', m = /\((\d+) (?:left|more|remaining)/i.exec(t) || /\bup to (\w+)/i.exec(t), n = m && (+m[1] || ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'].indexOf(m[1].toLowerCase()) + 1); return n || (this.ask.min > 1 ? this.ask.min : null); }
  // Tapping a pile asks how many of it you mean. Answers false when it can only be one.
  some(id) {
    const a = this.ask, v = this.view, c = v.cards[id], n = c.n, kind = a.kind, name = this.name(c), send = (many, way) => { if (this.ask.kind !== kind || !this.wants(id)) return toast('That moment has passed.'); this.r({ do: 'card', iid: id, many, ...(way === 'each' && { each: true }) }); }, open = o => { howMany({ def: this.def(c), face: c.face, max: n, have: n, go: send, ...o }); return true; };
    if (kind === 'attack') { if (!this.mine(c)) return false; const f = v.combat.find(x => x.iid === id); return open(f ? { title: 'How many come back?', ok: k => `Bring back ${num(k)}` } : { title: this.foes().length > 1 && this.against() ? `How many attack ${this.against()}?` : 'How many attack?', note: n > 300 ? 'With this many, sending all of them is quickest.' : null, ok: k => `Attack with ${num(k)}` }); }
    if (kind === 'block') { if (!this.mine(c)) return false; if (v.combat.some(x => x.blocks.includes(id))) return open({ title: 'How many stop blocking?', ok: k => `Take back ${num(k)}` }); const at = v.cards[a.attacker], k = at?.n || 1; return open({ title: at ? `How many block ${this.name(at)}?` : 'How many block?', value: k > 1 ? undefined : 1, ways: k > 1 ? [['each', 'One on each', Math.min(n, k)], ['one', 'All on one', n]] : null, ok: x => `Block with ${num(x)}` }); }
    if (kind !== 'pick') return false; if (a.chosen?.includes(id)) return open({ title: 'Put how many back?', ok: k => `Put back ${num(k)}` }); const need = this.needs(); if (need === 1 || !need && a.min === 1) return false;
    return open({ title: `Choose how many: ${name}`, note: need ? `You need ${num(need)} in all.` : null, max: need ? Math.min(n, need) : n, value: need ? Math.min(n, need) : 1, ok: k => `Choose ${num(k)}` });
  }
  pick(id) { const v = this.view, a = this.ask; if (v.players[id]) { if (a.kind === 'attack' ? id !== v.me && !v.players[id].out : a.players?.includes(id)) return this.choose(id); return this.playerSheet(id); } if (this.wants(id)) return this.choose(id); if (id) this.select(id); }
  type(c) { return c?.type || super.type(c); }
  tap(x) {
    const id = x.iid; if (this.ask.request) this.request(true); if (x.pile && !id) return x.pile.pid === this.view.me ? this.library() : this.playerSheet(x.pile.pid); if (x.dial) return this.lifeSheet(); if (!id) { const had = this.sel; this.select(null); if (!had) this.lookAt(x.seat?.pid); return; } if (this.ask.kind === 'pay') { if (this.ask.busy) { if ((x.late = (x.late || 0) + 1) < 9) setTimeout(() => this.view && this.ask.kind === 'pay' && this.tap(x), 140); return; } const next = this.payer(id); if (next) return this.choose(next); if (this.just(id)) return; } if (this.wants(id)) return this.choose(id);
    const c = this.view.cards[id]; if (!c) return; if (['graveyard', 'exile'].includes(c.zone)) return this.zone(c.owner, c.zone); if (c.zone === 'command' && this.sel === id && !coarse()) return this.play(id); audio.sfx('click'); this.select(id);
  }
  // Lands lie in piles. Clicking a pile again pays with the next one, even before the first has finished turning.
  payer(id) { const v = this.view, c = v.cards[id]; if (!this.mine(c) || this.wants(id) && !this.just(id) || !this.just(id) && !c.tapped) return null; return this.my.zones.battlefield.find(i => i !== id && v.cards[i].def === c.def && !v.cards[i].tapped && this.wants(i) && !this.just(i)); }
  just(id) { return performance.now() - (this.used?.get(id) || -1e4) < 1200; }
  tapHand(id) { if (this.wants(id)) return this.choose(id); if (this.sel === id && !coarse()) return this.play(id); this.select(this.sel === id ? null : id); }
  play(id) {
    this.select(null); this.unmean(); const l = this.net.last?.ask; if (this.stale() && l.kind === 'priority' && l.playable.includes(id)) this.net.skip(); if (this.wants(id)) return this.choose(id); if (this.canPlay(id)) return this.r({ do: 'card', iid: id });
    const c = this.view.cards[id]; if (this.settling() && c && !this.net.lesson) { this.meant = { iid: id, zone: c.zone, turn: this.view.turn.n, until: performance.now() + 2500 }; this.handEls.get(id)?.classList.add('meant'); return this.mean(); } this.refused(this.reason(id));
  }
  canPlay(id) { const a = this.ask; return a.kind === 'priority' && !a.busy && !a.request && a.playable.includes(id); }
  // Your last move is on its way, the engine is finishing it, or it has only just asked the next thing.
  settling() { const now = performance.now(); return this.ask.busy || !!this.net.last?.ask?.busy || now - (this.askAt || 0) < 450 || now - (this.movedAt || 0) < 600; }
  // A card played a heartbeat too soon isn't lost: it waits, and goes the moment it can.
  mean() {
    const m = this.meant; if (!m) return; clearTimeout(this.meanT); const v = this.view, c = v.cards[m.iid]; if (!c || c.zone !== m.zone || v.turn.n !== m.turn) return this.unmean(); if (this.canPlay(m.iid)) { this.unmean(); return this.r({ do: 'card', iid: m.iid }); }
    if (performance.now() < m.until && this.settling()) { this.meanT = setTimeout(() => this.mean(), 120); return; } this.unmean(); this.refused(this.reason(m.iid));
  }
  unmean() { clearTimeout(this.meanT); if (this.meant) this.handEls.get(this.meant.iid)?.classList.remove('meant'); this.meant = null; }
  // Why a card can't be played right now, in the order a judge would check. Lands have their own rules, so they get their own words.
  reason(id) {
    if (this.net.lesson) return 'Not yet. We’ll come to this card.'; const v = this.view, c = v.cards[id], a = this.ask, land = /Land/.test(this.type(c)), n = this.name(c), whose = `It’s ${v.players[v.turn.active]?.name}’s turn.`;
    if (!this.myTurn && land) return `${whose} You can play a land on your own turn.`; if (land && this.my.lands) return 'You’ve already played a land this turn.'; if (land && !/^MAIN/.test(v.turn.raw)) return 'Lands are played in your main phase, before or after combat.'; if (a.kind !== 'priority') return a.kind === 'wait' ? this.myTurn ? 'One moment. Someone else is choosing.' : `${whose} You can’t play cards right now.` : 'Finish what you’re doing first.';
    if (!this.myTurn && !/Instant/.test(this.type(c)) && !this.board?.kw(c, 'Flash')) return `${whose} You can play ${n} on your own turn.`; if (land) return v.stack.length ? 'Wait until the stack is empty, then play your land.' : `${n} can’t be played right now.`;
    return v.stack.length ? 'You can’t play that in response.' : this.cant(c);
  }
  // The engine only says no. These are the usual reasons, checked in order.
  cant(c) { const f = this.def(c)?.faces[c.face || 0], n = this.name(c), w = whyNot({ ...this.view, defs: this.net.defs }, this.view.me, { a: 'cast', iid: c.iid }); return w || (/target/i.test(f?.text || '') && /Instant|Sorcery|Aura/.test(f?.type || '') ? `${n} needs a target, and there isn’t one it can choose.` : `${n} can’t be played right now. Check its cost, and what it needs.`); }
  dropCard(id, z, at, hit) { const v = this.view; if (z === 'command' && v.cards[id]?.zone === z) return false; const t = this.aimed(hit, i => i !== v.me && (v.players[i] ? !v.players[i].out : v.cards[i]?.zone === 'battlefield')), can = this.ask.kind === 'priority' && this.ask.playable?.includes(id) && !this.net.lesson, n = this.ask.n; this.play(id); if (t && can) this.plan = { kind: 'aim', iid: id, at: t, until: performance.now() + 5000, turn: v.turn.n, n }; return false; }
  library() { toast(`${plural(this.my.zones.library, 'card')} left in your library.`); }
  targets() {
    if (!this.board) return; const a = this.ask, v = this.view, hot = new Set(), can = new Set(a.request ? [] : a.playable || []); if (!a.request && (a.kind === 'pick' || a.kind === 'pay' || a.opening)) [...(a.cards || []), ...(a.stack || [])].forEach(i => hot.add(i)); if (a.kind === 'block') this.incoming().forEach(x => hot.add(x.iid)); if (a.kind === 'attack') v.combat.forEach(x => hot.add(x.iid));
    this.board.hot = hot; this.board.usable = can; if (!this.sel) this.board.sel = new Set(a.kind === 'block' && a.attacker ? [a.attacker, ...(a.chosen || [])] : a.chosen || []);
  }
  drawHand() { super.drawHand(); const a = this.ask, on = !a.request; for (const [i, e] of this.handEls) { e.classList.toggle('can', on && a.kind === 'priority' && a.playable.includes(i)); e.classList.toggle('want', on && this.wants(i)); e.classList.toggle('chosen', !!a.chosen?.includes(i)); } }

  // ---- the player's own corner
  drawMe() {
    const p = this.my, m = Object.entries(p.mana || {}), pay = this.ask.kind === 'pay', bits = [['skull', p.poison, 'poison'], ['bolt', p.energy, 'energy'], ['star', p.experience, 'experience'], ['wave', p.rad, 'rad']].filter(x => x[1]);
    this.me.replaceChildren(h('div.lifebox.plain', { style: { '--pc': p.color } }, this.hero(p.id, 'me'), h('button.life', { type: 'button', 'aria-label': `Your life: ${p.life}. Open your details`, onclick: () => this.playerSheet(p.id) }, h('b', String(p.life))), h('div.mybits', ...bits.map(([i, n, l]) => h('span', { title: l }, icon(i), n)), ...m.map(([c, n]) => h('button.mana', { type: 'button', disabled: !pay, 'aria-label': `${n} ${c} mana ready to spend`, onclick: () => this.r({ do: 'mana', c }) }, cost(`{${c}}`), n)), !bits.length && !m.length && !small() && h('span.nh', { title: `${plural(p.zones.hand.length, 'card')} in your hand` }, icon('cards'), p.zones.hand.length)), this.handTab(), this.gems(), cmdr.tag(this)));
  }
  drawChips() { super.drawChips(); const v = this.view, i0 = v.order.indexOf(v.me), order = [...v.order.slice(i0), ...v.order.slice(0, i0)]; [...this.chips.children].forEach((e, i) => { const p = v.players[order[i]]; e.classList.toggle('prio', p.priority && !p.out); e.classList.toggle('target', !!this.ask.chosen?.includes(p.id) || (this.ask.kind === 'attack' && p.name === this.against())); }); }
  playerSheet(id) {
    const v = this.view, p = v.players[id], mine = id === v.me, line = (l, n) => h('div.ctr', h('span', l), h('b', String(n))), names = { graveyard: 'Graveyard', exile: 'Exile', command: 'Command zone' };
    const s = sheet(p.name + (mine ? ' (you)' : ''), h('div.psheet', h('div.bigl', { style: { '--pc': p.color } }, h('b', String(p.life))), h('div.ctrs', line('Cards in hand', p.zones.hand.length), line('Cards in library', p.zones.library), ...[['Poison', p.poison], ['Energy', p.energy], ['Experience', p.experience], ['Rad', p.rad]].filter(x => x[1]).map(x => line(...x))), cmdr.block(this, id), ...(p.zones.command.length ? [h('div.ctrs', h('h3', 'Commander tax'), ...p.zones.command.map(i => line(this.name(v.cards[i]), (p.tax[i] || 0) * 2)))] : []), ...(p.effects || []).map(e => h('div.eff', h('b', e.name), h('p', rich(e.text)))), h('div.row.wrap', !mine && btn('Look at their side', 'eye', () => { s.close(); this.board.focusSeat(id); }), this.hideBtn(id, s), ...['graveyard', 'exile', 'command'].map(z => btn(`${names[z]} (${p.zones[z].length})`, null, () => { s.close(); this.zone(id, z); }, 'quiet')), mine && !p.out && !this.net.lesson ? btn('Concede', 'flag', async () => { s.close(); if (await ask('Concede this game?', { text: 'You can keep watching and chatting.', ok: 'Concede', bad: true })) this.net.act({ a: 'concede' }); }, 'quiet') : null, !mine && !p.connected && !p.bot && !p.out && v.host === v.me ? btn('Take them out of the game', 'skull', async () => { s.close(); if (await ask(`Take ${p.name} out of the game?`, { text: 'They’ve lost their connection. They can still come back and carry on if you wait.', ok: 'Take them out', bad: true })) this.net.act({ a: 'eliminate', pid: id }); }, 'quiet') : null)));
  }

  // ---- buttons: what happens next
  // Moments the table is about to skip for you don't flash their buttons. If one lingers, the buttons come after all.
  passing() { const a = this.ask, v = this.view; if (a.kind !== 'priority' || a.request || a.auto === false || a.playable?.length || this.my.out || this.myTurn && !v.stack.length && /^MAIN/.test(v.turn.raw)) return false; const now = performance.now(); if (this.passN !== a.n) { this.passN = a.n; this.passAt = now; clearTimeout(this.passT); this.passT = setTimeout(() => { if (this.view && this.ask.n === this.passN) { this.turn.dataset.sig = ''; this.drawTurn(); } }, 1300); } return now - this.passAt < 1250; }
  // In the lesson, only the button the guide is asking for is there to press.
  buttons() { const l = this.choices(); return this.net.lesson ? l.filter(b => b && b.o && this.net.allows(b.o)).map((b, i) => (i ? b : { ...b, cls: b.cls || 'go' })) : l; }
  choices() {
    if (this.net.behind || this.passing()) return []; const a = this.ask, v = this.view, my = this.myTurn, raw = v.turn.raw, B = (l, o, cls, i) => ({ l, o, cls, i }), ok = { do: 'ok' }, no = { do: 'cancel' }, end = { do: 'endTurn' };
    const heap = v.cards[v.stack.at(-1)]?.n;
    if (a.kind === 'priority') { if (heap > 1) return [B(small() ? 'Resolve all' : `Let all ${num(heap)} resolve`, { do: 'ok', all: true }, 'go', 'check'), B('Just one', ok)]; if (v.stack.length) return [B('Let it resolve', ok, 'go', 'check'), !my && B('Skip this turn', end)]; if (!my) return [B('Pass', ok, 'go', 'check'), B('Skip this turn', end)]; if (raw === 'MAIN2') return [B('End turn', ok, 'go', 'check')]; if (raw === 'MAIN1' && this.spent()) return [B('End turn', end, 'go', 'check'), B('Next step', ok)]; const cr = this.my.zones.battlefield.some(i => /Creature/.test(this.type(v.cards[i])) && !v.cards[i].tapped); return [B(raw === 'MAIN1' ? (cr ? 'Go to combat' : 'Next step') : 'Continue', ok, 'go', raw === 'MAIN1' && cr ? 'sword' : 'check'), B('End turn', end)]; }
    if (a.kind === 'attack') { const n = count(v.combat.filter(x => v.cards[x.iid]?.ctrl === v.me)); return [B(n > 6 ? `Attack with ${num(n)}` : n ? 'Attack!' : 'No attack', ok, n ? 'go fight' : 'go', n ? 'sword' : 'check'), a.cancel?.enabled && B(a.cancel.kind === 'callBack' ? 'Clear' : small() ? 'All in' : 'Attack all', no)]; }
    if (a.kind === 'block') { const n = count([...new Set(this.incoming().flatMap(x => x.blocks))].map(i => v.cards[i])), hurt = this.fc?.players[v.me]?.dmg || 0; return [B(n ? `Block with ${num(n)}` : hurt && !this.net.lesson ? `Take ${num(hurt)}` : 'Don’t block', ok, n || !hurt ? 'go' : 'go fight', n || !hurt ? 'shield' : 'heart')]; }
    if (a.kind === 'pay') return [B('Pay', a.ok?.enabled && ok, 'go', 'check'), a.cancel?.enabled && B('Cancel', no)]; if (a.kind === 'wait' || a.opening || !a.kind || a.kind === 'starter' || a.first) return []; const name = x => LABEL[x.label] || x.label;
    if (this.returning()) return [B('Command zone', ok, 'go', 'crown'), B('Leave it', no)];
    return [a.ok?.enabled && B(name(a.ok), ok, 'go', 'check'), a.cancel?.enabled && B(name(a.cancel), no)];
  }
  // The strip shows every step. Tapping one chooses where the game stops to ask you.
  combat() { const r = this.view.turn.raw, i = ['COMBAT_BEGIN', 'COMBAT_DECLARE_ATTACKERS', 'COMBAT_DECLARE_BLOCKERS', 'COMBAT_FIRST_STRIKE_DAMAGE', 'COMBAT_DAMAGE', 'COMBAT_END'].indexOf(r); return i < 0 ? null : [['Begin', 'Attackers', 'Blockers', 'Damage', 'End'], [0, 1, 2, 3, 3, 4][i]]; }
  stopAt(i) { const l = this.ask.stops?.[this.myTurn ? 'mine' : 'other'] || [], k = [null, 'UPKEEP', 'DRAW', 'MAIN1', 'COMBAT', 'MAIN2', 'END_OF_TURN'][i]; return !!k && l.some(x => (k === 'COMBAT' ? x.startsWith(k) : x === k)); }
  stopSig() { return this.ask.stops; }
  stepTap() { if (!this.my.out) this.stops(); }
  drawTurn() {
    this.drawPhases(); const run = this.ask.run; if (run?.all > 6 && !this.net.behind) { this.turn.dataset.sig = ''; this.turn.classList.remove('sent'); return this.turn.replaceChildren(h('div.wait', { style: { '--pc': this.my.color } }, h('span', `Choosing ${num(run.all - run.left)} of ${num(run.all)}`))); }
    // A pile of triggers going by. It can be stopped to respond.
    const v0 = this.view, left = this.ask.letting && !this.net.behind && v0.cards[v0.stack.at(-1)]?.n; if (left > 1) { const sig = 'let' + left; if (this.turn.dataset.sig === sig) return; this.turn.dataset.sig = sig; this.turn.classList.remove('sent'); return this.turn.replaceChildren(h('div.row', btn('Stop', null, () => { audio.sfx('click'); this.r({ do: 'hold' }); }), h('div.wait', { style: { '--pc': this.my.color } }, h('span', `${num(left)} left to resolve`)))); }
    if (this.ask.busy && this.turn.firstChild && !this.net.behind) { clearTimeout(this.dim); this.dim = setTimeout(() => this.ask.busy && this.turn.classList.add('sent'), 250); return; } this.turn.classList.toggle('sent', !!this.ask.busy && !this.net.behind);
    const v = this.view, t = v.turn, p = v.players[t.active], a = this.ask, bs = a.request ? [] : this.buttons().filter(Boolean), late = this.net.behind, sig = JSON.stringify([t, this.net.held, late > 3, bs.map(b => [b.l, !!b.o]), a.request?.id, this.rq?.shut, a.kind, a.letting, v.order.map(i => v.players[i].priority), a.text]); if (this.turn.dataset.sig === sig || !p) return; this.turn.dataset.sig = sig;
    const who = v.order.map(i => v.players[i]).find(q => q.priority && q.id !== v.me), m = /^Waiting for (.+?)\.\.\./.exec(a.text || ''), wait = m ? m[1] : who?.name;
    if (this.net.held) return this.turn.replaceChildren(h('div.row', ...this.onward()));
    this.turn.replaceChildren(
      a.request && !late ? btn('Make your choice', 'star', () => this.request(true), 'go') : bs.length ? h('div.row', ...bs.slice(0, 2).reverse().map(b => btn(b.l, b.cls ? b.i : null, () => this.press(b.o), b.cls || '', { disabled: !b.o }))) : v.status === 'playing' ? h('div.wait', { style: { '--pc': p.color } }, h('span', this.my.out ? 'You’re out. Watching the game' : ['pick', 'pay', 'attack', 'block'].includes(a.kind) ? 'Your choice' : wait ? `Waiting for ${wait}` : t.active === v.me ? 'Your turn' : `${p.name}’s turn`), late > 3 ? ibtn('Skip ahead to now', 'skip', () => this.net.skip(), 'jump') : null, this.watcher.eye()) : h('span'));
  }

  // ---- the question bar above your hand
  thumb(id, on) {
    const v = this.view, p = v.players[id]; if (p) return h('button.pth', { type: 'button', class: on ? 'on' : '', style: { '--pc': p.color }, 'aria-pressed': String(!!on), onclick: () => this.choose(id) }, h('b', String(p.life)), h('span', id === v.me ? 'You' : p.name)); const c = v.cards[id], d = this.def(c); if (!c) return null; const owner = v.players[c.ctrl];
    const e = h('button.cth', { type: 'button', dataset: { iid: id }, class: on ? 'on' : '', style: { '--pc': owner?.color }, 'aria-pressed': String(!!on), 'aria-label': `${c.n > 1 ? `${num(c.n)} × ` : ''}${this.name(c)}, ${owner?.name || ''}`, onclick: () => { if (this.zoomEl.hidden) this.choose(id); } }, d ? cardImg(d, c.face || 0, { eager: true }) : backImg(v.players[c.owner].sleeve, 'cimg', 'Face-down card'), c.n > 1 && h('b.qn', `×${num(c.n)}`), c.pt && h('i', c.pt.join('/'))); return e;
  }
  // Your creatures that can join in, with the ones already fighting marked in the color of whoever they're facing.
  crew() {
    const v = this.view, a = this.ask, mine = this.my.zones.battlefield.map(i => v.cards[i]).filter(c => c && !c.hidden && /Creature/.test(this.type(c))), ok = new Set([...(a.cards || []), ...(a.playable || [])]);
    if (a.kind === 'attack') return mine.filter(c => v.combat.some(x => x.iid === c.iid) || (ok.size ? ok.has(c.iid) : !c.tapped && !c.sick)).map(c => { const f = v.combat.find(x => x.iid === c.iid), t = f && (v.players[f.target] || v.players[v.cards[f.target]?.ctrl]); return [c.iid, !!f, t?.color]; });
    return mine.filter(c => !c.tapped).map(c => { const f = v.combat.find(x => x.blocks.includes(c.iid)); return [c.iid, !!f, f && v.players[v.cards[f.iid]?.ctrl]?.color]; });
  }
  // The attack or the block being decided, for the fight panel.
  aimedAt() { const a = this.ask, v = this.view, to = this.against(), foe = i => v.players[i] && i !== v.me || this.walkers().includes(i); return (a.chosen || []).find(foe) || this.foes().find(i => v.players[i].name === to) || this.walkers().find(i => this.name(v.cards[i]) === to) || this.foes()[0]; }
  fight() {
    const v = this.view, a = this.ask; if (a.kind === 'attack') return { side: 'out', combat: v.combat.filter(x => v.cards[x.iid]?.ctrl === v.me), aim: this.aimedAt(), crew: this.crew().map(([i]) => [i, v.combat.find(x => x.iid === i)?.target || null]), walkers: this.walkers() };
    return { side: 'in', combat: this.incoming(), at: a.attacker || null, crew: this.crew().map(([i]) => [i, v.combat.find(x => x.blocks.includes(i))?.iid || null]) };
  }
  clashTap(id) { const a = this.ask, v = this.view; if (a.kind === 'block' && !v.combat.some(x => x.iid === id)) { const on = v.combat.find(x => x.blocks.includes(id)); if (on && on.iid !== a.attacker) return this.clashDrop(id, a.attacker); if (!on) this.expect(id, a.attacker); } if (!v.players[id] && !this.wants(id)) return; this.choose(id); }
  clashBack(id) { const v = this.view, on = v.combat.find(x => x.blocks.includes(id)); if (on) { audio.sfx('click'); this.fling('unblock', id, on.iid); } }
  clashDrop(id, to) { const v = this.view, on = v.combat.find(x => x.blocks.includes(id)); if (this.net.lesson) return this.choose(id); if (this.ask.kind === 'attack') return this.fling('attack', id, to); if (on?.iid === to) return; this.expect(id, to); if (on) { this.fling('unblock', id, on.iid); this.plan && (this.plan.then = to); } else this.fling('block', id, to); }
  drawAsk() {
    if (this.ask.busy && this.askBox) return;
    if (!this.askBox) { this.askBox = h('div.askbox', { role: 'status', 'aria-live': 'polite' }); this.mid.append(this.askBox); } const a = this.ask, v = this.view, box = this.askBox, off = () => { box.className = 'askbox'; box.dataset.sig = ''; this.root.classList.remove('asking'); };
    if (!a.request && !a.opening && !a.first && v.status === 'playing' && ['attack', 'block'].includes(a.kind)) { off(); return this.clash.draw(this.fight()); } this.clash.hide();
    if (a.request || a.opening || a.first || !['pick', 'pay'].includes(a.kind) || v.status !== 'playing') return off(); let lead = '', main = [], strip = [], src = a.card; const parts = tidy(a.text).split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
    if (a.kind === 'pay') { const m = /Pay Mana Cost:\s*(\S.*)$/s.exec(a.text); main = ['Pay ', m ? cost(m[1].replace(/\s+/g, '')) : '', (n => n ? ` for ${n}` : '')(src && v.cards[src] ? this.name(v.cards[src]) : /^([^\n]+?) - /.exec(a.text)?.[1])]; lead = 'Tap lands yourself, or let “Pay” choose them'; }
    else if (this.returning()) { const q = this.returning(); main = [`Return ${q.name} to the command zone?`]; lead = `${q.zone === 'exile' ? 'It was exiled.' : 'It went to your graveyard.'} From the command zone you can cast it again${q.more ? `, for ${q.more} more mana than its normal cost` : ''}.`; }
    else { main = rich((parts.at(-1) || 'Choose').replace(/\n/g, ' ').slice(0, 600)); lead = parts.length > 1 ? parts.slice(0, -1).join(' ').slice(0, 260) : ''; const all = [...new Set([...a.players, ...a.cards, ...a.stack])]; if (!all.every(i => v.cards[i]?.zone === 'hand')) strip = all.slice(0, 80).map(i => [i, a.chosen.includes(i)]); }
    const sig = JSON.stringify([a.kind, a.text, strip, a.chosen, v.combat, strip.map(([i]) => [v.cards[i]?.pt, v.cards[i]?.n, v.cards[i]?.def, v.players[i]?.life])]); box.className = 'askbox on'; this.root.classList.add('asking'); if (box.dataset.sig === sig) return; const at = box.querySelector('.strip:last-child')?.scrollLeft || 0; box.dataset.sig = sig; box.replaceChildren(h('div.aq', h('b', main), lead && h('span', rich(lead))), strip.length ? h('div.strip', strip.map(([i, on]) => this.thumb(i, on))) : ''); const st = box.querySelector('.strip:last-child'); if (st) st.scrollLeft = at;
  }

  // ---- questions that need a closer look
  request(open) {
    const q = this.ask.request; if (!q) { if (this.rq) { this.rq.done = true; this.rq.s?.close(); this.rq = null; } return; } if (this.rq?.id === q.id) { if (open && this.rq.shut) this.show(q); return; } if (this.rq) { this.rq.done = true; this.rq.s?.close(); } this.rq = { id: q.id }; this.show(q);
  }
  show(q) {
    const rq = this.rq, V = this.view, say = v => { if (rq.done) return; rq.done = true; audio.sfx('click'); this.r({ do: 'reply', id: q.id, value: v }); rq.s.close(); }, msg = tidy(q.message).trim(), short = msg.length && msg.length < 58 && !/\n/.test(msg), T = d => (short ? msg : d), P = () => (msg && !short ? h('p.qm', rich(msg)) : null), foot = (...k) => { rq.foot?.remove(); rq.foot = h('footer', ...k); rq.s.el.append(rq.foot); }; rq.shut = false;
    const make = (title, body, o) => { rq.s = sheet(title, body, { wide: true, ...o, onclose: () => { if (rq.done) return; if (q.kind === 'reveal') return say(true); rq.shut = true; this.turn.dataset.sig = ''; this.drawTurn(); } }); };
    const defOf = o => { const c = V.cards[o.iid]; return c && !c.hidden ? [this.net.defs[c.def], c.face || 0, c] : o.def ? [this.net.defs[o.def], 0] : []; }, pic = (o, extra = []) => { const [d, f, c] = defOf(o); return [d ? cardImg(d, f, { eager: true }) : h('div.nopic', rich(o.label)), c && ['battlefield', 'graveyard', 'exile'].includes(c.zone) && c.owner !== V.me ? h('span', V.players[c.ctrl]?.name) : null, d && o.label && !o.label.startsWith(d.faces[f]?.name || '~') && !d.name.startsWith(o.label) ? h('span', o.label) : null, ...extra]; };
    if (q.kind === 'option') { const [d, f] = defOf({ iid: q.card }); const ls = q.labels.map((l, i) => btn(l, null, () => say(i), (i === q.default ? 'go ' : '') + (q.labels.length > 2 ? 'wide' : 'big'))); return make(T('Your choice'), h('div.qopt', d && h('div.qpic', cardImg(d, f, { eager: true })), h('div', P(), h(q.labels.length > 2 ? 'div.list' : 'div.row.wrap', ls))), { wide: false }); }
    if (q.kind === 'text') { const i = h('input', { id: 'q-text', value: q.initial || '', 'aria-label': msg || 'Answer', inputMode: q.numeric ? 'numeric' : 'text' }); make(T('Type your answer'), h('form.qf', { onsubmit: e => { e.preventDefault(); say(i.value); } }, P(), i, h('button.btn.go', { type: 'submit' }, 'Done')), { wide: false }); return void setTimeout(() => i.focus(), 80); }
    if (q.kind === 'number') { const hi = q.max ?? 999999; let n = Math.min(hi, Math.max(q.min, q.default ?? q.min)); const i = h('input', { id: 'q-num', type: 'number', inputMode: 'numeric', value: n, min: q.min, max: hi, 'aria-label': msg || 'Number', oninput: () => { n = Math.min(hi, Math.max(q.min, parseInt(i.value, 10) || 0)); } }), set = x => { n = Math.min(hi, Math.max(q.min, x)); i.value = n; }; make(T('Choose a number'), h('form.qf', { onsubmit: e => { e.preventDefault(); say(n); } }, P(), h('div.step', ibtn('Less', 'minus', () => set(n - 1)), i, ibtn('More', 'plus', () => set(n + 1))), q.max != null && q.max > q.min ? h('p.dim', `From ${q.min} to ${q.max}`) : null, h('div.row', q.maySkip && btn('Skip', null, () => say(null), 'quiet'), q.max != null && btn('Most', null, () => set(hi)), h('button.btn.go', { type: 'submit' }, 'Done'))), { wide: false }); return; }
    if (q.kind === 'distribute') {
      const A = q.options.map((o, i) => o.at || [i]), low = i => (q.perMin || 0) * A[i].length, n = A.map(l => l.reduce((s, j) => s + (q.default?.[j] || 0), 0)), body = h('div.dist'), left = () => q.amount - n.reduce((a, b) => a + b, 0), spread = () => { const out = []; A.forEach((l, i) => { const L = q.lethal?.[l[0]], base = q.perMin || 0; let r = n[i] - base * l.length; l.forEach(j => { out[j] = base; }); if (L > base) for (const j of l) { const k = Math.min(r, L - base); out[j] += k; r -= k; } if (L != null) out[l.at(-1)] += r; else l.forEach((j, x) => { out[j] += Math.floor(r / l.length) + (x < r % l.length ? 1 : 0); }); }); return out; }, draw = () => { body.replaceChildren(...q.options.map((o, i) => { const L = q.lethal?.[A[i][0]], k = A[i].length, put = x => { n[i] = Math.max(low(i), Math.min(n[i] + left(), x || 0)); draw(); }; return h('div.dr', h('div.dp', o.pid ? h('div.pth', { style: { '--pc': V.players[o.pid]?.color } }, h('b', String(V.players[o.pid]?.life)), h('span', o.pid === V.me ? 'You' : V.players[o.pid]?.name)) : pic(o), k > 1 && h('b.qn', `×${num(k)}`)), h('div.step', ibtn('Less', 'minus', () => put(n[i] - 1)), q.amount > 12 ? h('input', { type: 'number', inputMode: 'numeric', value: n[i], min: low(i), 'aria-label': `How much to ${o.label || 'this'}`, onchange: e => put(parseInt(e.target.value, 10)) }) : h('b', String(n[i])), ibtn('More', 'plus', () => put(n[i] + 1))), L != null && !o.pid ? h('span', { class: n[i] >= L * k ? 'ok' : 'dim' }, k > 1 ? `Destroys ${num(Math.min(k, Math.floor(n[i] / Math.max(1, L))))} of ${num(k)}` : n[i] >= L ? 'Destroyed' : `${L} destroys it`) : null); })); foot(h('span', left() ? `${left()} left to assign` : 'All assigned'), q.maySkip && btn('Skip', null, () => say(null), 'quiet'), btn('Done', 'check', () => say(spread()), 'go', { disabled: left() !== 0 })); };
      make(T(q.lethal ? 'Assign combat damage' : 'Divide it up'), [P(), body]); return draw();
    }
    if (q.kind === 'manipulate') {
      const to = q.secondPile === 'Graveyard' ? 'grave' : 'bottom', where = {}, opts = [['top', 'Top'], [to, to === 'grave' ? 'Graveyard' : 'Bottom']], rest = q.options.map((_, i) => i).filter(i => !q.movable.includes(i)), box = h('div.scry'); let order = [...q.movable]; q.movable.forEach(i => { where[i] = 'top'; });
      const swap = (a, b) => { [order[a], order[b]] = [order[b], order[a]]; draw(); }, draw = () => box.replaceChildren(...order.map((i, n) => h('div.sc', { class: where[i] }, pic(q.options[i])[0], h('div.seg', opts.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(where[i] === v), onclick: () => { where[i] = v; draw(); } }, l))), order.length > 1 && h('div.row', ibtn('Move earlier', 'back', () => n && swap(n, n - 1)), h('span', n + 1), ibtn('Move later', 'back', () => n < order.length - 1 && swap(n, n + 1), 'rev')))));
      make(to === 'grave' ? 'Surveil' : 'Look at the top of your library', [P(), box]); draw(); return foot(h('span', 'Leftmost is on top.'), btn('Done', 'check', () => say([...order.filter(i => where[i] === 'top'), ...rest, ...order.filter(i => where[i] === to)]), 'go'));
    }
    if (q.kind === 'order') {
      const A = q.options.map((o, i) => o.at || [i]), N = q.all || q.options.length, all = q.min === N, start = q.default?.indices?.length ? q.default.indices : A.flat(); let got = all ? [] : [...(q.selected || [])]; const box = h('div.cgrid'), draw = () => { box.replaceChildren(...q.options.map((o, i) => { const k = got.findIndex(j => A[i].includes(j)), free = A[i].filter(j => !got.includes(j)); return h('button.gc.pk', { type: 'button', class: k >= 0 ? 'on' : '', onclick: () => { if (k >= 0 && (all || !free.length || got.length >= q.max)) got = got.filter(j => !A[i].includes(j)); else got.push(...free.slice(0, all ? Infinity : Math.min(1, q.max - got.length))); draw(); } }, pic(o), A[i].length > 1 && h('b.qn', `×${num(A[i].length)}`), k >= 0 && h('em', k + 1)); })); const enough = all ? !got.length || got.length === N : got.length >= q.min; foot(h('span', got.length ? `${got.length} of ${all ? N : q.max} placed` : all ? 'Tap them in order, or keep this order' : 'Tap them in order'), got.length ? btn('Start over', null, () => { got = []; draw(); }, 'quiet') : null, btn(all && !got.length ? 'Keep this order' : 'Done', 'check', () => say({ indices: got.length || !all ? got : start, remember: false }), 'go', { disabled: !enough })); };
      make(T('Put these in order'), [P(), q.top && h('p.dim', `First: ${q.top}${q.bottom ? `. Last: ${q.bottom}` : ''}`), box]); return draw();
    }
    // choices, costs and reveals
    const show = q.kind === 'reveal', O = q.options || [], A = O.map((o, i) => o.at || [i]), N = q.all || O.length, cards = O.some(o => defOf(o)[0]), one = q.max === 1 && !show, sel = new Set(q.selected || []), enough = () => sel.size >= q.min && sel.size <= q.max; let find = ''; const box = h(cards ? 'div.cgrid' : 'div.list');
    // Each tile is one answer, or a pile of the same answer to take as many of as you like.
    const has = g => A[g].filter(j => sel.has(j)).length, take = (g, k) => { A[g].forEach(j => sel.delete(j)); A[g].slice(0, Math.max(0, Math.min(k || 0, q.max - sel.size))).forEach(j => sel.add(j)); draw(); };
    const tog = g => { if (show) return; if (one) { if (!cards && (q.min === 1 || !has(g))) return say([A[g][0]]); const had = has(g); sel.clear(); if (!had) sel.add(A[g][0]); draw(); } else take(g, has(g) ? 0 : Infinity); }, qty = g => (A[g].length > 1 ? h('b.qn', !one && has(g) ? `${num(has(g))} of ${num(A[g].length)}` : `×${num(A[g].length)}`) : null);
    const some = (g, el) => (one || show || A[g].length < 2 ? el : h('div.pkn', el, h('div.step', ibtn('Fewer', 'minus', () => take(g, has(g) - 1)), h('input', { type: 'number', inputMode: 'numeric', min: 0, max: A[g].length, value: has(g), 'aria-label': `How many: ${O[g].label}`, onchange: e => take(g, parseInt(e.target.value, 10)) }), ibtn('More', 'plus', () => take(g, has(g) + 1)))));
    const draw = () => { box.replaceChildren(...O.map((o, i) => { if (find && !(o.label + (defOf(o)[0]?.faces.map(f => f.name + f.type).join() || '')).toLowerCase().includes(find)) return null; const on = has(i) > 0; if (cards) return some(i, h('button.gc.pk', { type: 'button', class: on ? 'on' : '', 'aria-pressed': String(on), 'aria-label': o.label, onclick: () => tog(i) }, pic(o), qty(i))); return some(i, h('button.btn.wide.opt', { type: 'button', class: on ? 'on' : '', style: o.pid ? { '--pc': V.players[o.pid]?.color } : {}, 'aria-pressed': String(on), onclick: () => tog(i) }, h('span', o.symbol ? cost(`{${o.symbol}}`) : null, o.symbol ? ' ' : null, rich(o.label)), qty(i))); }).filter(Boolean)); if (show) return foot(btn('Done', 'check', () => say(true), 'go')); if (one && !cards && q.min === 1) return; foot(q.min !== q.max || q.max > 1 ? h('span', q.max > 90 ? `${sel.size} chosen` : q.min === q.max ? `Choose ${q.max}` : q.min ? `Choose ${q.min} to ${q.max}` : one ? 'Choose one, or none' : `Choose up to ${q.max}`) : h('span'), btn(sel.size ? (one ? 'Choose' : `Choose ${sel.size}`) : q.min ? 'Choose' : 'None', 'check', () => say([...sel].sort((a, b) => a - b)), sel.size || q.min ? 'go' : '', { disabled: !enough() })); };
    const from = O.length && O.every(o => o.src === O[0].src) && O[0].src || this.ask.card, src = from && !cards ? defOf({ iid: from }) : []; make(T(show ? 'Revealed' : 'Make your choice'), [P(), O.length > 20 && h('input', { id: 'q-find', type: 'search', placeholder: 'Filter by name or type', 'aria-label': 'Filter', oninput: e => { find = e.target.value.toLowerCase(); draw(); } }), src[0] ? h('div.qopt', h('div.qpic', cardImg(src[0], src[1], { eager: true })), box) : box], { wide: cards || !!src[0] }); draw();
  }

  // ---- opening hands
  mulligan() {
    const v = this.view, a = this.ask, p = this.my, on = v.status === 'playing' && v.turn.n === 0 && !p.out && !this.net.lesson && !v.first && !this.roller.busy && !this.prep && !this.board?.mixing(v.me); this.root.classList.toggle('mixing', v.turn.n === 0 && !!this.board?.mixing(v.me)); if (!on) { this.mull?.remove(); this.mull = null; return; } const sig = JSON.stringify([p.zones.hand, a.kind, a.opening, a.first, a.chosen, a.ok?.enabled, a.text]); if (this.mull?.dataset.sig === sig) return; const old = this.mull, el = this.mull = h('div.mull', { dataset: { sig } }), hand = tap => (p.zones.hand.length ? h('div.mh', p.zones.hand.map((i, n) => h('button.gc', { type: 'button', style: { '--i': n }, class: a.chosen?.includes(i) ? 'on' : '', 'aria-label': this.name(v.cards[i]), onclick: () => (tap ? this.choose(i) : (this.zoom(i), this.zoomEl.onclick = () => this.zoom(null))) }, cardImg(this.def(v.cards[i]), 0, { eager: true })))) : null), go = (l, i, o, c = 'go big', d) => btn(l, i, () => this.press(o), c, { disabled: d });
    if (a.first && a.kind === 'pick') el.append(h('h2', 'You won the roll'), h('p', 'Who takes the first turn?'), h('div.list.first', a.players.map(i => btn(i === v.me ? 'I’ll go first' : v.players[i].name, null, () => this.choose(i), i === v.me ? 'go big' : 'big'))));
    else if (a.kind === 'starter') el.append(h('h2', 'You won the roll'), h('div.row.mid', go('Go first', 'check', { do: 'ok' }), go('Go second', null, { do: 'cancel' }, 'big')));
    else if (a.opening === 'keep') el.append(h('h2', 'Your opening hand'), hand(), h('div.row.mid', go('Keep', 'check', { do: 'ok' }), a.cancel?.enabled && go(this.mulled ? 'Mulligan again' : small() ? 'Mulligan (free)' : 'Mulligan (first is free)', 'shuffle', { do: 'cancel' }, 'big')), h('p.dim', (a.text.split('\n')[0] || '').replace(/^.+?, you are/, 'You’re')));
    else if (a.opening === 'bottom' || a.kind === 'pick') { const n = a.min || +(/\d+/.exec(a.text)?.[0] || 1); el.append(h('h2', `Put ${plural(n, 'card')} on the bottom`), hand(true), h('div.row.mid', go('Done', 'check', { do: 'ok' }, 'go big', !a.ok?.enabled))); }
    else el.append(h('h2', 'Getting ready'), hand() || '', h('p', /^Waiting/.test(a.text || '') ? a.text.replace('...', '…') : 'Waiting for the others…')); old ? old.replaceWith(el) : this.root.append(el);
  }

  // ---- stack and card details
  names(ids) { const v = this.view; return ids.map(i => v.players[i]?.name || (v.cards[i] ? this.name(v.cards[i]) : null)).filter(Boolean).join(', '); }
  stackFoot() { return { el: null, sig: '' }; }
  groups(c) {
    const v = this.view, a = this.ask, can = a.kind === 'priority' && !a.request && a.playable.includes(c.iid), ty = this.type(c), out = [], b = (l, i, f, cls) => btn(l, i, f, 'act ' + (cls || '')), tax = v.players[v.me].tax?.[c.iid];
    if (can) out.push([b(c.zone === 'battlefield' ? 'Use an ability' : /Land/.test(ty) && c.zone === 'hand' ? 'Play land' : `Cast${c.zone === 'command' && tax ? ` (+${tax * 2})` : ''}`, 'bolt', () => this.play(c.iid), 'go')]); else if (this.wants(c.iid)) out.push([b('Choose this', 'check', () => { this.select(null); this.choose(c.iid); }, 'go')]);
    if (a.kind === 'priority' && c.zone === 'battlefield' && !this.net.lesson && this.canFling(c.iid) === 'attack' && this.foes().length) { const f = this.foes(); out.push([b(f.length === 1 ? `Attack ${v.players[f[0]].name}` : 'Attack with this', 'sword', () => { this.select(null); audio.sfx('click'); this.fling('attack', c.iid, f[0]); })]); }
    const info = []; if (c.att && v.cards[c.att]) info.push(`Attached to ${this.name(v.cards[c.att])}`); if (c.on) info.push(`Attached to ${v.players[c.on]?.name}`); const worn = Object.values(v.cards).filter(x => x.att === c.iid); if (worn.length) info.push(`Wearing ${this.names(worn.map(x => x.iid))}`); for (const [k, n] of Object.entries(c.counters || {})) info.push(plural(n, `${k} counter`)); if (c.dmg) info.push(`${c.dmg} damage this turn`); if (c.phased) info.push('Phased out'); if (c.zone === 'stack' && c.targets?.length) info.push(`Targets ${this.names(c.targets)}`); if (c.copy) info.push('A copy');
    if (info.length) out.push([h('p.cinfo', info.join(' · '))]); const t = c.text || (c.zone !== 'battlefield' && this.def(c)?.faces[c.face || 0]?.text); if (t) out.push([h('p.ctext', rich(t))]); if (c.zone === 'hand' && !can && a.kind === 'priority') out.push([h('p.dim', this.reason(c.iid))]); return out;
  }
  zoneCard(i) { const c = this.view.cards[i]; if (!c) return; const d = this.def(c), s = sheet(this.name(c), h('div.one', cardImg(d, c.face || 0, { eager: true }), h('div.grp', ...this.groups(c).flat()))); s.el.addEventListener('click', e => { if (e.target.closest('.act')) s.close(); }); }
  async danger() {}
  over(pid) { if (!this.net.lesson) super.over(pid); }

  // ---- menu and keys
  menu() { if (this.net.lesson) return this.coach?.chapters(); gameMenu(this, { leave: this.my.out || this.view.status !== 'playing' ? '' : 'You’ll concede this game.' }); }
  tableSet() { return [h('h3', 'Your turn'), tog('Skip moments when I can’t do anything', 'set-auto', this.ask.auto !== false, x => this.net.act({ a: 'auto', v: x })), !this.my.out && btn('When to stop and ask me', 'flag', () => this.stops(), 'wide')]; }
  stops() {
    const st = this.ask.stops || { mine: [], other: [] }, now = { true: new Set(st.mine), false: new Set(st.other) }, row = (mine, list) => h('div.stops', list.map(([k, l]) => h('button.btn', { type: 'button', class: now[mine].has(k) ? 'on' : '', 'aria-pressed': String(now[mine].has(k)), onclick: e => { now[mine].has(k) ? now[mine].delete(k) : now[mine].add(k); e.currentTarget.classList.toggle('on', now[mine].has(k)); e.currentTarget.setAttribute('aria-pressed', String(now[mine].has(k))); this.r({ do: 'stops', mine, phases: [...now[mine]] }); } }, l)));
    sheet('When to stop and ask me', [h('p.dim', 'The game always stops when a spell or ability goes on the stack. Choose the other moments here.'), h('h3', 'On my turn'), row(true, STEPS), h('h3', 'On other players’ turns'), row(false, STEPS)]);
  }
  help() { sheet('Keyboard shortcuts', h('dl.keys', ...[['Space', 'The main button: pass, pay, attack or done'], ['Enter', 'Play the selected card'], ['Backspace', 'Cancel'], ['E', 'End turn, or skip this turn'], ['V', 'Change your view'], ['← →', 'Look at the next player’s side'], ['1 – 6', 'Look at a player’s side'], ['O', 'See the whole table'], ['⌘ Z', 'Take back'], ['L', 'Log and chat'], ['M', 'Voice chat: mute or unmute'], ['Right-drag', 'Turn the camera'], ['Esc', 'Close']].flatMap(([k, t]) => [h('dt', k), h('dd', t)]))); }
  keys(e) {
    if (!this.view || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || document.querySelector('.sheetwrap')) return; const k = e.key.toLowerCase(), v = this.view, bs = this.ask.request && !this.net.behind ? [] : this.buttons().filter(Boolean); if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); return this.act({ a: 'undo' }); } if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (this.roam(k)) return; if (k === 'escape') { this.select(null); this.zoom(null); } else if (k === ' ') { e.preventDefault(); if (this.coach?.line?.next) this.coach.next(); else if (this.net.held) this.net.next(); else if (this.net.behind) return; else if (this.ask.request) this.request(true); else if (this.ask.opening && this.ask.ok?.enabled) this.press({ do: 'ok' }); else if (bs[0]?.o) this.press(bs[0].o); } else if (k === 'enter' && this.sel && e.target.tagName !== 'BUTTON') this.play(this.sel); else if (k === 'backspace' && this.ask.cancel?.enabled && ['pick', 'pay'].includes(this.ask.kind)) this.press({ do: 'cancel' }); else if (k === 'e' && this.ask.kind === 'priority') this.press({ do: 'endTurn' });
    else if (k === 'o') this.board.focus === 'all' ? this.board.home() : this.board.overview(); else if (k === 'l') this.toggleLog(); else if (k === '?') this.help(); else if (/^[1-6]$/.test(k) && +k <= v.order.length) this.board.focusSeat(v.order[(v.order.indexOf(v.me) + +k - 1) % v.order.length]);
  }
}
