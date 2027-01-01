// The game engine. Pure and isomorphic: the server runs it for online rooms and the
// browser runs the same file for solo practice. It never talks to the network or the DOM.
//
// Every change goes through act(state, playerId, action). It mutates state and returns
// { events, error }. Events are what clients animate; view() is what each client may see.

import { exact } from './brief.js';
import { shade } from './shades.js';
import { grade, brief } from './power.js';
import { whyNot, triggers, effects, boosts, recount, has, pay, price4, makesMana, read, tell, countX } from './rules.js';
import { star, arrival, counters, stubborn, pick } from './count.js';
import { paceOf } from './pace.js';
import { forecast } from './fight.js';
import { SETS, DEEP } from './rewards.js';
import { shellOk } from './frames.js';
import { choice, travel, board, retable } from './arenas.js';
import { cleanDie, openRolls, seeRolls, atTray, throwDie, rollTick, tidy, toss } from './dice.js';

export const MAX_PLAYERS = 6;
export const PHASES = ['Untap', 'Upkeep', 'Draw', 'Main 1', 'Combat', 'Main 2', 'End'];
export const ZONES = ['library', 'hand', 'graveyard', 'exile', 'command', 'battlefield', 'stack'];
const PRIVATE = new Set(['library', 'hand']);
const LISTS = ['library', 'hand', 'graveyard', 'exile', 'command', 'battlefield'];
const UNDO_DEPTH = 25, MOST = 3000; // how many moves can be taken back, and how many tokens a table holds
const COLORS = ['#8f63cf', '#2f9c88', '#d3a03f', '#c5434f', '#cf7238', '#86a83f'];

const rnd = () => {
  const c = globalThis.crypto;
  if (c?.getRandomValues) { const a = new Uint32Array(1); c.getRandomValues(a); return a[0] / 4294967296; }
  return Math.random();
};
export const uid = (n = 9) => { let s = ''; while (s.length < n) s += Math.floor(rnd() * 36).toString(36); return s; };
const HUGE = 1e9; // as far as a number goes at a table without the rules: far enough for an infinite combo
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const int = (v, a, b, d = 0) => { v = Math.trunc(Number(v)); return Number.isFinite(v) ? clamp(v, a, b) : d; };
const lines = (v, n) => String(v ?? '').replace(/\r/g, '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, n); // card text keeps its line breaks
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
function shuffleArr(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

export function createState(code) {
  return {
    code, status: 'lobby', host: null, order: [], players: {}, cards: {}, defs: {}, stack: [],
    turn: { n: 0, active: null, phase: 0 }, combat: [], log: [], logN: 0, monarch: null, initiative: null, day: null,
    settings: { life: 40, autoUntap: true, autoDraw: true, openTable: true, cmdLethal: 21, rules: true, guide: true, ranked: false, tally: true }, z: 1, arrows: [],
    winner: null, startedAt: 0,
  };
}

let since = Infinity; // the last line before the move being made now
export function log(s, text, pid = null, kind = 'sys') {
  // The same thing over and over within one move is one line with a count.
  const last = s.log.at(-1); if (last && last.i > since && last.pid === pid && last.kind === kind && (last.one ?? last.text) === text) { last.one = text; last.x = (last.x || 1) + 1; last.i = ++s.logN; last.text = `${text} (${last.x}×)`; return; }
  s.log.push({ i: ++s.logN, t: Date.now(), pid, kind, text });
  if (s.log.length > 250) s.log.splice(0, s.log.length - 250);
}

// The first mulligan costs nothing at a table of three or more. Between two players every one does. A deck tried out alone is tried out for a full table.
export const gift = s => (s.solo || s.order.length > 2 ? 1 : 0);
// A dummy is somebody to aim at when you try a deck by yourself: it has a life total and no deck, and never gets a turn.
export function addPlayer(s, id, { name, bot = false, dummy = false } = {}) {
  if (s.players[id]) { s.players[id].connected = true; return { ok: true }; }
  if (s.order.length >= MAX_PLAYERS) return { error: 'This table already has six players.' };
  if (s.status !== 'lobby') return { error: 'This game has already started.' };
  const used = new Set(Object.values(s.players).map(p => p.color));
  s.players[id] = {
    id, name: str(name, 24) || 'Player', bot, connected: true, color: COLORS.find(c => !used.has(c)) || COLORS[0],
    mat: { id: 'gang' }, sleeve: 'classic', shell: '', face: '', die: 'shadow', deck: null, ready: bot, keep: false, mulls: 0,
    life: s.settings.life, poison: 0, energy: 0, experience: 0, rad: 0, cmdDmg: {}, tax: {}, out: false, peek: null, lands: 0, casts: 0, drew: 0, pool: [], todo: [],
    zones: Object.fromEntries(LISTS.map(z => [z, []])), ...(dummy && { dummy, face: 'wiz:dummy' }),
  };
  s.order.push(id);
  if (!s.host || s.players[s.host]?.bot) s.host = id;
  log(s, 'joined the table', id);
  return { ok: true };
}

export function removePlayer(s, id) {
  const p = s.players[id]; if (!p) return;
  if (s.status === 'lobby') {
    log(s, 'left the table', id);
    delete s.players[id]; s.order = s.order.filter(x => x !== id);
    if (s.host === id) s.host = s.order.find(x => !s.players[x].bot) || null;
  } else p.connected = false;
}

// ---- decks ----------------------------------------------------------------
const S = (v, n) => (v == null ? undefined : str(v, n));
const IMG = u => (typeof u === 'string' && (/^https:\/\/cards\.scryfall\.io\//.test(u) || /^\/uploads\/[a-z0-9]+\.(jpg|png|webp)$/.test(u) || /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]{1,700000}$/.test(u)) ? u : undefined);
// No sleeve (the original card back), a color, one of the shades in shades.js ('ds:'), one of our paintings, a card's art, or 'pic:' and a player's own picture.
const SLEEVE = /^(classic|gang|#[0-9a-f]{6}|mat:[a-z]{2,20}|art:https:\/\/cards\.scryfall\.io\/art_crop\/[\w./?-]{1,200})$/i, sleeveOk = v => typeof v === 'string' && (v.startsWith('live:') ? SETS.some(s => 'live:' + s.id === v) : v.startsWith('deep:') ? DEEP.some(s => 'deep:' + s.id === v) : v.startsWith('pic:') ? !!IMG(v.slice(4)) : v.startsWith('ds:') ? !!shade(v) : SLEEVE.test(v));
// A player's portrait: nothing (their commander), one of the wizards, or a picture.
const FACE = v => (v === '' || /^wiz:[a-z]{2,10}$/.test(v) || IMG(v) ? v : undefined);
function cleanFace(f = {}) {
  return { name: S(f.name, 160) || 'Card', type: S(f.type, 160) || '', cost: S(f.cost, 80) || '', text: lines(f.text, 2400), p: S(f.p, 6), t: S(f.t, 6), loy: S(f.loy, 6), img: IMG(f.img), small: IMG(f.small), big: IMG(f.big) };
}
export function cleanDef(d = {}) {
  const faces = (Array.isArray(d.faces) && d.faces.length ? d.faces : [d]).slice(0, 2).map(cleanFace);
  return {
    id: S(d.id, 60) || uid(), oid: S(d.oid, 40), name: S(d.name, 200) || faces[0].name, faces, cmc: Number(d.cmc) || 0, layout: S(d.layout, 30),
    ci: (Array.isArray(d.ci) ? d.ci : []).filter(c => 'WUBRG'.includes(c)).slice(0, 5),
    colors: (Array.isArray(d.colors) ? d.colors : []).filter(c => 'WUBRG'.includes(c)).slice(0, 5),
    kw: (Array.isArray(d.kw) ? d.kw : []).slice(0, 24).map(k => str(k, 40)),
    tokens: (Array.isArray(d.tokens) ? d.tokens : []).slice(0, 12).map(t => str(t, 60)), token: !!d.token, art: S(d.art, 40),
  };
}
export function cleanDeck(d) {
  if (!d || !Array.isArray(d.cards)) return null;
  const cards = []; let n = 0;
  for (const c of d.cards) {
    const q = int(c.q, 1, 99, 1); if (n + q > 260) break; n += q;
    cards.push({ q, commander: !!c.commander, def: cleanDef(c.def) });
  }
  return { name: str(d.name, 80) || 'Deck', cards, tokens: (Array.isArray(d.tokens) ? d.tokens : []).slice(0, 60).map(t => ({ ...cleanDef(t), token: true })), size: n };
}

// ---- helpers --------------------------------------------------------------
const nameOf = (s, c) => { const d = s.defs[c.def]; return c.down ? 'a face-down card' : (d?.faces[c.face]?.name || d?.name || 'a card'); };
export const faceOf = (s, c) => { const d = s.defs[c.def]; return d?.faces[c.face] || d?.faces[0]; };
const typeOf = (s, c) => faceOf(s, c)?.type || '';
const alive = s => s.order.filter(id => !s.players[id].out);
function zoneList(s, c) { return c.zone === 'stack' ? s.stack : s.players[c.zone === 'battlefield' ? c.ctrl : c.owner].zones[c.zone]; }
function pull(s, c) { const l = zoneList(s, c); const i = l.indexOf(c.iid); if (i >= 0) l.splice(i, 1); return i; }
function resetCard(c) { c.tapped = false; c.counters = {}; c.att = null; c.down = false; c.dmg = 0; c.face = 0; c.seen = []; c.phased = false; c.note = ''; c.ctrl = c.owner; c.sick = false; }
function detachAll(s, iid) { for (const c of Object.values(s.cards)) if (c.att === iid) c.att = null; }
function reid(s, c) { // new identity, so a card can't be tracked through a shuffle
  const old = c.iid; delete s.cards[old]; c.iid = uid(); c.seen = []; s.cards[c.iid] = c; return c.iid;
}
function shuffleLib(s, p) { p.zones.library = shuffleArr(p.zones.library.map(id => reid(s, s.cards[id]))); }

export function numericPT(s, c) {
  if (c.pt) return { p: c.pt[0], t: c.pt[1] }; // the rules engine already worked it out
  const f = faceOf(s, c); const k = c.counters || {};
  const add = (k['+1/+1'] || 0) - (k['-1/-1'] || 0);
  const base = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : 0; };
  const b = s.cards && s.settings?.guide !== false ? boosts(s, c) : { p: 0, t: 0 };
  if (c.down) return { p: 2 + add + b.p, t: 2 + add + b.t };
  if (f?.p == null) return null;
  const x = s.cards && s.settings?.guide !== false ? star(s, c) : null; /* a printed star, when the card's own words can be counted */
  return { p: (x?.p ?? base(f.p)) + add + b.p + (k.power || 0), t: (x?.t ?? base(f.t)) + add + b.t + (k.toughness || 0) };
}

// What just happened, for the abilities that watch for it. Read and cleared at the end of every action.
let news = [];
function moveTo(s, c, zone, o = {}) {
  const from = c.zone, wasCtrl = c.ctrl;
  if (from === 'battlefield' && zone !== 'battlefield') news.push({ k: 'leave', to: zone, pid: c.ctrl, c: { ...c, counters: { ...c.counters } } });
  pull(s, c);
  s.combat = s.combat.filter(a => a.iid !== c.iid).map(a => ({ ...a, blocks: a.blocks.filter(b => b !== c.iid) }));
  if (from === 'battlefield' && zone !== 'battlefield') detachAll(s, c.iid);
  if (c.token && zone !== 'battlefield' && zone !== 'stack') { delete s.cards[c.iid]; return { from, wasCtrl, gone: true }; }
  if (zone !== 'battlefield' && zone !== 'stack') resetCard(c);
  c.zone = zone;
  if (zone === 'stack') { s.stack.push(c.iid); return { from, wasCtrl }; }
  if (zone === 'battlefield') {
    c.ctrl = o.ctrl && s.players[o.ctrl] ? o.ctrl : (from === 'battlefield' ? c.ctrl : c.ctrl || c.owner);
    c.x = clamp(Number(o.x ?? 0.5), 0.02, 0.98); c.y = clamp(Number(o.y ?? 0.5), 0.04, 0.96); c.z = ++s.z;
    if (o.down) c.down = true;
    if (o.tapped) c.tapped = true;
    if (from !== 'battlefield') c.sick = /Creature/.test(typeOf(s, c));
    s.players[c.ctrl].zones.battlefield.push(c.iid); if (from !== 'battlefield') news.push({ k: 'enter', pid: c.ctrl, c });
  } else {
    const l = s.players[c.owner].zones[zone];
    if (zone === 'library') { c.seen = o.pos === 'bottom' || o.pos === 'top' ? c.seen : []; }
    if (o.pos === 'top') l.unshift(c.iid); else if (o.pos === 'bottom') l.push(c.iid);
    else if (Number.isInteger(o.pos)) l.splice(clamp(o.pos, 0, l.length), 0, c.iid);
    else if (zone === 'library') l.unshift(c.iid); else l.push(c.iid);
  }
  return { from, wasCtrl };
}

// How a permanent comes in, by its own text and by everyone's cards: tapped, with counters on it, or after a question for its controller.
function comeIn(s, c, how) {
  const p = s.players[c.ctrl]; if (how.tapped) c.tapped = true; for (const [k, n] of Object.entries(how.put)) c.counters[k] = (c.counters[k] || 0) + n;
  if (how.ask && p) (p.todo ||= []).push({ id: uid(6), src: c.iid, def: c.def, face: c.face, name: nameOf(s, c), enters: true, tapped: how.tapped, life: how.ask.life, text: tell(s, c, how.ask.text) });
}
const wayIn = (s, c, xv) => { recount(s); return arrival(s, c.ctrl, c, xv); };

function drawN(s, p, n, ev, step) {
  const got = [];
  for (let i = 0; i < n; i++) {
    const id = p.zones.library[0]; if (!id) { log(s, 'tried to draw from an empty library', p.id); break; }
    moveTo(s, s.cards[id], 'hand'); got.push(id);
  }
  if (got.length) { ev.push({ e: 'draw', pid: p.id, iids: got }); news.push({ k: 'draw', pid: p.id, n: got.length, from: p.drew || 0, to: (p.drew || 0) + got.length, step }); p.drew = (p.drew || 0) + got.length; }
  return got.length;
}

function setLife(s, p, d, ev, src) {
  if (!d) return;
  p.life = clamp(p.life + d, -HUGE, HUGE); news.push({ k: d > 0 ? 'gain' : 'lose', pid: p.id, d });
  ev.push({ e: 'life', pid: p.id, d, src });
}
// 21 or more combat damage from the same commander knocks a player out, whatever their life total. Each commander is counted on its own.
function lethalFrom(s, p) { const hit = Object.entries(p.cmdDmg).find(([, n]) => n >= s.settings.cmdLethal); return hit ? `took ${hit[1]} commander damage from ${s.cards[hit[0]] ? nameOf(s, s.cards[hit[0]]) : 'one commander'}` : null; }
function checkOut(s, ev) {
  for (const id of alive(s)) {
    const p = s.players[id];
    const why = p.life <= 0 ? 'ran out of life' : p.poison >= 10 ? 'was poisoned out' : lethalFrom(s, p);
    if (why) ev.push({ e: 'danger', pid: id, why });
  }
}
function knockOut(s, p, why, ev) {
  if (p.out) return;
  p.out = true; log(s, why, p.id); ev.push({ e: 'out', pid: p.id });
  p.todo = []; p.peek = null; p.pool = []; for (const i of [...s.stack]) { const c = s.cards[i]; if (c.cast.by !== p.id) continue; if (c.ability) { s.stack.splice(s.stack.indexOf(i), 1); delete s.cards[i]; } else moveTo(s, c, 'exile'); } // what they had on the stack leaves with them
  s.combat = s.combat.filter(a => a.pid !== p.id && a.target !== p.id);
  const left = alive(s);
  if (s.monarch === p.id) s.monarch = left.includes(s.turn.active) ? s.turn.active : left[0] || null;
  if (left.length === 1 && s.order.length > 1) {
    s.winner = left[0]; s.status = 'ended'; log(s, 'wins the game!', left[0], 'win'); ev.push({ e: 'win', pid: left[0] });
    s.first = null;
  } else if (!s.turn.n) { p.keep = true; if (!s.first) begin(s, ev); } else if (s.turn.active === p.id && left.length) nextTurn(s, ev);
}
function beginTurn(s, id, ev) {
  const p = s.players[id];
  s.turn = { n: s.turn.n + 1, active: id, phase: 0 }; s.combat = []; for (const q of Object.values(s.players)) Object.assign(q, { lands: 0, casts: 0, drew: 0, pool: [] });
  ev.push({ e: 'turn', pid: id, n: s.turn.n }); log(s, `begins turn ${s.turn.n}`, id, 'turn');
  for (const i of p.zones.battlefield) s.cards[i].sick = false;
  for (const c of Object.values(s.cards)) if (c.zone === 'battlefield') c.dmg = 0;
  if (s.settings.autoUntap) untapAll(s, p, ev);
  if (s.settings.autoDraw) s.turn.go = true; // the rest of the turn's beginning runs in flow()
}
const STEP = ['untap', 'upkeep', 'draw', 'main', 'combat', 'main2', 'end'];
function enter(s, i, ev) { s.turn.phase = i; if (i !== 4) s.combat = []; for (const q of Object.values(s.players)) q.pool = []; ev.push({ e: 'phase', i, pid: s.turn.active }); news.push({ k: 'step', step: STEP[i], pid: s.turn.active }); }
// Walks the turn forward by itself, stopping wherever something is waiting on the stack or on a player.
function flow(s, ev) {
  for (let g = 0; g < 8 && s.status === 'playing' && s.turn.n; g++) {
    settle(s, ev); const t = s.turn, p = s.players[t.active]; if (s.stack.length || !t.go && !t.ending || p.peek || p.todo?.length) return;
    if (t.ending) { nextTurn(s, ev); continue; }
    if (t.phase === 0) enter(s, 1, ev); else if (t.phase === 1) { enter(s, 2, ev); if (t.n > 1 || s.order.filter(i => !s.players[i].dummy).length !== 2) drawN(s, p, 1, ev, true); } else { t.go = false; if (t.phase === 2) enter(s, 3, ev); }
  }
}
// Puts triggered abilities on the stack and clears away what can't stay in play, until nothing new happens.
function settle(s, ev) {
  if (s.settings.guide === false || s.status !== 'playing' || !s.turn.n) { news = []; return; }
  for (let g = 0; g < 6; g++) { tidyUp(s, ev); if (!news.length) return; const n = news; news = []; for (const t of triggers(s, n)) { const iid = toStack(s, t.by, { ...t, trigger: true }); ev.push({ e: 'trigger', iid, src: t.src, pid: t.by }); log(s, `${t.name} triggers: ${str(t.text, 260)}`, t.by, 'cast'); } }
}
// A planeswalker comes in with the loyalty it has printed, a token or a copy as well.
function loyal(s, c) { const n = parseInt(faceOf(s, c)?.loy, 10); if (n) c.counters.loyalty = n; }
function toStack(s, by, { src, def, face = 0, name, text, does, about, trigger, x }) { const c = { iid: uid(), def, owner: by, ctrl: by, zone: 'stack', token: true, ability: true, trigger: !!trigger, src, name, text: lines(text, 900), does: lines(does, 900), about, commander: false, x: 0, y: 0, z: 0 }; resetCard(c); c.face = face; c.cast = { by, holds: [], xv: x }; s.cards[c.iid] = c; s.stack.push(c.iid); return c.iid; }
function bury(s, c, ev, why, how = 'destroy') { const from = { x: c.x, y: c.y, ctrl: c.ctrl, zone: c.zone, owner: c.owner }, type = typeOf(s, c), nm = nameOf(s, c), pid = c.ctrl, r = moveTo(s, c, 'graveyard'); ev.push({ e: 'move', iid: c.iid, how, from, to: 'graveyard', gone: r.gone, pid, type, late: true }); if (why) log(s, `${nm} ${why}`, pid, 'combat'); }
function tidyUp(s, ev) {
  recount(s); // what counts creatures, lands or life counts them again
  for (const c of Object.values(s.cards)) {
    if (c.zone !== 'battlefield' || c.down) continue; const T = typeOf(s, c), pt = /Creature/.test(T) ? numericPT(s, c) : null, base = parseInt(faceOf(s, c)?.t, 10);
    if (pt && base > 0 && pt.t <= 0) bury(s, c, ev, 'has no toughness left, so it dies', 'none'); else if (pt && c.dmg > 0 && pt.t > 0 && c.dmg >= pt.t && !hasKw(s, c, 'Indestructible')) bury(s, c, ev, 'takes lethal damage and dies');
    else if (/Planeswalker/.test(T) && parseInt(faceOf(s, c)?.loy, 10) > 0 && !(c.counters.loyalty > 0)) bury(s, c, ev, 'has no loyalty left', 'none'); else if (/Aura/.test(T) && c.bound && !s.cards[c.att]) bury(s, c, ev, 'has nothing to enchant, so it goes to the graveyard', 'none');
  }
  for (const id of alive(s)) { const by = {}, p = s.players[id]; for (const i of p.zones.battlefield) { const c = s.cards[i]; if (!c.down && /Legendary/.test(typeOf(s, c))) (by[nameOf(s, c)] ||= []).push(i); } for (const [name, l] of Object.entries(by)) if (l.length > 1 && !p.todo.some(t => t.legend && t.name === name)) p.todo.push({ id: uid(6), name, legend: true, text: `You can only keep one legendary ${name}. Choose which one stays.` }); p.todo = p.todo.filter(t => !t.legend || by[t.name]?.length > 1); }
}
function payFor(s, p, r, ev) {
  if (!r.ok) return; p.pool = p.pool.filter((_, i) => !r.pool.includes(i)); const taps = r.tap.filter(i => !r.sac.includes(i)); taps.forEach(i => { s.cards[i].tapped = true; }); if (taps.length) ev.push({ e: 'tap', iids: taps, pid: p.id, mana: true });
  for (const i of r.sac) { const c = s.cards[i]; news.push({ k: 'sac', pid: p.id, c: { ...c } }); bury(s, c, ev, null, 'sacrifice'); } if (r.over.length) p.pool.push(...r.over); if (r.life) setLife(s, p, -r.life, ev);
}
// An instant or sorcery's instructions, without reminders, keywords and the parts that matter only while casting.
const spellText = t => String(t || '').replace(/\([^)]*\)/g, '').split('\n').map(l => l.trim()).filter(l => l && !/^(?:[A-Z][\w ]+ (?:\{|—\{)|(?:As an additional cost|This spell (?:costs|can)|You may cast|Cast this|If this spell was))/.test(l) && !/^[A-Z][a-z]+(?: [a-z]+)?(?:, [a-z ]+)*$/.test(l)).join('\n');
// Carries out a text the table fully understands. Anything else becomes a reminder for its controller.
function carryOut(s, p, o, ev) {
  recount(s); const def = s.defs[o.def], src = s.cards[o.src], text = countX(s, p.id, src, o.does, o.xv), self = src?.zone === 'battlefield' ? src.iid : null, acts = effects(text, def, s.defs, self);
  if (acts) { for (const a of acts) { const x = { ...a, src: o.src }; if (x.n === 0 || x.d === 0) continue; if (x.iids === 'creatures') x.iids = p.zones.battlefield.filter(i => /Creature/.test(typeOf(s, s.cards[i]))); if (x.iids && !x.iids.filter(Boolean).length) continue; A[x.a](s, p, x, ev); } return; }
  // A hundred of the same reminder is one reminder that says how many.
  const say = !p.out && tell(s, src || { def: o.def, face: o.face }, text), twin = say && p.todo?.find(t => t.text === say && t.def === o.def && t.src === self && !t.cost && !t.legend); if (twin) { twin.n = (twin.n || 1) + 1; return; }
  if (!p.out) (p.todo ||= []).push({ id: uid(6), src: self, def: o.def, face: o.face || 0, name: o.name, text: say });
}
// A counterspell reaches the spell it was aimed at. If that one is gone, or can't be countered, nothing else is hit instead.
function stopSpell(s, c, by, aim, f, o, ev) {
  recount(s); const p = s.players[by], q = s.cards[aim], no = counters(s, by, c, f), after = () => { if (no?.rest) carryOut(s, p, { ...o, does: no.rest }, ev); };
  if (!no?.sure) return carryOut(s, p, { ...o, does: spellText(f.text) }, ev);
  if (!q || q.zone !== 'stack' || no.sure && !no.list.includes(q)) return log(s, `${f.name} has nothing left to counter, so it does nothing`, by, 'cast');
  const nm = q.ability ? `${q.name}’s ability` : nameOf(s, q); if (stubborn(s, q)) { log(s, `${nm} can’t be countered`, by, 'cast'); return after(); }
  const x = o.xv ?? 0, toll = no.unless?.replace(/\{X\}/, `{${x}}`), foe = s.players[q.cast.by];
  if (toll && foe && !foe.out && pay(s, foe.id, toll).ok) { (foe.todo ||= []).unshift({ id: uid(6), src: null, def: c.def, face: 0, name: f.name, saves: q.iid, toll, by, what: nm, exile: no.exile, text: `Pay ${toll}, or ${f.name} counters ${nm}.` }); return after(); }
  A.counterSpell(s, p, { iid: q.iid, to: no.exile ? 'exile' : undefined }, ev); after();
}
function untapAll(s, p, ev) {
  const ids = p.zones.battlefield.filter(i => s.cards[i].tapped);
  ids.forEach(i => { s.cards[i].tapped = false; });
  if (ids.length) ev.push({ e: 'untap', iids: ids, pid: p.id });
}
function nextTurn(s, ev) {
  const i = s.order.indexOf(s.turn.active);
  for (let k = 1; k <= s.order.length; k++) {
    const id = s.order[(i + k) % s.order.length];
    if (!s.players[id].out && !s.players[id].dummy) return beginTurn(s, id, ev);
  }
}
// A card covers about .165 of a mat's width and .32 of its depth.
const slotRow = type => (/Creature/.test(type) ? 0.17 : /Land/.test(type) ? 0.815 : 0.5);
// Finds an open spot in the row this kind of card belongs to.
export function autoSpot(s, pid, type, def, lot) {
  const y = slotRow(type), list = s.players[pid].zones.battlefield.map(i => s.cards[i]).filter(c => !c.att);
  if (/Basic Land|Token/.test(type) && !lot) {
    const same = list.filter(c => c.def === def); const last = same[same.length - 1];
    if (last && same.length % 5) return { x: clamp(last.x + 0.022, 0.05, 0.8), y: clamp(last.y + 0.01, 0.06, 0.94) };
  }
  // Side by side first, then in the gaps between, a little nearer to the player so the names behind stay in sight.
  for (const [half, dy, near] of [[0, 0, 0.15], [0.0825, 0.05, 0.07], [0.041, 0.1, 0.035], [0.1235, 0.1, 0.035]]) for (const k of [0, 1, -1, 2, -2]) {
    const x = 0.415 + half + k * 0.165; if (x > 0.75) continue;
    if (!list.some(c => Math.abs(c.x - x) < near && Math.abs(c.y - (y + dy)) < (half ? 0.045 : 0.16))) return { x, y: y + dy };
  }
  return { x: 0.09 + rnd() * 0.66, y: y + rnd() * 0.1 };
}

function setupDecks(s) {
  s.cards = {}; s.stack = []; s.combat = []; s.z = 1; s.monarch = s.initiative = s.day = s.winner = null; s.arrows = [];
  const defs = {};
  for (const id of s.order) {
    const p = s.players[id];
    Object.assign(p, { life: s.settings.life, poison: 0, energy: 0, experience: 0, rad: 0, cmdDmg: {}, tax: {}, out: false, peek: null, keep: false, mulls: 0, lands: 0, casts: 0, drew: 0, pool: [], todo: [], zones: Object.fromEntries(LISTS.map(z => [z, []])) });
    if (!p.deck) continue;
    const put = (def, commander) => {
      defs[def.id] = def;
      const c = { iid: uid(), def: def.id, owner: id, ctrl: id, zone: 'library', x: 0, y: 0, z: 0, commander };
      resetCard(c); s.cards[c.iid] = c;
      if (commander) { c.zone = 'command'; p.zones.command.push(c.iid); p.tax[c.iid] = 0; } else p.zones.library.push(c.iid);
    };
    for (const e of p.deck.cards) for (let i = 0; i < e.q; i++) put(e.def, e.commander);
    for (const t of p.deck.tokens) defs[t.id] = t;
    shuffleLib(s, p);
  }
  s.defs = defs;
}

// ---- actions --------------------------------------------------------------
const VERB = { destroy: 'destroys', sacrifice: 'sacrifices', exile: 'exiles', bounce: 'returns', discard: 'discards', mill: 'mills', move: 'moves', tuck: 'tucks', reanimate: 'returns to the battlefield', play: 'plays' };
const WHERE = { library: 'library', hand: 'hand', graveyard: 'graveyard', exile: 'exile', command: 'command zone', battlefield: 'battlefield', stack: 'stack' };

const A = {
  profile(s, p, a) {
    if (a.name != null) p.name = str(a.name, 24) || p.name;
    if (a.color && /^#[0-9a-f]{6}$/i.test(a.color)) p.color = a.color;
    if (a.sleeve && sleeveOk(a.sleeve)) p.sleeve = a.sleeve; if (a.shell != null && shellOk(a.shell)) p.shell = a.shell; if (a.face != null) p.face = FACE(a.face) ?? p.face;
    if (a.die) p.die = cleanDie(a.die, IMG) || p.die;
    if (a.mat) p.mat = a.mat.url && IMG(a.mat.url) ? { url: a.mat.url, ...(a.mat.by && { by: str(a.mat.by, 80), name: str(a.mat.name, 120) }) } : { id: str(a.mat.id, 30) };
  },
  setDeck(s, p, a) {
    if (s.status === 'playing') return 'Finish this game before changing decks.';
    const d = cleanDeck(a.deck); if (!d || !d.size) return 'That deck has no cards.';
    p.deck = d; p.ready = false; log(s, `picked the deck “${d.name}”`, p.id);
  },
  ready(s, p, a) { if (!p.deck) return 'Pick a deck first.'; p.ready = !!a.v; },
  settings(s, p, a) {
    if (s.host !== p.id) return 'Only the host can change table settings.';
    if (a.life != null) s.settings.life = int(a.life, 1, 999, 40);
    // A game moves ranks only when somebody makes it a ranked one. Then everybody else says they're ready again, knowing that.
    if (a.ranked === true && !s.settings.ranked && s.status === 'lobby') { for (const i of s.order) if (i !== p.id && !s.players[i].bot) s.players[i].ready = false; log(s, 'made this a ranked game', p.id); }
    for (const k of ['autoUntap', 'autoDraw', 'openTable', 'rules', 'guide', 'ranked', 'tally']) if (a[k] != null) s.settings[k] = !!a[k]; if (a.pace != null) s.settings.pace = paceOf(a.pace);
    if (a.table != null) { s.settings.table = board(a.table); if (s.settings.table === 'own') delete s.settings.table; if (s.status !== 'lobby') retable(s.settings, rnd); }
    if (a.arena != null) { s.settings.arena = choice(a.arena); if (s.status !== 'lobby') { const top = s.settings.top; travel(s.settings, rnd); if (s.settings.table === 'any' && top) s.settings.top = top; } }
  },
  // The host names the computer players and hands them their decks.
  editBot(s, p, a) {
    const b = s.players[a.pid]; if (s.host !== p.id) return 'Only the host can change a computer player.'; if (!b?.bot) return 'That seat isn’t a computer player.'; if (s.status !== 'lobby') return 'Computer players can be changed between games.';
    const n = a.name != null && str(a.name, 24), d = a.deck && cleanDeck(a.deck); if (n && Object.values(s.players).some(q => q !== b && q.name.toLowerCase() === n.toLowerCase())) return `Someone at the table is already called ${n}.`; if (a.deck && !d?.size) return 'That deck has no cards.';
    if (n) b.name = n; if (d) { b.deck = d; log(s, `picked the deck “${d.name}”`, b.id); } b.ready = !!b.deck;
  },
  kick(s, p, a) {
    if (s.host !== p.id || a.pid === p.id) return 'Only the host can do that.';
    if (s.status !== 'lobby') return 'You can only remove players before the game starts.';
    removePlayer(s, a.pid);
  },
  start(s, p, a, ev) {
    if (s.host !== p.id) return 'Only the host can start the game.';
    if (s.order.some(i => !s.players[i].deck && !s.players[i].dummy)) return 'Everyone needs a deck first.';
    setupDecks(s); if (!s.solo?.n) travel(s.settings, rnd); s.status = 'playing'; s.startedAt = Date.now(); shuffleArr(s.order).sort((a, b) => !!s.players[a].dummy - !!s.players[b].dummy);
    s.turn = { n: 0, active: s.order[0], phase: 0 };
    ev.push({ e: 'start', order: [...s.order] });
    if (a.roll && s.order.filter(i => !s.players[i].dummy).length > 1) openRolls(s, null, Date.now(), rnd); else deal(s, ev);
  },
  // The roll for the first turn: your screen shows the tray, and you throw.
  tray(s, p) { atTray(s, p.id); },
  throw(s, p, a, ev) { const no = throwDie(s, p.id, a.v, ev, Date.now(), rnd); if (!no) log(s, `rolls ${ev.at(-1).r} for the first turn`, p.id, 'roll'); return no; },
  toLobby(s, p) {
    if (s.host !== p.id) return 'Only the host can do that.';
    s.status = 'lobby'; s.first = null; delete s.next; s.cards = {}; s.stack = []; s.combat = []; s.winner = null;
    for (const q of Object.values(s.players)) { q.ready = q.bot; q.out = false; q.peek = null; q.zones = Object.fromEntries(LISTS.map(z => [z, []])); }
  },
  mulligan(s, p, a, ev) {
    if (p.keep) return 'You already kept this hand.';
    for (const id of [...p.zones.hand]) moveTo(s, s.cards[id], 'library');
    shuffleLib(s, p); p.mulls++; ev.push({ e: 'shuffle', pid: p.id }); drawN(s, p, 7, ev);
    log(s, `takes a mulligan (${p.mulls})`, p.id);
  },
  keep(s, p, a, ev) {
    if (p.keep) return;
    const need = Math.max(0, p.mulls - gift(s)), ids = [...new Set(a.bottom || [])].filter(i => p.zones.hand.includes(i));
    if (ids.length !== need) return `Choose ${need} card${need === 1 ? '' : 's'} to put on the bottom.`;
    ids.forEach(i => moveTo(s, s.cards[i], 'library', { pos: 'bottom' }));
    p.keep = true; log(s, `keeps ${p.zones.hand.length} cards`, p.id);
    if (s.turn.n === 0) begin(s, ev);
  },
  draw(s, p, a, ev) { const n = drawN(s, p, int(a.n, 1, 60, 1), ev); if (n) log(s, `draws ${n === 1 ? 'a card' : n + ' cards'}`, p.id); },
  drawEach(s, p, a, ev) { const n = int(a.n, 1, 20, 1); for (const id of alive(s)) if (!(a.others && id === p.id)) drawN(s, s.players[id], n, ev); log(s, `makes ${a.others ? 'each opponent' : 'everyone'} draw ${n}`, p.id); },
  shuffle(s, p, a, ev) { shuffleLib(s, p); p.peek = null; ev.push({ e: 'shuffle', pid: p.id }); log(s, 'shuffles their library', p.id); },
  mill(s, p, a, ev) {
    const t = s.players[a.pid] || p, n = int(a.n, 1, 100, 1), iids = [];
    for (let i = 0; i < n && t.zones.library.length; i++) { const id = t.zones.library[0]; moveTo(s, s.cards[id], a.to === 'exile' ? 'exile' : 'graveyard'); iids.push(id); }
    ev.push({ e: 'mill', pid: t.id, iids, to: a.to === 'exile' ? 'exile' : 'graveyard' }); log(s, `mills ${iids.length} from ${t === p ? 'their own' : t.name + '’s'} library`, p.id);
  },
  move(s, p, a, ev) {
    const how = VERB[a.how] ? a.how : 'move', groups = {}; let at = 0;
    for (const iid of [...new Set(a.iids || [])].slice(0, MOST)) {
      const c = s.cards[iid]; if (!c || !ZONES.includes(a.to) || !mayTouch(s, p, c)) continue;
      const nm = PRIVATE.has(c.zone) && PRIVATE.has(a.to) ? null : a.down ? 'a face-down card' : nameOf(s, c);
      const was = c.zone, f = c.zone, snap = { x: c.x, y: c.y, ctrl: c.ctrl, zone: c.zone, owner: c.owner };
      const type = typeOf(s, c); let o = { ...a };
      if (a.to === 'battlefield' && a.x == null) Object.assign(o, autoSpot(s, c.zone === 'battlefield' ? (a.ctrl || c.ctrl) : (a.ctrl || (how === 'reanimate' ? p.id : c.owner)), type, c.def));
      if (a.to === 'battlefield' && a.x != null && a.iids.length > 1) { const k = at++ % 6; o.x = Number(a.x) + k * .022; o.y = Number(a.y) + k * .01; }
      if (a.to === 'battlefield' && f !== 'battlefield' && !a.ctrl && how === 'reanimate') o.ctrl = p.id;
      const wasDown = c.down; if (how === 'sacrifice' && f === 'battlefield' || how === 'discard' && f === 'hand') news.push({ k: how === 'discard' ? 'discard' : 'sac', pid: p.id, c: { ...c } });
      const r = moveTo(s, c, a.to, o); if (a.to === 'battlefield' && f !== 'battlefield' && s.turn.n && s.settings.guide !== false && !a.tapped) comeIn(s, c, wayIn(s, c)); if (a.mix && a.to === 'library') { shuffleLib(s, s.players[c.owner]); ev.push({ e: 'shuffle', pid: c.owner }); }
      if (f === 'battlefield' && a.to === 'battlefield' && !a.how) { ev.push({ e: 'slide', iid }); if (snap.ctrl !== c.ctrl) log(s, `gives ${nm} to ${s.players[c.ctrl].name}`, p.id); continue; }
      if (a.to === 'battlefield' && /Land/.test(type) && f === 'hand') p.lands++;
      ev.push({ e: 'move', iid, how, from: snap, to: a.to, gone: r.gone, pid: p.id, ...(PRIVATE.has(f) && PRIVATE.has(a.to) || wasDown ? {} : { type }), pos: a.pos });
      const k = `${was}>${a.to}`; (groups[k] ||= { was, names: [] }).names.push(nm || 'a card');
      if (wasDown) s.cards[iid] && (s.cards[iid].down = false);
    }
    for (const g of Object.values(groups)) {
      const n = g.names.length, what = n > 3 ? `${n} cards` : g.names.join(', ');
      log(s, a.to === 'battlefield' && g.was === 'hand' ? `plays ${what}` : `${VERB[how]} ${what}${how === 'move' || how === 'bounce' || how === 'tuck' ? ` ${how === 'move' ? `from ${WHERE[g.was]} ` : ''}to ${WHERE[a.to]}` : ''}`, p.id);
    }
  },
  cast(s, p, a, ev) {
    const c = s.cards[a.iid]; if (!c || !mayTouch(s, p, c) || c.zone === 'battlefield' || c.zone === 'stack') return 'You can’t cast that.';
    const from = c.zone; if (s.settings.guide !== false && !a.free && (from === 'hand' || from === 'command')) { const q = price4(s, p.id, c, a); payFor(s, p, pay(s, p.id, q.cost, q), ev); } pull(s, c); c.zone = 'stack'; c.ctrl = p.id; c.face = int(a.face, 0, 1, 0); if (!s.defs[c.def].faces[c.face]) c.face = 0;
    const no = s.settings.guide !== false && !a.down && counters(s, p.id, c, faceOf(s, c)), aim = no?.sure && (no.list.find(q => q.iid === a.aim) || (no.list.length === 1 ? no.list[0] : null));
    c.cast = { by: p.id, x: a.at?.x, y: a.at?.y, holds: [], down: !!a.down, xv: a.x ? int(a.x, 0, 99) : undefined, aim: aim?.iid }; for (const i of s.stack) { const h = s.cards[i].cast.holds; if (h.includes(p.id)) h.splice(h.indexOf(p.id), 1); } /* this was the answer they were waiting to give */ c.down = !!a.down; s.stack.push(c.iid);
    if (from === 'command') p.tax[c.iid] = (p.tax[c.iid] || 0) + 1; p.casts = (p.casts || 0) + 1; news.push({ k: 'cast', pid: p.id, c, nth: p.casts });
    ev.push({ e: 'cast', iid: c.iid, pid: p.id, from, commander: !!c.commander });
    log(s, `casts ${nameOf(s, c)}${from !== 'hand' ? ` from ${WHERE[from]}` : ''}${from === 'command' && p.tax[c.iid] > 1 ? ` (tax was ${(p.tax[c.iid] - 1) * 2})` : ''}${aim ? `, aimed at ${aim.ability ? `${aim.name}’s ability` : nameOf(s, aim)}` : ''}`, p.id, 'cast');
  },
  hold(s, p, a, ev) {
    const c = s.cards[a.iid]; if (!c || c.zone !== 'stack') return;
    const h = c.cast.holds, i = h.indexOf(p.id); if (i < 0) { h.push(p.id); log(s, `wants to respond to ${nameOf(s, c)}`, p.id); ev.push({ e: 'hold', pid: p.id, iid: c.iid }); } else h.splice(i, 1);
  },
  resolve(s, p, a, ev) {
    const c = s.cards[a.iid]; if (!c || c.zone !== 'stack') return;
    if (a.auto && c.cast.holds.length) return; if (s.settings.guide !== false && s.stack.at(-1) !== c.iid && !a.force) return 'The newest thing on the stack resolves first.'; const owes = !a.force && s.order.find(i => !s.players[i].out && s.players[i].todo?.some(t => t.saves === c.iid)); if (owes) return `${s.players[owes].name} decides first whether to pay for ${nameOf(s, c)}.`;
    if (c.ability) { s.stack.splice(s.stack.indexOf(c.iid), 1); delete s.cards[c.iid]; ev.push({ e: 'done', iid: c.iid, src: c.src, pid: c.cast.by, ok: true }); carryOut(s, s.players[c.cast.by], { ...c, xv: c.cast.xv }, ev);
      // The same trigger many times over: all of them go at once, unless someone wants to respond.
      const t = a.all && s.cards[s.stack.at(-1)]; if (t?.ability && t.def === c.def && t.text === c.text && t.src === c.src && t.cast.by === c.cast.by && !t.cast.holds.length && !s.players[t.cast.by].peek) A.resolve(s, p, { ...a, iid: t.iid }, ev); return; }
    const xv = c.cast.xv, aim = c.cast.aim;
    const t = typeOf(s, c), by = c.cast.by, perm = c.down || !/Instant|Sorcery/.test(t);
    if (perm) {
      const spot = c.cast.x != null ? c.cast : autoSpot(s, by, t, c.def), face = c.face, down = c.down;
      moveTo(s, c, 'battlefield', { ctrl: by, x: spot.x, y: spot.y }); c.face = face; c.down = down;
      loyal(s, c);
    } else { const face = c.face; if (c.token) delete s.cards[c.iid], s.stack.splice(s.stack.indexOf(c.iid), 1); else moveTo(s, c, 'graveyard'); c.face = c.token ? face : 0; }
    delete c.cast; ev.push({ e: 'resolve', iid: c.iid, def: c.def, face: c.face, pid: by, perm, type: t, commander: !!c.commander });
    if (s.settings.guide === false) return; const f0 = s.defs[c.def].faces[perm ? c.face : 0]; if (!perm) { const o = { def: c.def, face: 0, src: null, name: f0.name, xv }; if (!aim) return carryOut(s, s.players[by], { ...o, does: spellText(f0.text) }, ev); return stopSpell(s, c, by, aim, f0, o, ev); } else if (/Aura/.test(t) && !c.down) s.players[by].todo.push({ id: uid(6), src: c.iid, def: c.def, face: c.face, name: f0.name, attach: true, text: (f0.text || '').split('\n')[0] });
    comeIn(s, c, wayIn(s, c, xv));
  },
  counterSpell(s, p, a, ev) {
    const c = s.cards[a.iid]; if (!c || c.zone !== 'stack') return; if (s.settings.guide !== false && !a.force && stubborn(s, c)) return `${nameOf(s, c)} can’t be countered.`;
    for (const q of Object.values(s.players)) q.todo = (q.todo || []).filter(t => t.saves !== c.iid); const nm = c.ability ? `${c.name}’s ability` : nameOf(s, c); if (c.ability) { s.stack.splice(s.stack.indexOf(c.iid), 1); delete s.cards[c.iid]; } else moveTo(s, c, a.to === 'exile' ? 'exile' : 'graveyard'); delete c.cast;
    ev.push({ e: 'countered', iid: c.iid, pid: p.id }); log(s, `counters ${nm}`, p.id, 'cast');
  },
  tap(s, p, a, ev) {
    const ids = (a.iids || []).filter(i => s.cards[i]?.zone === 'battlefield' && mayTouch(s, p, s.cards[i])); if (!ids.length) return;
    const v = a.v ?? !s.cards[ids[0]].tapped; ids.forEach(i => { const c = s.cards[i]; if (s.settings.guide !== false && v !== c.tapped) { const m = c.ctrl === p.id && makesMana(s, c); if (!v) p.pool = (p.pool || []).filter(u => u.iid !== i); else if (m) (p.pool ||= []).push(...Array.from({ length: m.n }, () => ({ c: m.c, iid: i }))); } c.tapped = v; });
    ev.push({ e: v ? 'tap' : 'untap', iids: ids, pid: p.id });
  },
  untapAll(s, p, a, ev) { untapAll(s, p, ev); },
  life(s, p, a, ev) {
    const t = s.players[a.pid] || p, d = int(a.d, -HUGE, HUGE); setLife(s, t, d, ev, a.src); checkOut(s, ev);
    log(s, `${t === p ? '' : `sets ${t.name}: `}${d >= 0 ? 'gains' : 'loses'} ${exact(Math.abs(d))} life (${exact(t.life)})`, p.id);
  },
  lifeEach(s, p, a, ev) {
    const d = int(a.d, -HUGE, HUGE); let hit = 0;
    for (const id of alive(s)) if (id !== p.id || a.all) { setLife(s, s.players[id], d, ev, a.src); hit++; }
    if (a.self) setLife(s, p, a.self === 'sum' ? Math.abs(d) * hit : int(a.self, -HUGE, HUGE), ev, a.src);
    checkOut(s, ev); log(s, `${d < 0 ? 'drains' : 'grants'} ${Math.abs(d)} life ${d < 0 ? 'from' : 'to'} ${a.all ? 'everyone' : 'each opponent'}`, p.id);
  },
  pcounter(s, p, a, ev) {
    const t = s.players[a.pid] || p; if (!['poison', 'energy', 'experience', 'rad'].includes(a.kind)) return;
    const d = int(a.d, -HUGE, HUGE); t[a.kind] = clamp(t[a.kind] + d, 0, HUGE); ev.push({ e: 'pcounter', pid: t.id, kind: a.kind, d }); checkOut(s, ev);
    log(s, `${t === p ? '' : t.name + ': '}${a.kind} ${exact(t[a.kind])}`, p.id);
  },
  cmdDmg(s, p, a, ev) {
    const c = s.cards[a.iid], t = s.players[a.pid]; if (!c?.commander || !t) return;
    const was = t.cmdDmg[c.iid] || 0, now = clamp(was + int(a.d, -HUGE, HUGE), 0, HUGE); if (now === was) return; t.cmdDmg[c.iid] = now; setLife(s, t, was - now, ev, c.iid); checkOut(s, ev);
    log(s, `${nameOf(s, c)} has dealt ${now} of ${s.settings.cmdLethal} commander damage to ${t.name}`, p.id);
  },
  tax(s, p, a) { const c = s.cards[a.iid]; if (c?.commander && c.owner === p.id) p.tax[c.iid] = Math.max(0, (p.tax[c.iid] || 0) + int(a.d, -20, 20)); },
  counter(s, p, a, ev) {
    const kind = str(a.kind, 18) || 'counter', d = int(a.d, -HUGE, HUGE, 1), ids = [], from = s.cards[a.src] || { iid: '-' };
    // "Each artifact creature you control": every one that fits gets them once. Nothing is chosen.
    for (const i of typeof a.each === 'string' ? (pick(s, p.id, from, a.each.slice(0, 120)) || []).map(c => c.iid) : a.iids || []) { const c = s.cards[i]; if (c?.zone !== 'battlefield' || !mayTouch(s, p, c)) continue; const v = clamp((c.counters[kind] || 0) + d, 0, HUGE); if (v) c.counters[kind] = v; else delete c.counters[kind]; ids.push(i); }
    if (ids.length) { ev.push({ e: 'counter', iids: ids, kind, d, pid: p.id }); log(s, `${d > 0 ? 'adds' : 'removes'} ${exact(Math.abs(d))} ${kind} on ${ids.length > 2 ? ids.length + ' permanents' : ids.map(i => nameOf(s, s.cards[i])).join(', ')}`, p.id); }
  },
  proliferate(s, p, a, ev) {
    const ids = []; for (const i of a.iids?.length ? a.iids : p.zones.battlefield) { const c = s.cards[i]; const ks = Object.keys(c?.counters || {}); if (ks.length) { ks.forEach(k => c.counters[k]++); ids.push(i); } }
    ev.push({ e: 'counter', iids: ids, kind: 'proliferate', d: 1, pid: p.id }); log(s, `proliferates ${ids.length} permanent${ids.length === 1 ? '' : 's'}`, p.id);
  },
  token(s, p, a, ev) {
    let def = s.defs[a.defId]; if (!def && a.def) { def = { ...cleanDef(a.def), token: true }; s.defs[def.id] = def; } if (!def) return 'That token isn’t available.';
    const room = MOST - Object.values(s.cards).filter(c => c.token).length, n = Math.min(room, int(a.n, 1, 1000, 1)), iids = []; if (room < 1) return `The table is full. It holds ${MOST.toLocaleString('en-US')} tokens at most.`; let spot = null, way = null;
    for (let i = 0; i < n; i++) {
      const c = { iid: uid(), def: def.id, owner: p.id, ctrl: p.id, zone: 'battlefield', token: true, commander: false }; resetCard(c); s.cards[c.iid] = c; loyal(s, c); if (!i && s.settings.guide !== false) way = wayIn(s, c);
      const at = a.x != null && !i ? a : i && n > 6 ? { x: spot.x + i % 6 * .022, y: spot.y + i % 6 * .01 } : autoSpot(s, p.id, 'Token ' + def.faces[0].type, def.id, n > 6); spot ||= at;
      Object.assign(c, { x: clamp(at.x, 0.03, 0.97), y: clamp(at.y, 0.05, 0.95), z: ++s.z, tapped: !!a.tapped, sick: true }); if (way) comeIn(s, c, way); p.zones.battlefield.push(c.iid); iids.push(c.iid); news.push({ k: 'enter', pid: p.id, c });
    }
    recount(s); ev.push({ e: 'token', iids, pid: p.id, src: a.src }); log(s, `creates ${n > 1 ? n.toLocaleString('en-US') + '× ' : ''}${def.name}${n > 1 ? '' : ' token'}`, p.id);
  },
  copy(s, p, a, ev) {
    const src = s.cards[a.iid]; if (!src || !visible(s, p.id, src) || !['battlefield', 'stack', 'graveyard', 'exile'].includes(src.zone)) return;
    if (a.n > 1) { const room = MOST - Object.values(s.cards).filter(c => c.token).length, n = Math.min(room, int(a.n, 1, 1000, 1)), got = []; if (n < 1) return `The table is full. It holds ${MOST.toLocaleString('en-US')} tokens at most.`; let at; for (let i = 0; i < n; i++) { const e = []; A.copy(s, p, { iid: a.iid, at: at && n > 6 ? { x: at.x + i % 6 * .022, y: at.y + i % 6 * .01 } : null, lot: n > 6 }, e); got.push(e[0].iids[0]); at ||= s.cards[got[0]]; } ev.push({ e: 'token', iids: got, pid: p.id, src: src.iid }); return; }
    const c = { iid: uid(), def: src.def, owner: p.id, ctrl: p.id, zone: 'battlefield', token: true, commander: false }; resetCard(c); c.face = src.face; s.cards[c.iid] = c; loyal(s, c); recount(s);
    Object.assign(c, a.at || autoSpot(s, p.id, typeOf(s, c), c.def, a.lot), { z: ++s.z, sick: /Creature/.test(typeOf(s, c)) }); p.zones.battlefield.push(c.iid); if (s.settings.guide !== false && s.turn.n) comeIn(s, c, wayIn(s, c)); news.push({ k: 'enter', pid: p.id, c }); ev.push({ e: 'token', iids: [c.iid], pid: p.id, src: src.iid }); log(s, `copies ${nameOf(s, src)}`, p.id);
  },
  attach(s, p, a, ev) {
    const c = s.cards[a.iid], t = s.cards[a.to]; if (!c || c.zone !== 'battlefield' || !mayTouch(s, p, c)) return;
    if (!t) { c.att = null; return; } if (t.zone !== 'battlefield' || t === c) return;
    for (let q = t; q; q = s.cards[q.att]) if (q === c) return 'Those are already attached.';
    c.att = t.iid; c.bound = true; ev.push({ e: 'attach', iid: c.iid, to: t.iid }); log(s, `attaches ${nameOf(s, c)} to ${nameOf(s, t)}`, p.id);
  },
  flip(s, p, a, ev) {
    const c = s.cards[a.iid]; if (!c || !mayTouch(s, p, c)) return;
    if (a.down != null) { c.down = !!a.down; log(s, c.down ? 'turns a card face down' : `reveals ${nameOf(s, c)}`, p.id); }
    else if (s.defs[c.def].faces.length > 1) { c.face = 1 - c.face; const loy = parseInt(faceOf(s, c).loy, 10); if (loy && !c.counters.loyalty && c.zone === 'battlefield') c.counters.loyalty = loy; log(s, `transforms into ${nameOf(s, c)}`, p.id); }
    else return 'This card has only one side.';
    ev.push({ e: 'flip', iid: c.iid });
  },
  note(s, p, a) { const c = s.cards[a.iid]; if (c && mayTouch(s, p, c)) c.note = str(a.text, 60); },
  give(s, p, a, ev) {
    const c = s.cards[a.iid], t = s.players[a.pid]; if (!c || c.zone !== 'battlefield' || !t || !mayTouch(s, p, c)) return;
    pull(s, c); c.ctrl = t.id; c.sick = true; Object.assign(c, autoSpot(s, t.id, typeOf(s, c), c.def)); t.zones.battlefield.push(c.iid); ev.push({ e: 'control', iid: c.iid, pid: t.id }); log(s, `${t === p ? 'takes' : 'gives ' + t.name} control of ${nameOf(s, c)}`, p.id);
  },
  reveal(s, p, a, ev) {
    const ids = (a.iids || []).filter(i => s.cards[i]?.owner === p.id && (s.cards[i].zone === 'hand' || p.peek?.iids.includes(i)));
    if (a.top && p.zones.library[0]) ids.push(p.zones.library[0]);
    for (const i of ids) s.cards[i].seen = a.pid ? [a.pid] : [...s.order];
    if (ids.length) { ev.push({ e: 'reveal', pid: p.id, iids: ids }); log(s, `reveals ${ids.length > 4 ? ids.length + ' cards' : ids.map(i => nameOf(s, s.cards[i])).join(', ')}`, p.id); }
  },
  randomDiscard(s, p, a, ev) { const h = p.zones.hand; if (h.length) A.move(s, p, { iids: [h[Math.floor(rnd() * h.length)]], to: 'graveyard', how: 'discard' }, ev); },
  peek(s, p, a) {
    const lib = p.zones.library, all = a.mode === 'search', n = all ? lib.length : int(a.n, 1, lib.length || 1, 1);
    p.peek = { mode: ['search', 'scry', 'surveil', 'look'].includes(a.mode) ? a.mode : 'look', iids: lib.slice(0, n) };
    log(s, all ? 'searches their library' : `${p.peek.mode === 'look' ? 'looks at' : p.peek.mode + 's'} ${n}`, p.id);
  },
  peekDone(s, p, a, ev) {
    const k = p.peek; if (!k) return; const ok = l => (l || []).filter(i => k.iids.includes(i) && s.cards[i]?.zone === 'library');
    if (k.mode !== 'search') {
      ok(a.grave).forEach(i => moveTo(s, s.cards[i], 'graveyard')); ok(a.bottom).forEach(i => moveTo(s, s.cards[i], 'library', { pos: 'bottom' })); ok(a.top).reverse().forEach(i => moveTo(s, s.cards[i], 'library', { pos: 'top' }));
      const g = (a.grave || []).length, b = (a.bottom || []).length; if (g) ev.push({ e: 'mill', pid: p.id, iids: ok(a.grave).concat(a.grave), to: 'graveyard' }); log(s, `keeps ${(a.top || []).length} on top${b ? `, ${b} on the bottom` : ''}${g ? `, ${g} to the graveyard` : ''}`, p.id);
    } else { shuffleLib(s, p); ev.push({ e: 'shuffle', pid: p.id }); log(s, 'shuffles their library', p.id); }
    p.peek = null;
  },
  phase(s, p, a, ev) { if (s.turn.active !== p.id && !s.settings.openTable) return 'It isn’t your turn.'; const i = int(a.i, 0, 6); s.turn.go = false; enter(s, i, ev); log(s, `moves to ${['untap', 'upkeep', 'the draw step', 'the first main phase', 'combat', 'the second main phase', 'the end step'][i]}`, p.id, 'phase'); },
  // Uses an ability printed on a permanent: pays for it, then puts it on the stack so others can respond.
  activate(s, p, a, ev) {
    const c = s.cards[a.iid]; if (c?.zone !== 'battlefield' || !mayTouch(s, p, c)) return; const k = read(faceOf(s, c)).acts[a.k]; if (!k) return 'That ability isn’t on this card.'; const nm = nameOf(s, c), xv = int(a.x, 0, 99); if (!a.free) payFor(s, p, pay(s, p.id, k.mana, { x: xv, skip: k.tap ? [c.iid] : [] }), ev);
    if (k.tap && !c.tapped) { c.tapped = true; ev.push({ e: 'tap', iids: [c.iid], pid: p.id }); } if (k.life) setLife(s, p, -k.life, ev); if (k.loy != null) { const d = k.x ? -xv : k.loy, v = Math.max(0, (c.counters.loyalty || 0) + d); if (v) c.counters.loyalty = v; else delete c.counters.loyalty; c.used = s.turn.n; if (d) ev.push({ e: 'counter', iids: [c.iid], kind: 'loyalty', d, pid: p.id }); }
    const iid = toStack(s, p.id, { src: c.iid, def: c.def, face: c.face, name: nm, text: tell(s, c, `${k.cost}: ${k.text}`), does: k.text, x: xv || undefined }); ev.push({ e: 'trigger', iid, src: c.iid, pid: p.id, active: true }); log(s, `uses ${nm}: ${tell(s, c, k.text)}`, p.id, 'cast');
    if (k.sac) { news.push({ k: 'sac', pid: p.id, c: { ...c } }); bury(s, c, ev, null, 'sacrifice'); } if (k.also) p.todo.push({ id: uid(6), src: k.sac ? null : c.iid, def: c.def, face: c.face, name: nm, cost: true, text: `Pay the rest of the cost: ${tell(s, c, k.cost)}` });
  },
  did(s, p, a, ev) {
    const t = p.todo?.find(t => t.id === a.id), c = t && s.cards[t.src];
    if (t?.enters) { p.todo = p.todo.filter(x => x !== t); if (c?.zone !== 'battlefield') return; c.tapped = !a.yes; if (a.yes && t.life) setLife(s, p, -t.life, ev, c.iid); log(s, `${t.name} comes in ${a.yes ? 'untapped' : 'tapped'}${a.yes && t.life ? ` for ${t.life} life` : ''}`, p.id); return; }
    if (t?.saves) { const q = s.cards[t.saves], r = a.yes && pay(s, p.id, t.toll); if (a.yes && !r.ok) return `You can’t pay ${t.toll}.`; p.todo = p.todo.filter(x => x !== t); if (a.yes) { payFor(s, p, r, ev); log(s, `pays ${t.toll}, so ${t.what} stays on the stack`, p.id); } else if (q?.zone === 'stack') A.counterSpell(s, s.players[t.by] || p, { iid: t.saves, to: t.exile ? 'exile' : undefined }, ev); return; }
    if (t?.n > 1 && !a.all) { t.n--; t.id = uid(6); return; } p.todo = (p.todo || []).filter(t => t.id !== a.id);
  },
  nextTurn(s, p, a, ev) { if (s.turn.active !== p.id && !s.settings.openTable && s.host !== p.id) return 'It isn’t your turn.'; log(s, 'ends the turn', s.turn.active); const t = s.turn; if (s.settings.guide === false || t.phase === 6 || t.ending || t.active !== p.id && a.force) { if (t.phase === 6 && !t.ending && t.active === p.id) s.players[t.active].todo = []; return nextTurn(s, ev); } t.go = false; enter(s, 6, ev); t.ending = true; },
  attack(s, p, a, ev) {
    const list = []; if (s.turn.phase < 4) enter(s, 4, ev);
    for (const { iid, target } of a.list || []) {
      const c = s.cards[iid]; if (!c || c.zone !== 'battlefield' || c.ctrl !== p.id) continue; const tp = s.players[target], tc = s.cards[target]; if (!(tp && !tp.out && target !== p.id) && !(tc?.zone === 'battlefield' && tc.ctrl !== p.id)) continue;
      s.combat = s.combat.filter(x => x.iid !== iid); s.combat.push({ iid, pid: p.id, target, blocks: [] }); if (!hasKw(s, c, 'Vigilance')) c.tapped = true; list.push({ iid, target });
    }
    if (!list.length) return 'Choose attackers, then someone to attack.';
    s.turn.phase = 4; s.turn.set = []; ev.push({ e: 'attack', list, pid: p.id }); news.push({ k: 'charge', pid: p.id, list: list.map(l => s.cards[l.iid]) }, ...list.map(l => ({ k: 'attack', pid: p.id, c: s.cards[l.iid], alone: list.length === 1 })));
    const by = {}; for (const l of list) (by[l.target] ||= []).push(nameOf(s, s.cards[l.iid]));
    for (const [t, n] of Object.entries(by)) log(s, `attacks ${s.players[t]?.name || nameOf(s, s.cards[t])} with ${n.length > 3 ? n.length + ' creatures' : n.join(', ')}`, p.id, 'combat');
  },
  block(s, p, a, ev) {
    if (a.iids?.length > 1) { const to = a.attackers?.length ? a.attackers : [a.attacker]; a.iids.slice(0, a.attackers?.length ? to.length : MOST).forEach((iid, i) => A.block(s, p, { iid, attacker: to[i % to.length], off: a.off }, ev)); return; }
    const at = s.combat.find(x => x.iid === a.attacker), c = s.cards[a.iid]; if (a.off && c?.ctrl === p.id) { s.combat.forEach(x => { x.blocks = x.blocks.filter(b => b !== a.iid); }); return; } if (!at || c?.zone !== 'battlefield' || c.ctrl !== p.id) return;
    s.combat.forEach(x => { x.blocks = x.blocks.filter(b => b !== a.iid); }); at.blocks.push(a.iid); news.push({ k: 'block', pid: p.id, c }); ev.push({ e: 'block', iid: a.iid, attacker: a.attacker }); log(s, `blocks ${nameOf(s, s.cards[a.attacker])} with ${nameOf(s, c)}`, p.id, 'combat');
  },
  endCombat(s) { s.combat = []; },
  blocks(s, p) { if (!(s.turn.set ||= []).includes(p.id)) { s.turn.set.push(p.id); if (!s.combat.some(x => x.blocks.some(b => s.cards[b]?.ctrl === p.id))) log(s, 'doesn’t block', p.id, 'combat'); } },
  combatDamage(s, p, a, ev) {
    if (!s.combat.length) return 'Nothing is attacking.';
    const hits = [], f = forecast(s, numericPT, { best: false }), mark = (c, n, by) => { if (!c || !n) return; if (hasKw(s, by, 'Wither') || hasKw(s, by, 'Infect')) c.counters['-1/-1'] = (c.counters['-1/-1'] || 0) + n; else c.dmg = (c.dmg || 0) + n; if (hasKw(s, by, 'Deathtouch')) c.dmg = 999; };
    for (const L of f.lanes) {
      const c = s.cards[L.iid], at = s.combat.find(x => x.iid === L.iid), through = L.through, tp = s.players[L.target], tc = s.cards[L.target]; for (const [i, n] of Object.entries(L.on)) mark(s.cards[i], n, c); for (const [i, n] of Object.entries(L.by)) { mark(c, n, s.cards[i]); if (hasKw(s, s.cards[i], 'Lifelink')) setLife(s, s.players[s.cards[i].ctrl], n, ev, i); }
      if (through && tp) {
        if (hasKw(s, c, 'Infect')) tp.poison += through; else { tp.life -= through; news.push({ k: 'lose', pid: tp.id, d: -through }); } if (L.tox) tp.poison += L.tox; if (c.commander) tp.cmdDmg[c.iid] = (tp.cmdDmg[c.iid] || 0) + through; // counts with infect too
        news.push({ k: 'hit', c: { ...c }, pid: tp.id }); log(s, `${nameOf(s, c)} deals ${through}${c.commander ? ' commander' : ''} damage to ${tp.name}${c.commander ? ` (${tp.cmdDmg[c.iid]} of ${s.settings.cmdLethal}${tp.cmdDmg[c.iid] >= s.settings.cmdLethal ? ', lethal' : ''})` : ''}`, at.pid, 'combat');
      } else if (through && tc) { if (tc.counters.loyalty) { tc.counters.loyalty = Math.max(0, tc.counters.loyalty - through); if (!tc.counters.loyalty) delete tc.counters.loyalty; } else if (tc.counters.defense) { tc.counters.defense = Math.max(0, tc.counters.defense - through); } }
      if (L.heal) setLife(s, s.players[at.pid], L.heal, ev, c.iid);
      hits.push({ iid: at.iid, target: at.target, blocks: at.blocks, d: through, cmd: !!c.commander, on: L.on, by: L.by });
    }
    ev.push({ e: 'combat', hits });
    const dead = Object.values(s.cards).filter(c => c.zone === 'battlefield' && c.dmg && !hasKw(s, c, 'Indestructible') && (numericPT(s, c)?.t ?? 99) <= c.dmg);
    if (dead.length && a.bury !== false) { for (const c of dead) { const snap = { x: c.x, y: c.y, ctrl: c.ctrl, zone: 'battlefield', owner: c.owner }, nm = nameOf(s, c), type = typeOf(s, c), r = moveTo(s, c, 'graveyard'); ev.push({ e: 'move', iid: c.iid, how: 'destroy', from: snap, to: 'graveyard', gone: r.gone, pid: p.id, type, late: true }); log(s, `${nm} dies in combat`, c.ctrl, 'combat'); } }
    s.combat = []; enter(s, 5, ev); checkOut(s, ev);
  },
  wipe(s, p, a, ev) {
    const re = { creatures: /Creature/, artifacts: /Artifact/, enchantments: /Enchantment/, planeswalkers: /Planeswalker/, nonlands: /^(?!.*Land)/, lands: /Land/, all: /./ }[a.what]; if (!re) return;
    const how = ['destroy', 'exile', 'bounce'].includes(a.how) ? a.how : 'destroy', to = { destroy: 'graveyard', exile: 'exile', bounce: 'hand' }[how], hit = [];
    for (const c of Object.values(s.cards)) {
      if (c.zone !== 'battlefield' || !re.test(c.down ? 'Creature' : typeOf(s, c)) || c.iid === a.except || (a.others && c.ctrl === p.id) || (how === 'destroy' && hasKw(s, c, 'Indestructible'))) continue;
      const from = { x: c.x, y: c.y, ctrl: c.ctrl, zone: 'battlefield', owner: c.owner }; const r = moveTo(s, c, to); hit.push({ iid: c.iid, from, gone: r.gone });
    }
    ev.push({ e: 'wipe', how, to, hit, pid: p.id }); log(s, `${VERB[how]} all ${a.what} (${hit.length})`, p.id, 'cast');
  },
  fx(s, p, a, ev) { // pure spectacle: damage bolts, buffs and so on aimed at cards or players
    const targets = (a.targets || []).slice(0, 60).filter(t => s.players[t] || s.cards[t]?.zone === 'battlefield' || s.cards[t]?.zone === 'stack');
    ev.push({ e: 'fx', kind: str(a.kind, 20), src: s.cards[a.src] ? a.src : null, targets, pid: p.id, color: /^[WUBRGC]$/.test(a.color) ? a.color : undefined });
  },
  damage(s, p, a, ev) {
    const n = int(a.n, 0, HUGE); if (!n) return;
    const targets = (a.targets || []).slice(0, 60); ev.push({ e: 'fx', kind: 'damage', src: s.cards[a.src] ? a.src : null, targets, pid: p.id, n });
    for (const t of targets) { const tp = s.players[t], c = s.cards[t]; if (tp) { setLife(s, tp, -n, ev, 'bolt'); log(s, `deals ${n} damage to ${tp.name}`, p.id, 'combat'); } else if (c?.zone === 'battlefield') { if (c.counters.loyalty) c.counters.loyalty = Math.max(0, c.counters.loyalty - n); else c.dmg = (c.dmg || 0) + n; log(s, `deals ${n} damage to ${nameOf(s, c)}`, p.id, 'combat'); } }
    checkOut(s, ev);
  },
  roll(s, p, a, ev) { const sides = [2, 4, 6, 8, 10, 12, 20, 100].includes(+a.sides) ? +a.sides : 20, n = int(a.n, 1, 6, 1), r = Array.from({ length: n }, () => 1 + Math.floor(rnd() * sides)); ev.push({ e: 'roll', pid: p.id, sides, r, ...(sides === 20 && { v: r.map((_, i) => (!i && tidy(a.v)) || toss(rnd, .9)) }) }); log(s, sides === 2 ? `flips a coin: ${r.map(x => (x === 1 ? 'heads' : 'tails')).join(', ')}` : `rolls d${sides}: ${r.join(', ')}`, p.id, 'roll'); },
  ping(s, p, a, ev) { ev.push({ e: 'ping', pid: p.id, iid: s.cards[a.iid] ? a.iid : null, on: s.players[a.on] ? a.on : null, x: Number(a.x) || 0, y: Number(a.y) || 0 }); },
  chat(s, p, a, ev) { const t = str(a.text, 240); if (t) { log(s, t, p.id, 'chat'); ev.push({ e: 'chat', pid: p.id, text: t }); } },
  crown(s, p, a, ev) { const k = a.kind === 'initiative' ? 'initiative' : 'monarch'; s[k] = s.players[a.pid] ? a.pid : p.id; ev.push({ e: 'crown', kind: k, pid: s[k] }); log(s, k === 'monarch' ? 'becomes the monarch' : 'takes the initiative', s[k]); },
  day(s, p, a, ev) { s.day = s.day === 'day' ? 'night' : 'day'; ev.push({ e: 'day', v: s.day }); log(s, `it becomes ${s.day}`, p.id); },
  concede(s, p, a, ev) { knockOut(s, p, 'concedes', ev); },
  eliminate(s, p, a, ev) { const t = s.players[a.pid]; if (t && (t.id === p.id || s.settings.openTable)) knockOut(s, t, 'is eliminated', ev); },
};

const hasKw = has;
function mayTouch(s, p, c) { // private zones are always the owner's; permanents follow the open-table setting
  if (PRIVATE.has(c.zone)) return c.owner === p.id && (c.zone !== 'library' || p.peek?.iids.includes(c.iid) || p.zones.library[0] === c.iid);
  return c.owner === p.id || c.ctrl === p.id || s.settings.openTable;
}
export function visible(s, pid, c) {
  if (c.seen?.includes(pid)) return true;
  if (c.zone === 'library') return !!s.players[pid]?.peek?.iids.includes(c.iid);
  if (c.zone === 'hand') return c.owner === pid;
  if (c.down) return c.ctrl === pid;
  return true;
}

// Everyone draws seven once it's settled who starts.
function deal(s, ev) { log(s, 'goes first', s.order[0], 'turn'); for (const id of s.order) if (!s.players[id].out) drawN(s, s.players[id], 7, ev); for (const p of Object.values(s.players)) if (p.bot || p.out) p.keep = true; begin(s, ev); }
function begin(s, ev) { if (s.status === 'playing' && s.order.every(i => s.players[i].keep)) beginTurn(s, s.order.find(i => !s.players[i].out), ev); }
// Time passes while the dice are out. Returns what happened, if anything did.
export function rolling(s, now = Date.now()) {
  if (!s.first) return null; const ev = []; if (s.status !== 'playing') { s.first = null; return ev; } news = []; const won = rollTick(s, ev, now, rnd); for (const e of ev) if (e.e === 'throw') log(s, `rolls ${e.r} for the first turn`, e.pid, 'roll');
  if (won) { const i = s.order.indexOf(won); s.order = [...s.order.slice(i), ...s.order.slice(0, i)]; s.turn.active = won; deal(s, ev); flow(s, ev); news = []; } return ev.length ? ev : null;
}

const LOBBY = new Set(['profile', 'setDeck', 'editBot', 'ready', 'settings', 'kick', 'start', 'toLobby', 'chat', 'roll']);
const ANY_TIME = new Set(['chat', 'roll', 'ping', 'profile', 'settings', 'toLobby']);
const NO_UNDO = new Set(['tray', 'throw', 'chat', 'roll', 'ping', 'profile', 'settings', 'peek', 'fx', 'hold', 'setDeck', 'editBot', 'ready', 'kick', 'start', 'toLobby']);

export function act(s, pid, a, hist) {
  const ev = [], p = s.players[pid];
  if (!p) return { events: ev, error: 'You are not at this table.' };
  if (a?.a === 'undo' || a?.a === 'redo') return rewind(s, pid, hist, a.a === 'redo');
  recount(s); const fn = Object.hasOwn(A, a?.a) && A[a.a]; if (!fn) return { events: ev, error: 'Unknown action.' };
  if (s.status === 'lobby' ? !LOBBY.has(a.a) : (LOBBY.has(a.a) && !ANY_TIME.has(a.a) && !(a.a === 'setDeck' && s.status === 'ended'))) return { events: ev, error: s.status === 'lobby' ? 'The game hasn’t started.' : 'The game is already running.' };
  if (p.out && !ANY_TIME.has(a.a)) return { events: ev, error: 'You’re out of this game, but you can still watch and chat.' };
  if (s.status === 'playing' && s.first && !['tray', 'throw', 'concede'].includes(a.a) && !ANY_TIME.has(a.a)) return { events: ev, error: 'First, everyone rolls to see who starts.' };
  if (s.status === 'playing' && s.turn.n === 0 && !['mulligan', 'keep', 'concede', 'tray', 'throw'].includes(a.a) && !ANY_TIME.has(a.a)) return { events: ev, error: 'Waiting for everyone to keep a hand.' };
  news = []; if (s.settings.guide !== false && !a.force && s.turn.n) { const why = whyNot(s, pid, a); if (why) return { events: ev, error: why, soft: true, a }; }
  const n0 = since = s.logN, was = a.a === 'resolve' && s.cards[a.iid];
  const track = hist && s.status === 'playing' && !NO_UNDO.has(a.a);
  const before = track ? snapshot(s) : null;
  const err = fn(s, p, a, ev);
  if (err) { news = []; return { events: [], error: err }; }
  if (s.status === 'playing') flow(s, ev); news = [];
  if (track) { const l = s.log.find(x => x.i > n0 && x.pid === pid); hist.push({ pid, a: a.a, what: was ? `${was.name || nameOf(s, was)} resolving` : l?.text || WHAT[a.a] || a.a, snap: before }); const size = Object.keys(s.cards).length; while (hist.length > UNDO_DEPTH || hist.length > 3 && hist.length * size > 3e4) hist.shift(); hist.fwd = []; }
  if (hist) canBack(s, hist);
  return { events: ev };
}
function snapshot(s) { const { log: l, defs, players, ...rest } = s; return structuredClone({ ...rest, players: Object.fromEntries(Object.entries(players).map(([k, { deck, mat, sleeve, shell, face, die, ...p }]) => [k, p])) }); }
const WHAT = { tap: 'tapping a card', resolve: 'resolving a spell', move: 'moving a card', peekDone: 'putting cards back', did: 'finishing an effect', note: 'a note', tax: 'commander tax' };
const canBack = (s, hist) => { const f = h => (h ? { pid: h.pid, what: str(h.what, 120) } : null); s.back = f(hist.at(-1)); s.again = f(hist.fwd?.at(-1)); };
// Taking a move back, or putting it back again. Either way the whole table is told.
function rewind(s, pid, hist, redo) {
  const from = redo ? hist?.fwd : hist, h = from?.at(-1); if (!h) return { events: [], error: redo ? 'There’s nothing to put back.' : 'There’s nothing to take back yet.' };
  if (h.pid !== pid) return { events: [], error: redo ? `Only ${s.players[h.pid]?.name || 'the last player'} can put that back.` : `${s.players[h.pid]?.name || 'Another player'} has moved since then, so it’s too late to take yours back.` };
  from.pop(); const other = { pid, a: h.a, what: h.what, snap: snapshot(s) }; if (redo) hist.push(other); else (hist.fwd ||= []).push(other);
  const n = s.logN, live = Object.fromEntries(Object.entries(s.players).map(([k, p]) => [k, { connected: p.connected, deck: p.deck, name: p.name, mat: p.mat, sleeve: p.sleeve, shell: p.shell, face: p.face, die: p.die }]));
  Object.assign(s, structuredClone(h.snap)); s.logN = n; for (const [k, v] of Object.entries(live)) Object.assign(s.players[k], v);
  log(s, `${redo ? 'puts back' : 'takes back'}: ${h.what}`, pid, 'undo'); canBack(s, hist); return { events: [{ e: 'undo', pid, redo, what: h.what }] };
}

// ---- what one player may see ----------------------------------------------
export function view(s, pid) {
  const cards = {}, need = new Set();
  const put = c => {
    if (visible(s, pid, c)) { const { seen, ...r } = c; cards[c.iid] = r; if (seen?.length > 1) r.shown = true; need.add(c.def); } else cards[c.iid] = { iid: c.iid, owner: c.owner, ctrl: c.ctrl, zone: c.zone, x: c.x, y: c.y, z: c.z, tapped: c.tapped, counters: c.counters, att: c.att, down: c.down, hidden: true };
  };
  for (const c of Object.values(s.cards)) if (c.zone !== 'library' || c.seen?.includes(pid) || (pid && s.players[pid]?.peek?.iids.includes(c.iid))) put(c);
  const players = {};
  for (const id of s.order) {
    const { deck, zones, peek, ...p } = s.players[id];
    players[id] = { ...p, deck: deck && { name: deck.name, size: deck.size, power: s.status === 'lobby' ? brief(grade(deck.cards)) : undefined, commanders: deck.cards.filter(c => c.commander).map(c => ({ name: c.def.name, img: c.def.faces[0].img, small: c.def.faces[0].small, ci: c.def.ci, art: c.def.art })) }, peek: id === pid ? peek : null, zones: { ...zones, library: zones.library.length, top: visTop(s, pid, zones.library[0]) } };
    if (id === pid && s.status !== 'lobby') deck?.tokens.forEach(t => need.add(t.id));
  }
  for (const d of [...need]) s.defs[d]?.tokens?.forEach(t => s.defs[t] && need.add(t));
  const { defs, log: l, ...rest } = s;
  return { view: { ...rest, first: seeRolls(s.first, pid), players, cards, log: l.slice(-120), me: pid }, need };
}
function visTop(s, pid, iid) { return iid && s.cards[iid]?.seen?.includes(pid) ? iid : null; }
