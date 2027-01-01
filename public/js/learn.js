// Learning to play: a guide who talks a newcomer through a first game at the real table, and a short rule book to keep.
import { h, btn, ibtn, icon, sheet, rich } from './ui.js';
import { cardImg } from './art.js';
import { prefs, savePrefs } from './store.js';
import { Lesson, CHAPTERS } from './lesson.js';
import { wordBook } from './crier.js';
import { HOW } from './tips.js';
import { PILES } from './board.js';
import * as audio from './audio.js';
import { soundPanel } from './sound.js';
import { outfit } from './pics.js';
const coarse = () => matchMedia('(pointer:coarse)').matches, small = () => matchMedia('(max-width:600px),(max-height:480px)').matches, wait = ms => new Promise(r => setTimeout(r, ms));
// Every spoken line is a file named after its words, so a line and its recording can't drift apart.
export const lineKey = t => { let a = 0x811c9dc5; for (const c of t) a = Math.imul(a ^ c.codePointAt(0), 16777619) >>> 0; return a.toString(36); };
// The parts of a card, with where each one sits on it.
export const PARTS = [['Name', 'What to call it.', 54, 5.6], ['Cost', 'The mana you pay to cast it.', 75, 5.6], ['Type', 'What kind of card it is.', 62, 59.5], ['Text', 'What it does.', 47, 68.5], ['Power and toughness', 'How hard it hits, and how much damage kills it. Only creatures have these.', 69, 92.5]];

export async function learn(app, from = 0) {
  audio.unlock(); if (app.net) return; let defs; try { defs = await fetch('assets/learn/cards.json').then(r => r.json()); } catch { return; } const me = await outfit(false, null, true); if (app.net) return;
  const net = new Lesson(defs, me, { from, touch: coarse(), compact: small() }); app.connect(net); const game = app.game; if (!game?.stage) return;
  const coach = game.coach = new Coach(app, game, net); for (let i = 0; i < 200 && !game.ready; i++) await wait(100); if (app.net !== net) return; await wait(from ? 100 : 900); net.run(from); return coach;
}
class Coach {
  constructor(app, game, net) {
    Object.assign(this, { app, game, net, line: null, at: null, spot: -1 }); game.root.classList.add('lesson'); game.crier.el.setAttribute('aria-live', 'off'); 
    this.ring = h('div.spot', { 'aria-hidden': 'true' }); this.hint = h('p.hint', { role: 'alert' });
    this.el = h('section.coach', { 'aria-label': 'The lesson', hidden: true }, this.face = h('button.cw', { type: 'button', onclick: () => this.tuck(!this.el.classList.contains('tuck')) }, h('img', { src: 'assets/gang/mark-s.webp', alt: '', draggable: false })), h('div.ct', this.head = h('small'), this.text = h('p', { 'aria-live': 'polite' }), this.hint), this.foot = h('div.cf')); game.root.append(this.ring, this.el);
    net.on('coach', l => this.show(l)).on('point', at => { this.at = at; this.hint.textContent = ''; this.place(true); }).on('wrong', () => this.wrong()).on('graduate', () => this.graduate()); const tick = () => { if (!this.el.isConnected) return audio.hush(); this.frame(); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  }
  show(l) {
    this.line = l; this.at = l.at; this.hint.textContent = ''; const anat = l.at?.startsWith('anatomy:'); this.head.textContent = `${l.chapter + 1} of ${CHAPTERS.length} · ${CHAPTERS[l.chapter]}`; this.text.replaceChildren(...[rich(anat ? l.text.split('. ')[0] + '.' : l.text)].flat()); this.card?.remove(); this.card = null; if (anat) { const c = this.game.view.cards[l.at.slice(8)]; this.card = h('div.anat', h('div.ap', cardImg(this.game.def(c), 0, { eager: true, big: true }), PARTS.map((p, i) => h('i', { style: { left: p[2] + '%', top: p[3] + '%' } }, i + 1))), h('ol', PARTS.map(p => h('li', h('b', p[0]), ' ', p[1])))); this.text.after(this.card); }
    const fresh = this.el.hidden; this.el.hidden = false; this.el.style.transition = fresh ? 'opacity .2s' : ''; this.el.className = 'coach' + (anat ? ' wide' : '') + (l.next ? ' asks' : ' waits'); this.tuck(false); this.draw(); this.place(true); this.el.offsetWidth; this.el.classList.add('on'); if (fresh) setTimeout(() => { this.el.style.transition = ''; }, 260); this.speak(); if (this.part0 != null && l.chapter > this.part0) this.finished(this.part0); this.part0 = l.chapter; const n = prefs.learn?.at || 0; if (l.chapter > n) savePrefs({ learn: { got: ticked(), ...prefs.learn, at: l.chapter } });
  }
  // A part is only ticked off once it has been played to its end. Skipping ahead ticks nothing.
  finished(i) { const got = ticked(); if (!got.includes(i)) savePrefs({ learn: { ...prefs.learn, got: [...got, i] } }); }
  // While it waits for a move, the guide can be made small to see the table behind it. The next line brings it back.
  tuck(on) { on &&= !!this.line && !this.line.next; this.el.classList.toggle('tuck', on); this.face.setAttribute('aria-label', on ? 'Show what the guide said' : 'Make the guide small'); this.face.setAttribute('aria-expanded', String(!on)); this.face.disabled = !on && !!this.line?.next; this.size = 0; if (this.pos) this.place(true); }
  draw() { const l = this.line; this.foot.replaceChildren(ibtn(prefs.read === false ? 'Read the lesson aloud' : 'Stop reading aloud', prefs.read === false ? 'mute' : 'sound', () => { savePrefs({ read: prefs.read === false }); prefs.read === false ? audio.hush() : this.speak(); this.draw(); }), ibtn('Chapters', 'menu', () => this.chapters()), l?.next ? btn('Next', 'play', () => this.next(), 'go') : h('span.do', icon('hand'), 'Your turn to try')); }
  speak() { if (!this.line || prefs.read === false) return; audio.read(`assets/learn/${lineKey(this.line.text)}.mp3`); }
  next() { if (!this.line?.next) return; audio.sfx('click'); audio.hush(); this.line = null; this.el.classList.remove('on'); this.el.hidden = true; this.ring.className = 'spot'; this.net.read(); }
  // Not what was asked for. Say so kindly, and show where to go.
  wrong() { audio.sfx('deny'); this.hint.textContent = 'Not that one yet. Follow the gold ring.'; this.el.classList.remove('nudge'); this.el.offsetWidth; this.el.classList.add('nudge'); }
  // Once the asked-for move is made, the words step aside until the next line.
  frame() { const a = this.net.view?.ask, open = this.line && (this.line.next || a?.kind !== 'wait'); if (this.line && !this.line.next && this.seen && !this.net.hear) { this.line = null; this.seen = false; audio.hush(); this.el.classList.remove('on'); this.el.hidden = true; } else if (this.line && !this.line.next && this.net.hear) this.seen = true; this.ringTo(open ? this.where() : null); const t = performance.now(); if (t - (this.last || 0) > 220) { this.last = t; this.place(); } }
  // The thing being pointed at, as a box on the screen.
  where() {
    const g = this.game, v = g.view, box = e => { const r = e?.isConnected && e.getBoundingClientRect(); return r && r.width > 4 && r.height > 4 ? r : null; }, q = s => box(g.root.querySelector(s)); let [k, id] = (this.at || 'none').split(':'); const me = v.me;
    // With a card open, the button on it is the next thing to press.
    if (!this.line?.next && g.sel && !g.panel.hidden && (k === 'card' || k === 'hand')) { const b = g.panel.querySelector('.act.go'); if (b && (g.ask.playable?.includes(g.sel) || g.ask.cards?.includes(g.sel))) return box(b); }
    if (k === 'none' || k === 'anatomy') return null; if (k === 'life') return q('.me .life') || q('.me'); if (k === 'hand') return box(g.hand); if (k === 'phase') return box(g.phases); if (k === 'turn') return q('.turnbox .btn.go') || box(g.turn); if (k === 'stack') return g.stackBox.classList.contains('on') ? box(g.stackBox) : null;
    if (k === 'chip') { const i0 = v.order.indexOf(me), o = [...v.order.slice(i0), ...v.order.slice(0, i0)]; return box(g.chips.children[o.indexOf(id)]); }
    if (k === 'pile') { const [x, y] = PILES[id], c = [[-.055, -.12], [.055, -.12], [.055, .12], [-.055, .12]].map(([a, b]) => g.board.world(me, x + a, y + b, .3)).map(p => g.stage.screen(p)); return this.span(c); }
    if (k === 'card') { const th = [...g.root.querySelectorAll('.askbox.on .cth')].find(e => e.dataset.iid === id); if (th) return box(th); const e = g.handEls.get(id); if (e && !g.root.classList.contains('tucked')) return this.part(e); if (v.cards[id]?.zone === 'hand') return box(g.root.querySelector('.handtab')) || box(g.hand); return this.span(g.board.outline(id)); }
    return null;
  }
  // A card in your hand lies under its neighbor. Only the part you can see is worth pointing at.
  part(e) { const r = e.getBoundingClientRect(); if (r.width < 4) return null; const n = [...this.game.handEls.values()].map(x => x.getBoundingClientRect().left).filter(x => x > r.left + 6).sort((a, b) => a - b)[0], w = Math.min(r.width, (n ?? 1e4) - r.left + 4); return new DOMRect(r.left, r.top, Math.max(26, w), Math.min(r.height, innerHeight - r.top)); }
  span(p) { if (!p?.length) return null; const r = this.game.gl.getBoundingClientRect(), x = p.map(a => a.x), y = p.map(a => a.y), l = r.left + Math.min(...x), t = r.top + Math.min(...y); return new DOMRect(l, t, Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)); }
  ringTo(r) { const s = this.ring; if (!r || r.bottom < 0 || r.top > innerHeight) { if (s.className !== 'spot') s.className = 'spot'; return; } const m = 7, x = Math.max(3, r.left - m), y = Math.max(3, r.top - m), w = Math.min(innerWidth - 3, r.right + m) - x, hh = Math.min(innerHeight - 3, r.bottom + m) - y; s.style.cssText = `transform:translate(${x}px,${y}px);width:${w}px;height:${hh}px`; const c = 'spot on' + (this.line?.next ? ' dim' : ''); if (s.className !== c) s.className = c; }
  // Finds the words a place where they don't cover what they're about, or anything the player needs.
  place(force) {
    if (this.el.hidden) return; const g = this.game, e = this.el, w = e.offsetWidth, H = e.offsetHeight, W = innerWidth, T = innerHeight, L = small(), port = L && W < 601, box = x => { const r = x?.isConnected && x.getBoundingClientRect(); return r && r.width > 4 && r.height > 4 && getComputedStyle(x).opacity > .1 ? r : null; }, top = Math.max(...[g.chips, g.phases].map(x => box(x)?.bottom || 0)) + (L ? 8 : 14), floor = Math.min(T, box(g.hand)?.top || T, box(g.turn)?.top || T, box(g.me)?.top || T) - (L ? 8 : 16), cx = (W - w) / 2;
    if (this.at === 'none' || e.classList.contains('wide')) return this.put(cx, Math.max(L ? 6 : 20, Math.min((T - H) / 2, T - H - 6)));
    const at = this.where(), keep = [[at, 9], [box(g.panel.hidden ? null : g.panel), 6], [box(g.root.querySelector('.askbox.on')), 8], [box(g.stackBox.classList.contains('on') ? g.stackBox : null), 5], [box(g.turn), this.line?.next ? 1 : 6], [box(g.hand), this.line?.next ? 1.2 : 4], [box(g.me), 1]].filter(x => x[0]), spots = port ? [[cx, top], [cx, floor - H], [cx, box(g.chips)?.bottom + 4 || top], [cx, 6], [cx, T - H - 8], [cx, (T - H) / 2]] : [[L ? 12 : 22, L ? top : Math.max(top, (top + floor - H) / 2)], [W - w - 22, Math.max(top, (top + floor - H) / 2)], [cx, top], [22, top], [W - w - 22, top], [cx, floor - H], [22, floor - H], [W - w - 22, floor - H]];
    if (at && !port) for (const [x, y] of [[at.right + 24, at.top], [at.left - w - 24, at.top], [at.left + at.width / 2 - w / 2, at.top - H - 20], [at.left + at.width / 2 - w / 2, at.bottom + 20]]) spots.push([Math.min(W - w - 12, Math.max(12, x)), Math.min(T - H - 12, Math.max(12, y))]);
    const cost = ([x, y], i) => { let n = i * 260; for (const [r, k] of keep) n += k * Math.max(0, Math.min(x + w, r.right + 10) - Math.max(x, r.left - 10)) * Math.max(0, Math.min(y + H, r.bottom + 10) - Math.max(y, r.top - 10)); if (y < 0 || y + H > T || x < -1 || x + w > W + 1) n += 1e6; return n; };
    const best = spots.map((s, i) => [cost(s, i), s, i]).sort((a, b) => a[0] - b[0])[0], now = this.pos && cost(this.pos, 0); if (!force && this.pos && now <= best[0] + 2500 && this.size === H) return; this.size = H; if (this.pos && now <= best[0] + 1500) return this.put(this.pos[0], this.pos[1]); this.put(...best[1]);
  }
  put(x, y) { this.pos = [x, y]; this.el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; }
  chapters() { const s = sheet('The lesson', [h('p.dim', 'Go back to any part, or skip ahead.'), chapterList(i => { s.close(); this.restart(i); }, this.net.chapter), soundPanel(), h('div.list', btn('Leave the lesson', 'home', () => { s.close(); this.app.leave(); }, 'wide bad'))]); }
  restart(i) { const app = this.app; audio.hush(); app.leave(); learn(app, i); }
  graduate() {
    audio.hush(); this.finished(CHAPTERS.length - 1); savePrefs({ learn: { ...prefs.learn, at: CHAPTERS.length, done: true } }); this.el.hidden = true; this.ring.className = 'spot'; const app = this.app; let to = null;
    const s = sheet('You know how to play', [h('p.big', 'That was a whole game: lands, creatures, your commander, attacking, blocking, triggers, counters and the stack.'), h('h3', 'What’s different at a full table'), h('ul.diff', FULL.map(t => h('li', t))), h('div.list', btn('Play a practice game', 'sword', () => { to = () => app.practice(); s.close(); }, 'go wide'), btn('Words to know', 'search', () => { to = () => sheet('Words to know', wordBook(), { wide: true }); s.close(); }, 'wide'), btn('Back to the first screen', 'home', () => s.close(), 'wide'))], { cls: 'grad', onclose: () => setTimeout(() => { if (app.game === this.game) app.leave(); to?.(); }, 200) });
  }
}
const FULL = ['Everyone starts at 40 life, and the last player standing wins.', 'Up to six people play, each for themselves. You choose who to attack, so talk, make deals, and watch who’s getting ahead.', 'Your deck has 100 cards: one commander and 99 others, with no repeats except basic lands.', 'Your deck can only use the colors in your commander’s mana symbols.', 'Don’t like your first seven cards? You can swap them for a new hand. That’s called a mulligan. With three or more players, the first one is free.', 'If you ever have to draw from an empty deck, you lose. The same goes for 10 poison counters, or 21 combat damage from the same commander.', 'With full Magic rules, the game checks everything for you. If something isn’t allowed, it tells you why.'];
// The parts played to the end. Before that was kept, everything ahead of the furthest one counted.
const ticked = () => prefs.learn?.got || CHAPTERS.map((_, i) => i).filter(i => i < (prefs.learn?.at || 0));
const chapterList = (go, now = -1, got = ticked()) => h('div.chaps', CHAPTERS.map((c, i) => h('button', { type: 'button', class: [i === now && 'on', got.includes(i) && 'done'].filter(Boolean).join(' '), 'aria-label': `Part ${i + 1}, ${c}${got.includes(i) ? ', done' : ''}`, onclick: () => go(i) }, h('b', i + 1), h('span', c), icon(got.includes(i) ? 'check' : 'play'))));
const RULES = [
  ['How you win', ['Bring every other player’s life to 0. Everyone starts at 40.', 'A player also loses with 10 poison counters, after 21 combat damage from the same commander, or by drawing from an empty deck.']],
  ['Your turn, step by step', ['Untap: turn your tapped cards upright again.', 'Upkeep: some cards do something here.', 'Draw one card.', 'First main phase: play one land, and cast anything you can afford.', 'Combat: attack with creatures that didn’t just arrive.', 'Second main phase: cast more if you have mana left.', 'End step: if you have more than seven cards, discard down to seven.']],
  ['The kinds of card', ['Land: makes mana. One each turn.', 'Creature: attacks and blocks.', 'Sorcery: happens once, on your own turn.', 'Instant: happens once, at any time.', 'Artifact and Enchantment: stay on the table and keep working.', 'Planeswalker: an ally with one ability a turn. It can be attacked.']],
  ['Attacking and blocking', ['Attacking taps a creature, so it can’t block until your next turn.', 'The player being attacked chooses blockers. Any untapped creature can block.', 'Unblocked creatures damage the player. Blocked creatures and their blockers damage each other.', 'A creature that takes damage equal to its toughness in one turn dies.']],
  ['The stack', ['Spells and abilities wait on the stack before they happen, so others can respond.', 'The last one in happens first.', 'Playing a land doesn’t use the stack, so nobody can respond to it.']],
  ['Your commander', ['It starts in the command zone, and you can cast it from there.', 'If it dies or is exiled, you may put it back in the command zone.', 'Each time you’ve cast it from there before, it costs 2 more mana.']],
  ['What the game does for you', ['Against the computer, in Ranked and in Casual, the full Magic rules run the game. Every card does what it says, and nothing happens that isn’t allowed.', 'With friends it’s the same, unless whoever started the table turns full rules off. Then you move the cards yourselves, like at a real table, and the game only helps with the simple parts.', 'Testing a deck alone uses the full rules when the server has room. If it doesn’t, you get the free table, and it tells you so.', 'A few cards aren’t in the full rules yet. The game names them when you choose the deck, before anyone starts.', 'The lesson is a short game that’s written out in advance.']]
];
// Everything about learning in one place. On the first screen it can start the lesson. At a table it's there to look things up.
export function learnSheet(app) {
  const free = app && !app.net, at = Math.min(prefs.learn?.at || 0, CHAPTERS.length - 1), done = prefs.learn?.done, go = i => { s.close(); learn(app, i); }, tabs = [['lesson', 'Lesson'], ['rules', 'Rules'], ['words', 'Words'], ['table', 'Controls']].filter(t => free || t[0] !== 'lesson'), body = h('div.lbody');
  const page = { lesson: () => [h('p.big', 'Play a short game with a guide who explains every step. It takes about ten minutes, and you can stop whenever you like.'), btn(done ? 'Play the lesson again' : at ? `Carry on from “${CHAPTERS[at]}”` : 'Start the lesson', 'play', () => go(done ? 0 : at), 'go wide big'), h('h3', 'Or choose a part'), chapterList(go)], rules: () => RULES.map(([t, l], i) => h('details.rule', { open: !i }, h('summary', t), h('ul', l.map(x => h('li', rich(x)))))), words: () => wordBook(), table: () => h('div.how', HOW(coarse()).map(([i, t, x]) => h('div', icon(i), h('div', h('b', t), h('p', x))))) };
  const seg = h('div.seg.ltabs', { role: 'group', 'aria-label': 'How to play' }, tabs.map(([k, l]) => h('button', { type: 'button', dataset: { k }, onclick: () => pick(k) }, l))), pick = k => { [...seg.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === k))); body.replaceChildren(...[page[k]()].flat()); }, s = sheet('How to play', [seg, body], { cls: 'learn', wide: true }); pick(tabs[0][0]); return s;
}
