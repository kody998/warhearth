// The lesson: a short game played at the real table, with the real cards and buttons. The script knows every draw,
// so each idea turns up just when it's needed. It plays the part the rules engine plays in a real game.
import { arrange } from '../shared/layout.js';
import { Emitter } from './net.js';
const ME = 'me', YOU = 'rook', LIFE = 15, STEPS = { UNTAP: [0, 'Untap'], UPKEEP: [1, 'Upkeep'], DRAW: [2, 'Draw'], MAIN1: [3, 'First main phase'], COMBAT_BEGIN: [4, 'Beginning of combat'], COMBAT_DECLARE_ATTACKERS: [4, 'Attackers declared'], COMBAT_DECLARE_BLOCKERS: [4, 'Blockers declared'], COMBAT_DAMAGE: [4, 'Combat damage'], MAIN2: [5, 'Second main phase'], END_OF_TURN: [6, 'End step'] };
export const CHAPTERS = ['The table', 'Lands and mana', 'Under attack', 'Your commander', 'Triggers and counters', 'Blocking and the stack', 'The winning turn'];
class Stop extends Error {}
export class Lesson extends Emitter {
  constructor(defs, profile = {}, { from = 0, touch = false, compact = false, quick = false } = {}) {
    super(); Object.assign(this, { lesson: true, online: false, touch, compact, quick, from, n: 0, ids: 0, by: {}, texts: [] }); for (const d of defs) { this.defs[d.id] = d; this.by[d.name] = d; }
    const seat = (id, name, color, mat, sleeve, face = '', shell = '') => ({ id, name, bot: id !== ME, connected: true, color, mat, sleeve, shell, face, ready: true, keep: true, mulls: 0, life: LIFE, poison: 0, energy: 0, experience: 0, rad: 0, cmdDmg: {}, tax: {}, out: false, peek: null, lands: 0, mana: {}, effects: [], ringed: 0, priority: false, deck: null, zones: { hand: [], graveyard: [], exile: [], command: [], battlefield: [], library: 92, top: null } });
    this.s = { rules: true, code: 'LESSON', status: 'playing', host: ME, order: [ME, YOU], players: { [ME]: seat(ME, profile.name || 'You', '#2f9c88', profile.mat || { id: 'gang' }, profile.sleeve || 'classic', profile.face, profile.shell), [YOU]: seat(YOU, 'Rook', '#c5434f', { id: 'dragonslayer' }, 'classic') }, cards: {}, stack: [], turn: { n: 0, active: ME, phase: 0, step: '', raw: 'UNTAP' }, combat: [], log: [], monarch: null, initiative: null, day: null, settings: { cmdLethal: 21, life: LIFE, rules: true }, winner: null, startedAt: Date.now(), me: ME };
    this.boss = this.card('Marwyn, the Nurturer', ME, 'command', { commander: true }); this.foe = this.card('Krenko, Mob Boss', YOU, 'command', { commander: true });
    for (const n of ['Forest', 'Forest', 'Forest', 'Llanowar Elves', 'Evolution Sage', 'Giant Growth', 'Giant Spider']) this.card(n, ME, 'hand'); for (let i = 0; i < 7; i++) this.s.players[YOU].zones.hand.push(`h-${YOU}-${i}`);
  }
  get pace() { return 'normal'; } get behind() { return 0; } get held() { return false; } next() {} skip() {}
  leave() { this.dead = true; this.wake?.(); }
  // Starts again from a chapter: everything before it is played through unseen.
  async run(from) {
    this.fast = from > 0; try { for (let i = 0; i < CHAPTERS.length; i++) { this.chapter = i; if (i === from && this.fast) { this.fast = false; this.show([{ e: 'start' }]); await this.beat(700); } await this['c' + i](); } this.emit('graduate'); } catch (e) { if (!(e instanceof Stop)) throw e; }
  }
  // ---- telling and asking
  live() { if (this.dead) throw new Stop(); }
  async beat(ms) { this.live(); if (this.fast || this.quick) return; await new Promise(r => { this.wake = r; setTimeout(r, ms); }); this.live(); }
  // A line from the guide. It waits for Next, or for the player to do what it asks.
  say(text, at, more = {}) { if (typeof text === 'object') text = text[this.touch ? 0 : 1]; this.n++; this.texts.push(text); return { id: this.n, text, at, chapter: this.chapter, ...more }; }
  async tell(text, at) { this.live(); const l = this.say(text, at, { next: true }); if (this.fast) return; await new Promise(r => { this.wake = this.onward = r; this.emit('coach', l); }); this.onward = null; this.live(); }
  read() { this.onward?.(); }
  // Puts a real question to the player: `ask` is what the table would ask, `ok(action)` says whether that's the move wanted.
  async want(text, at, ask, ok) {
    this.live(); const l = text && this.say(text, at); if (this.fast) return {}; this.s.ask = { playable: [], cards: [], players: [], stack: [], chosen: [], min: 0, busy: false, auto: false, stops: null, ok: { label: 'OK', enabled: true }, cancel: null, text: '', ...ask, n: this.asked = (this.asked || 0) + 1 }; this.ok = ok; this.show([]); if (l) this.emit('coach', l);
    const a = await new Promise(r => { this.wake = r; this.hear = r; }); this.hear = this.ok = null; this.live(); this.s.ask = null; return a;
  }
  act(a) { if (a.a !== 'r' || !this.hear) return; this.ok(a) ? this.hear(a) : this.emit('wrong'); }
  allows(o) { return !!this.ok?.(o); }
  push() { this.show([{ e: 'start' }]); }
  // ---- the pieces
  card(name, who, zone, o = {}) { const d = this.by[name], f = d.faces[0], iid = 'l' + ++this.ids, c = this.s.cards[iid] = { iid, owner: who, ctrl: who, zone, x: .5, y: .5, z: this.ids, tapped: false, counters: {}, att: null, down: false, def: d.id, face: 0, type: f.type, ...o }; if (f.p != null) c.base = [+f.p, +f.t]; this.s.players[who].zones[zone].push(iid); return iid; }
  find(name, zone, who = ME) { return Object.values(this.s.cards).find(c => this.defs[c.def].name === name && c.zone === zone && c.ctrl === who)?.iid; }
  C(i) { return this.s.cards[i]; } P(i) { return this.s.players[i]; }
  to(i, zone) { const c = this.C(i), z = this.P(c.owner).zones; if (c.zone === 'stack') this.s.stack = this.s.stack.filter(x => x !== i); else z[c.zone] = z[c.zone].filter(x => x !== i); c.zone = zone; if (zone === 'stack') this.s.stack.push(i); else z[zone].push(i); if (zone !== 'battlefield') { c.tapped = false; c.counters = {}; c.dmg = 0; c.boost = 0; } }
  show(ev) {
    if (this.fast) return; const s = this.s; for (const p of s.order) arrange(s.players[p].zones.battlefield.map(i => s.cards[i]), c => c.type); for (const c of Object.values(s.cards)) if (c.base && c.zone === 'battlefield') { const k = (c.counters['+1/+1'] || 0) + (c.boost || 0); c.pt = [c.base[0] + k, c.base[1] + k]; } else delete c.pt;
    const v = structuredClone(s); v.ask ||= { n: 0, kind: 'wait', busy: false, playable: [], cards: [], players: [], stack: [], chosen: [], stops: null, auto: true, text: s.turn.active === ME ? '' : 'Waiting for Rook...' }; for (const l of this.take({ view: v, defs: {}, events: ev })) if (l.t) s.log.push({ i: s.log.length + 1, t: Date.now(), pid: null, kind: 'sys', text: l.t });
  }
  step(raw, ev = []) { const [phase, step] = STEPS[raw]; this.s.turn = { ...this.s.turn, raw, phase, step }; this.show([...ev, { e: 'phase', i: phase, pid: this.s.turn.active }]); }
  async turn(who, card) {
    const s = this.s, p = this.P(who); for (const c of Object.values(s.cards)) { c.dmg = 0; c.boost = 0; delete c.tramples; } s.combat = []; s.turn = { n: s.turn.n + 1, active: who, phase: 0, raw: 'UNTAP', step: 'Untap' }; const up = p.zones.battlefield.filter(i => this.C(i).tapped); for (const i of p.zones.battlefield) Object.assign(this.C(i), { tapped: false, sick: false }); this.show([{ e: 'turn', pid: who, n: s.turn.n }, ...(up.length ? [{ e: 'untap', pid: who, iids: up }] : [])]); await this.beat(1500);
    if (card !== null) { p.zones.library--; const i = who === ME ? this.card(card, ME, 'hand') : `h-${YOU}-${100 + s.turn.n}`; if (who !== ME) p.zones.hand.push(i); this.step('DRAW', [{ e: 'draw', pid: who, iids: [i] }]); await this.beat(1000); } this.step('MAIN1'); await this.beat(400);
  }
  land(i) { const c = this.C(i); this.to(i, 'battlefield'); this.show([{ e: 'move', iid: i, from: { zone: 'hand', owner: c.owner }, to: 'battlefield', how: 'play', type: c.type }]); }
  // Rook's hand is hidden, so a card only becomes a card when it's played.
  reveal(name) { const z = this.P(YOU).zones; z.hand.pop(); const i = this.card(name, YOU, 'hand'); return i; }
  pay(who, n) { const l = this.P(who).zones.battlefield.map(i => this.C(i)).filter(c => !c.tapped && (/Land/.test(c.type) || this.defs[c.def].name === 'Llanowar Elves' && !c.sick)).slice(0, n); for (const c of l) c.tapped = true; return l.map(c => c.iid); }
  put(i, targets = []) { const c = this.C(i), from = c.zone, n = this.defs[c.def].cmc, paid = this.pay(c.owner, n); c.cast = { by: c.owner, holds: [] }; c.targets = targets; c.text = this.defs[c.def].faces[0].text; this.to(i, 'stack'); this.show([{ e: 'cast', iid: i, pid: c.owner, from, commander: !!c.commander }, { e: 'tap', iids: paid, pid: c.owner }]); }
  resolve(i, more = []) { const c = this.C(i), perm = !/Instant|Sorcery/.test(c.type); this.to(i, perm ? 'battlefield' : 'graveyard'); if (perm && /Creature/.test(c.type)) c.sick = true; this.show([{ e: 'resolve', iid: i, def: c.def, face: 0, pid: c.owner, perm, type: c.type, commander: !!c.commander }, ...more]); }
  trigger(src, text) { const c = this.C(src), i = 's' + ++this.ids; this.s.cards[i] = { iid: i, owner: c.ctrl, ctrl: c.ctrl, zone: 'stack', x: .5, y: .5, z: 0, tapped: false, counters: {}, att: null, down: false, ability: true, trigger: true, src, def: c.def, face: 0, type: c.type, text, targets: [], cast: { by: c.ctrl, holds: [] } }; this.s.stack.push(i); this.show([{ e: 'trigger', iid: i, src, pid: c.ctrl }]); return i; }
  done(i, ev = []) { const c = this.C(i); this.s.stack = this.s.stack.filter(x => x !== i); delete this.s.cards[i]; this.show([{ e: 'done', iid: i, src: c.src, pid: c.ctrl, ok: true }, ...ev]); }
  grow(i) { const c = this.C(i); c.counters['+1/+1'] = (c.counters['+1/+1'] || 0) + 1; return { e: 'counter', iids: [i], kind: '+1/+1', d: 1 }; }
  fight(list) { this.s.combat = list.map(([iid, target]) => ({ iid, target, blocks: [] })); for (const [i] of list) this.C(i).tapped = true; this.step('COMBAT_DECLARE_ATTACKERS', [{ e: 'attack', list: list.map(([iid, target]) => ({ iid, target })) }]); }
  hit(hits, dead = [], ev = []) { const out = []; for (const h of hits) if (h.d) { const p = this.P(h.target); p.life -= h.d; if (this.C(h.iid).commander) { h.cmd = true; p.cmdDmg[h.iid] = (p.cmdDmg[h.iid] || 0) + h.d; } } for (const i of dead) { const c = this.C(i), snap = { zone: 'battlefield', owner: c.owner }; this.to(i, 'graveyard'); out.push({ e: 'move', iid: i, from: snap, to: 'graveyard', how: 'destroy', type: c.type, late: true }); } this.step('COMBAT_DAMAGE', [{ e: 'combat', hits }, ...out, ...ev]); }
  // ---- what the player is asked for, in the table's own words
  async play(name, text, at) { const i = this.find(name, 'hand') || this.boss, zone = this.C(i).zone; await this.want(text, at || 'card:' + i, { kind: 'priority', playable: this.same(name, zone, i), ok: { label: 'OK', enabled: true } }, a => a.do === 'card' && this.same(name, zone, i).includes(a.iid)).then(a => { this.got = a?.iid || i; }); return this.got; }
  same(name, zone, i) { return zone === 'command' ? [i] : this.P(ME).zones.hand.filter(x => this.defs[this.C(x).def].name === name); }
  async cast(name, text, at, { aim, payText = 'Press Pay.' } = {}) {
    const i = await this.play(name, text, at); let t = []; if (aim) { await this.want(aim[0], 'card:' + aim[1], { kind: 'pick', text: `Select target creature for ${name}`, cards: [aim[1]], min: 1, card: i, ok: { label: 'OK', enabled: false } }, a => a.do === 'card' && a.iid === aim[1]); t = [aim[1]]; }
    const f = this.defs[this.C(i).def].faces[0]; await this.want(payText, 'turn', { kind: 'pay', text: `Pay Mana Cost: ${f.cost}`, card: i, playable: this.P(ME).zones.battlefield.filter(x => /Land|Elf/.test(this.C(x).type) && !this.C(x).tapped && !this.C(x).sick), ok: { label: 'Auto', enabled: true }, cancel: null }, a => a.do === 'ok' || a.do === 'card'); this.put(i, t); await this.beat(1100); return i;
  }
  press(text, ask, at = 'turn', what = ['ok']) { return this.want(text, at, { kind: 'priority', ...ask }, a => what.includes(a.do)); }
  async drop(text) { const i = await this.play('Forest', text); this.land(i); this.P(ME).lands = 1; await this.beat(800); return i; }
  async end(text) { await this.press(text, {}, 'turn', this.s.turn.raw === 'MAIN2' ? ['ok', 'endTurn'] : ['endTurn']); this.step('END_OF_TURN'); this.P(ME).lands = 0; await this.beat(500); }

  // ---- the script
  async c0() {
    const t = this;
    await t.tell('Welcome to the table. You’re a wizard, and these cards are your spells. Bring your rival down to 0 life and you win.', 'none');
    await t.tell('This is your life. Commander games start at 40. We’ll use 15, to keep this lesson short.', 'life');
    await t.tell('Across from you sits Rook, your rival today. A real table can have up to five rivals, each playing for themselves.', 'chip:' + YOU);
    await t.tell('This is your deck. A Commander deck has 100 cards, and no two are the same except basic lands.', 'pile:library');
    await t.tell('One card is special: your commander. It waits here face up, and you can cast it whenever you can afford it. Yours is Marwyn.', 'card:' + t.boss);
    await t.tell(['These seven cards are your hand, and Rook can’t see them. Press and hold one to read it, then slide to the next.', 'These seven cards are your hand, and Rook can’t see them. Point at one and it grows, so you can read it.'], 'hand');
    await t.tell('Let’s read one together. The top line has the name, and what it costs. The middle line says what kind of card it is. The box says what it does. The corner has its power and toughness.', 'anatomy:' + t.find('Llanowar Elves', 'hand'));
  }
  async c1() {
    const t = this; await t.turn(ME, null);
    await t.drop('It’s your turn. Spells cost mana, and lands make mana. You may play one land each turn. Pick a Forest and choose Play land.'); const f = t.find('Forest', 'battlefield');
    const e = await t.cast('Llanowar Elves', 'Now a creature. The Elves cost one green mana, and one green mana is exactly what your Forest makes. Cast Llanowar Elves.', null, { payText: 'The game works out which lands to use. Just press Pay.' });
    await t.tell('Your spell waits on the stack first, so everyone gets a chance to respond. Rook has nothing to say, so it happens.', 'stack'); t.resolve(e); await t.beat(1200);
    await t.tell('Your Forest turned sideways. That’s called tapping, and it means it’s been used. It turns back when your next turn begins.', 'card:' + f);
    await t.tell('Your Elves are 1/1. That’s 1 power, the damage they deal, and 1 toughness, the damage it takes to kill them. They’ve only just arrived, so they can’t attack or make mana until your next turn.', 'card:' + e);
    await t.end('There’s nothing more you can afford. Press End turn.');
  }
  async c2() {
    const t = this; await t.turn(YOU); let i = t.reveal('Mountain'); t.land(i); await t.beat(1000); i = t.goblin = t.reveal('Raging Goblin'); t.put(i); await t.beat(1500); t.resolve(i); t.C(i).sick = false; await t.beat(1000);
    await t.tell('Rook has a Raging Goblin. It has haste, which means it doesn’t have to wait a turn before attacking.', 'card:' + i); t.fight([[i, ME]]); await t.beat(900);
    await t.press('It’s attacking you! Your Elves could block, but each would deal 1 damage to the other and both would die. The Elves are worth more than 1 life. Press Don’t block.', { kind: 'block', text: 'Declare blockers', attacker: i }); t.hit([{ iid: i, blocks: [], target: ME, d: 1 }]); await t.beat(1800); t.s.combat = [];
    await t.tell('You’re at 14. Don’t worry about losing a little life. Only the last point matters.', 'life'); t.step('END_OF_TURN'); await t.beat(500);
  }
  async c3() {
    const t = this; await t.turn(ME, 'Forest');
    await t.tell('Every turn starts the same way: untap your cards, then upkeep, then draw a card. After that comes your main phase, when you play things.', 'phase');
    await t.drop('Play your land for the turn.');
    const small = t.compact, m = await t.cast('Marwyn, the Nurturer', small ? 'Two Forests make two mana, and now your Elves can tap for one more. That’s three, enough for your commander! Marwyn is at the left end of your hand, marked with a crown. Cast her.' : 'Two Forests make two mana, and now your Elves can tap for one more. That’s three, enough for your commander! Marwyn is in the command zone, at the top right of your mat. Cast her.', 'card:' + t.boss); await t.beat(900); t.resolve(m); await t.beat(1500);
    await t.tell('Marwyn takes the field. If she’s ever destroyed she can go back to the command zone, and you can cast her again. Each time costs 2 more mana.', 'card:' + m);
    await t.end('That’s all your mana. End your turn, and let’s see what Rook does.');
    await t.turn(YOU); let i = t.reveal('Mountain'); t.land(i); await t.beat(1000); i = t.piker = t.reveal('Goblin Piker'); t.put(i); await t.beat(1500); t.resolve(i); await t.beat(1500); t.step('END_OF_TURN'); await t.beat(500);
  }
  async c4() {
    const t = this, m = t.boss; await t.turn(ME, 'Grizzly Bears'); const e = t.find('Llanowar Elves', 'battlefield');
    const s = t.sage = await t.cast('Evolution Sage', 'Read Marwyn: whenever another Elf you control enters, she gets a +1/+1 counter. Evolution Sage is an Elf! Cast the Sage before you play a land. You’ll see why.'); await t.beat(700); t.resolve(s); await t.beat(1000);
    let a = t.trigger(m, 'Whenever another Elf you control enters, put a +1/+1 counter on Marwyn, the Nurturer.'); await t.beat(500);
    await t.tell('There it goes. An ability that starts with “whenever” happens by itself. That’s called a trigger, and it waits on the stack like a spell does.', 'stack'); t.done(a, [t.grow(m)]); await t.beat(1500);
    await t.tell('Marwyn has a +1/+1 counter now, so she’s 2/2. Counters stay for as long as she’s on the battlefield.', 'card:' + m);
    await t.drop('Now your land. The Sage says: whenever a land you control enters, proliferate. Proliferate means one more counter on anything that already has one. Play a Forest.');
    a = t.trigger(s, 'Whenever a land you control enters, proliferate.'); await t.beat(900);
    await t.want('Who gets another counter? Choose Marwyn.', 'card:' + m, { kind: 'pick', text: 'Choose any number of permanents and players with counters on them to proliferate', cards: [m], ok: { label: 'OK', enabled: false } }, x => x.do === 'card' && x.iid === m); t.done(a, [t.grow(m)]); await t.beat(2600);
    await t.tell('Marwyn is 3/3! That’s why the order mattered: first the Sage, then the land.', 'card:' + m);
    await t.press('Time to attack. Press Go to combat.', {}, 'turn', ['ok']); t.step('COMBAT_BEGIN'); await t.beat(500);
    await t.attack('Choose Marwyn, then press Attack. The Sage arrived this turn and your Elves are tapped, so those two sit this one out.', [m]); await t.beat(1500);
    t.hit([{ iid: m, blocks: [], target: YOU, d: 3 }]); await t.beat(3000); t.s.combat = [];
    await t.tell('Rook didn’t block, so 3 damage gets through. Combat damage from a commander is also counted on its own: 21 from the same commander, over the whole game, knocks a player out whatever their life.', 'chip:' + YOU);
    t.step('MAIN2'); await t.end('Attacking tapped Marwyn, so she can’t block until she untaps on your next turn. That’s the risk in every attack. End your turn.');
  }
  async attack(text, list) {
    const t = this; if (t.fast) { t.say(text); t.fight(list.map(i => [i, YOU])); return; } const all = t.P(ME).zones.battlefield.filter(i => /Creature/.test(t.C(i).type) && !t.C(i).tapped && !t.C(i).sick); t.s.combat = []; let first = text;
    for (;;) { const on = t.s.combat.map(x => x.iid), a = await t.want(first, on.length === list.length ? 'turn' : 'card:' + list.find(i => !on.includes(i)), { kind: 'attack', text: 'Declare attackers. Select creatures to attack Rook or select player/planeswalker you wish to attack.', cards: all, playable: all, ok: { label: 'OK', enabled: true }, cancel: { label: 'Alpha Strike', enabled: false } }, x => x.do === 'card' && list.includes(x.iid) || x.do === 'ok' && t.s.combat.length === list.length); if (a.do === 'ok') break; t.s.combat = on.includes(a.iid) ? t.s.combat.filter(x => x.iid !== a.iid) : [...t.s.combat, { iid: a.iid, target: YOU, blocks: [] }]; first = null; this.emit('point', t.s.combat.length === list.length ? 'turn' : 'card:' + list.find(i => !t.s.combat.some(x => x.iid === i))); }
    t.fight(list.map(i => [i, YOU]));
  }
  async c5() {
    const t = this, s = t.sage; await t.turn(YOU); let i = t.reveal('Mountain'); t.land(i); await t.beat(1000); const p = t.piker; t.step('COMBAT_BEGIN'); t.fight([[p, ME]]); await t.beat(900);
    const say = 'Goblin Piker attacks with 2 power and 1 toughness. This time, block! Choose Evolution Sage, then press Block. Creatures that have only just arrived can still block.';
    if (t.fast) { t.say(say); t.s.combat[0].blocks = [s]; } else { let first = say; for (;;) { const on = t.s.combat[0].blocks.length, a = await t.want(first, on ? 'turn' : 'card:' + s, { kind: 'block', text: 'Declare blockers', attacker: p, cards: [s], chosen: on ? [s] : [] }, x => x.do === 'card' && x.iid === s || x.do === 'ok' && on); if (a.do === 'ok') break; t.s.combat[0].blocks = on ? [] : [s]; first = null; t.emit('point', on ? 'card:' + s : 'turn'); } }
    t.step('COMBAT_DECLARE_BLOCKERS', [{ e: 'block', iid: s }]); await t.beat(1300); const k = t.reveal('Shock'); t.put(k, [s]); await t.beat(1200);
    await t.tell('Rook answers with Shock: 2 damage to your Sage, who has 2 toughness. But Shock is still on the stack. It hasn’t happened yet.', 'stack');
    const g = await t.cast('Giant Growth', 'You have an instant, and instants can be cast at any time, even now. Cast Giant Growth.', null, { aim: ['Who should grow? Choose Evolution Sage.', s] });
    await t.press('The last spell in is the first to happen. Giant Growth is on top, so the Sage grows before Shock arrives. Press Let it resolve.', {}); t.C(s).boost = 3; t.resolve(g); await t.beat(1700);
    await t.press('The Sage is 6/5 now, so 2 damage won’t be enough. Let Shock resolve.', {}); t.C(s).dmg = 2; t.resolve(k, [{ e: 'fx', kind: 'damage', src: k, targets: [s], pid: YOU, n: 2 }]); await t.beat(1900);
    t.C(s).dmg = 4; t.hit([{ iid: p, blocks: [s], target: ME, d: 0 }], [p]); await t.beat(2600); t.s.combat = [];
    await t.tell('The Sage survives, and Goblin Piker goes to Rook’s graveyard. The Sage still has 5 toughness. The small number beside it is the 4 damage it took this turn. When the turn ends, damage heals and Giant Growth wears off.', 'card:' + s); t.step('END_OF_TURN'); await t.beat(500);
  }
  async c6() {
    const t = this, s = t.sage, m = t.boss, e = t.find('Llanowar Elves', 'battlefield'); await t.turn(ME, 'Overrun');
    await t.drop('You drew Overrun! It gives every creature you control +3/+3 and trample for a turn. It costs five mana, so play your land first.'); const a = t.trigger(s, 'Whenever a land you control enters, proliferate.'); await t.beat(1100); t.done(a, [t.grow(m)]); await t.beat(2600);
    const o = await t.cast('Overrun', 'Marwyn grew again. Four Forests and your Elves make five mana. Overrun is a sorcery, so it only works in your own main phase. Cast it now.'); await t.beat(900); for (const i of [s, m, e]) t.C(i).boost = 3; t.resolve(o); await t.beat(2200);
    await t.press('Marwyn is 7/7 and the Sage is 6/5. Trample means a small blocker can’t save Rook: the extra damage goes straight through. Go to combat.', {}, 'turn', ['ok']); t.step('COMBAT_BEGIN'); await t.beat(500);
    await t.attack('Choose Marwyn and the Sage, then press Attack.', [m, s]); await t.beat(1400); t.s.combat[0].blocks = [t.goblin]; t.step('COMBAT_DECLARE_BLOCKERS', [{ e: 'block', iid: t.goblin }]); await t.beat(1600);
    t.hit([{ iid: m, blocks: [t.goblin], target: YOU, d: 6 }, { iid: s, blocks: [], target: YOU, d: 6 }], [t.goblin]); await t.beat(2600); t.P(YOU).out = true; t.s.status = 'ended'; t.s.winner = ME; t.s.combat = []; t.show([{ e: 'out', pid: YOU }, { e: 'win', pid: ME }]); await t.beat(2600);
    await t.tell('6 damage trampled over the goblin, and 6 more came from the Sage. Rook is at 0. You win!', 'none');
  }
}
