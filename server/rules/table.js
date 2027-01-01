// One Commander game run by the rules engine. Every person at the table holds a seat of their own, so the engine shows
// each of them only what the rules let them see. Computer opponents are played by the engine itself.
import { Engine } from './engine.js';
import { Mirror } from './mirror.js';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';

const fold = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
let known = null; const alias = new Map(); export async function loadNames(home) { try { for (const l of (await readFile(join(home, 'aliases.txt'), 'utf8')).split('\n')) { const [a, b] = l.split('\t'); if (b) alias.set(a, b.trim()); } } catch { /* no renamed cards */ } try { known = new Set((await readFile(join(home, 'cards.txt'), 'utf8')).split('\n').map(fold)); } catch { known = null; } }
// Cards the engine has no rules for, by name.
export async function unknownCards(deck) { return known ? [...new Set(deck.cards.map(c => engineName(c.def)))].filter(n => !known.has(fold(n)) && !known.has(fold(n.split(' // ')[0]))) : []; }
const nap = ms => new Promise(r => setTimeout(r, ms));
const clean = (s, n = 24) => String(s || '').replace(/[^\p{L}\p{N} '._-]/gu, '').trim().slice(0, n);
// The name the engine files a card under: both halves for split cards, the front face for everything else.
// Some cards were printed again under a second name with the same rules; the engine knows them by the first.
export const engineName = d => alias.get((d.faces?.[0]?.name || d.name).split(' // ')[0]) || plainName(d);
const plainName = d => /^(split|aftermath|room)$/.test(d.layout || '') ? d.name : (d.faces?.[0]?.name || d.name).split(' // ')[0];
export function deckText(deck, name = 'Deck') {
  const line = c => `${c.q} ${engineName(c.def)}`, part = f => deck.cards.filter(f).map(line).join('\n');
  return `[metadata]\nName=${name}\n[Commander]\n${part(c => c.commander)}\n[Main]\n${part(c => !c.commander)}\n`;
}

export class RulesTable {
  // players: [{ id, name, ai, deck }], in seating order. onSeat(id, message) hears everything the engine tells a seat.
  constructor(engine, players, onSeat) { this.engine = engine; this.seats = new Map(); this.onSeat = onSeat; const used = new Set(); this.players = players.map((p, i) => { const base = clean(p.name) || `Player ${i + 1}`; let n = base, k = 2; while (used.has(n.toLowerCase())) n = `${base.slice(0, 20)} ${k++}`; used.add(n.toLowerCase()); return { ...p, name: n }; }); }
  open(p) {
    const s = { p, mirror: new Mirror(), lobby: null, hello: null, prompt: null, asks: new Map(), notes: [], choice: null, imported: null }; this.seats.set(p.id, s);
    const hear = m => {
      this.heard = Date.now(); if (m.t === 'state') { s.mirror.apply(m); if (m.full) s.fulls = (s.fulls || 0) + 1; } else if (m.t === 'hello') s.hello = m; else if (m.t === 'lobby') s.lobby = m.table; else if (m.t === 'prompt') { s.prompt = m; this.relight(s, m, hear); } else if (m.t === 'request' && /^AI can't play these cards/.test(m.message || m.title || '')) return void s.link.send('reply', { id: m.id, value: true }); else if (m.t === 'request') s.asks.set(m.id, m); else if (m.t === 'notice' || m.t === 'error') s.notes.push([m.title, m.message].filter(Boolean).join(': ')); else if (m.t === 'hostChoice') s.choice = m; else if (m.t === 'importResult') s.imported = m; else if (m.t === 'gameOver') s.over = m;
      this.onSeat?.(p.id, m, s);
    }; s.link = this.engine.seat(p.id, hear); return s;
  }
  // A yes-or-no question comes with its buttons first and its words right after. When the engine's own "Waiting for ..." falls between the two, it switches
  // the new buttons off for good: the question stands there and nobody can answer it. So if a question stays dark, the buttons it came with are put back.
  relight(s, m, hear) {
    clearTimeout(s.dark); if (m.ok?.enabled || m.cancel?.enabled) { s.lit = { ok: m.ok, cancel: m.cancel, focusOk: m.focusOk }; s.litAt = Date.now(); return; }
    if (!s.lit || Date.now() - s.litAt > 2000 || !m.message || /^Waiting for /.test(m.message) || m.priority || m.opening || m.starterChoice || [m.selectable, m.selectablePlayers, m.selectableStack].some(l => l?.length)) return;
    s.dark = setTimeout(() => { if (s.prompt === m && !this.engine.dead) hear({ ...m, ...s.lit }); }, 200); s.dark.unref?.();
  }
  async until(what, f, ms = 30000) { const t = Date.now(), step = [what, 0]; (this.steps ||= []).push(step); for (const end = t + ms; Date.now() < end; await nap(40)) { if (this.engine.dead) throw new Error('The rules engine stopped.'); const v = f(); step[1] = Date.now() - t; if (v) return v; } throw Object.assign(new Error(`The rules engine didn’t finish: ${what}.`), { notes: [...this.seats.values()].flatMap(s => s.notes) }); }
  async start({ anyway = false } = {}) {
    const people = this.players.filter(p => !p.ai), bots = this.players.filter(p => p.ai), host = this.host = this.open(people[0]);
    await this.until('connecting', () => host.hello); host.link.send('claimHost'); await this.until('hosting', () => host.hello.host);
    host.link.send('setName', { name: people[0].name }); await this.until('naming', () => host.hello.playerName === people[0].name);
    host.link.send('invite', {}); await this.until('opening a table', () => host.lobby && host.hello.screen === 'setup');
    host.link.send('setFormat', { format: 'Commander' }); host.link.send('setMatchLength', { games: 1 }); host.link.send('setMaxBracket', { bracket: 5 }); host.link.send('setPlayerCount', { count: this.players.length });
    await this.until('setting up Commander', () => host.lobby.format === 'Commander' && host.lobby.seats.length === this.players.length);
    // Computer opponents take the last chairs, so people can sit down in the first open ones.
    const n = this.players.length; for (let i = 1; i < n; i++) host.link.send(i >= n - bots.length ? 'aiSeat' : 'openSeat', { index: i });
    await this.until('placing computer players', () => host.lobby.seats.filter(s => s.type === 'AI').length === bots.length);
    bots.forEach((b, i) => host.link.send('setSeat', { index: n - bots.length + i, name: b.name }));
    for (const p of people.slice(1)) { const s = this.open(p); await this.until('connecting', () => s.hello); s.link.send('setName', { name: p.name }); await this.until('seating a player', () => s.lobby && s.lobby.mySeat >= 0 && s.hello.screen === 'setup'); }
    // Decks go in by card name; pictures stay on our side, so everyone keeps the exact printings they chose.
    const put = (s, seat, p, i) => s.link.send('importCommit', { text: deckText(p.deck, `Deck ${i + 1}`), name: `Deck ${i + 1}`, format: 'Commander', unrestricted: false, action: 'use', seat, clash: 'replace' });
    // One at a time: the engine can lose one of two decks that arrive together. A deck that doesn't show up is sent again.
    const jobs = [...people.map(p => [this.seats.get(p.id), this.seats.get(p.id).lobby.mySeat, p]), ...bots.map((b, i) => [host, n - bots.length + i, b])];
    for (const [i, [s, seat, p]] of jobs.entries()) for (let k = 0; ; k++) { put(s, seat, p, i); try { await this.until(`reading deck ${i + 1}`, () => host.lobby.seats[seat]?.deckSize > 0, 3000 + k * 3000); break; } catch (e) { if (k > 3 || this.engine.dead) throw e; } }
    await nap(200);
    this.problems = host.lobby.seats.map(s => s.problem && { name: s.name, problem: s.problem }).filter(Boolean); if (this.problems.length && !anyway) throw Object.assign(new Error('Some decks aren’t legal in Commander.'), { decks: this.problems });
    for (const p of people) this.seats.get(p.id).link.send('ready', { ready: true });
    await this.until('getting ready', () => host.lobby.canStart); host.link.send('start', { spectate: false });
    await this.until('starting', () => { if (host.choice) { host.link.send('hostChoice', { id: host.choice.id, value: [0] }); host.choice = null; } return [...this.seats.values()].every(s => s.mirror.ready && s.mirror.game.Players); }); return this;
  }
  // The same players and decks once more. The engine is already awake, so this takes a moment instead of seconds.
  async again() {
    const seats = [...this.seats.values()], hear = this.onSeat, keep = new Set(['p', 'mirror', 'lobby', 'hello', 'link', 'over']); this.onSeat = null;
    // Giving up while the engine is busy can stop it for good, so it has to be waiting for somebody, and quiet.
    if (seats.some(s => !s.over)) await this.until('coming to rest', () => Date.now() - this.heard > 120 && seats.some(s => s.asks.size || s.prompt && !/^Waiting for/.test(s.prompt.message)), 2500).catch(e => { if (this.engine.dead) throw e; });
    for (const s of seats) if (!s.over) s.link.send('concede');
    // The engine only notices once whoever it's waiting for has answered, so whatever it still asks is answered somehow.
    let said = 0; const answer = s => {
      for (const q of s.asks.values()) { s.asks.delete(q.id); return s.link.send('reply', { id: q.id, value: q.default ?? null }); } const p = s.prompt, now = Date.now(), key = k => k?.ref ?? k, left = l => (l || []).map(key).find(k => !(p.highlighted || []).map(key).includes(k)); if (!p || /^Waiting for/.test(p.message) || s.said === p && now - s.saidAt < 250) return; s.said = p; s.saidAt = said = now;
      const c = left(p.selectable), w = left(p.selectablePlayers); if (p.paying && p.cancel?.enabled) s.link.send('cancel'); else if (p.ok?.enabled) s.link.send('ok'); else if (p.cancel?.enabled) s.link.send('cancel'); else if (c != null) s.link.send('selectCard', { key: c, menu: false, x: 0, y: 0 }); else if (w != null) s.link.send('selectPlayer', { key: w });
    };
    await this.until('ending the last game', () => { if (seats.every(s => s.over)) return true; seats.forEach(answer); }, 5000);
    // Every message gets a thread of its own over there: an answer that's still on its way must not end up as the answer to the next opening hand.
    if (said) await nap(Math.max(0, said + 180 - Date.now()));
    for (const s of seats) { for (const k of Object.keys(s)) if (!keep.has(k)) delete s[k]; Object.assign(s, { over: null, prompt: null, asks: new Map(), notes: [], choice: null, imported: null, fulls: 0 }); } this.onSeat = hear;
    for (const s of seats) s.link.send('nextGame', { decision: 'NEW' }); await this.until('dealing again', () => seats.every(s => s.fulls && s.prompt && s.mirror.ready && s.mirror.game.Players), 8000); return this;
  }
  close() { for (const s of this.seats.values()) s.link.close(); this.engine.stop(); }
}
export async function openTable(where, dir, players, onSeat, opts = {}) { const e = new Engine({ ...where, dir, ...opts }); await e.start(); return new RulesTable(e, players, onSeat); }
