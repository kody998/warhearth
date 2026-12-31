// The free-form table's referee. It reads the printed text of the cards in play and works out which abilities trigger,
// what a permanent can do, what mana is available, and why something can't be done right now.
// It covers the common wordings. Whatever it can't read, it leaves to the players, and "Do it anyway" always works.
import { amount, forget, kind, rebate, counters } from './count.js';
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, that: 1 };
const num = w => NUM[String(w).toLowerCase()] ?? (parseInt(w, 10) || 0);
const CORE = ['creature', 'artifact', 'enchantment', 'land', 'planeswalker', 'instant', 'sorcery', 'battle'];
const HUE = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }, BASIC = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G' }, HUES = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green', C: 'colorless' };
const face = (s, c) => { const d = s.defs[c.def]; return d?.faces[c.face || 0] || d?.faces[0] || {}; };
const typ = (s, c) => (c.down ? 'Creature' : c.type || face(s, c).type || '');
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
export const cardName = (s, c) => (c.down ? 'the face-down card' : face(s, c).name || 'that card');
const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---- reading a card ---------------------------------------------------------
const kept = new WeakMap();
// One face, sorted into triggers, activated abilities, mana and always-on effects.
export function read(f) {
  if (!f || typeof f !== 'object') return { trig: [], acts: [], mana: null, stat: [], lines: [] }; if (kept.has(f)) return kept.get(f);
  const names = [f.name, f.name?.split(',')[0], f.name?.split(/ of | the /i)[0]].filter((n, i, a) => n?.length > 2 && a.indexOf(n) === i).sort((a, b) => b.length - a.length); let t = String(f.text || '').replace(/\([^)]*\)/g, '');
  for (const n of names) t = t.replace(new RegExp(`(^|[^\\w])${esc(n)}(?![\\w])`, 'g'), '$1~'); t = t.replace(/\bthis (creature|artifact|enchantment|land|permanent|token|Vehicle|Equipment|Aura|Saga|planeswalker|Class|Room|Siege|Case|Spacecraft)\b/gi, '~');
  const lines = []; for (const l of t.split('\n').map(x => x.trim()).filter(Boolean)) if (/^[•·]/.test(l) && lines.length) lines[lines.length - 1] += ' ' + l; else lines.push(l);
  const out = { trig: [], acts: [], stat: [], lines, mana: manaOf(f.type || '', lines) };
  for (let l of lines) {
    l = l.replace(/^(?:[A-Z][\w'’!,]*(?: [\w'’!,]+){0,5}) — (?=When|At |\{|Sacrifice|[A-Z])/, ''); const m = /^(?:Whenever|When) ((?:you|an opponent|a player|another player|each opponent) casts? .*?\bspells?\b[^,]*), (.+)$/.exec(l) || /^(?:Whenever|When|At) (.+?), (.+)$/.exec(l);
    if (/^(Whenever|When|At) /.test(l) && m) { const w = when(m[1]); if (w.length) out.trig.push({ when: w, text: l, does: m[2] }); continue; }
    let a; if ((a = /^\[?([+−-]?(?:\d+|X)|0)\]?: (.+)$/.exec(l)) && /Planeswalker/.test(f.type)) { out.acts.push({ loy: a[1] === '0' ? 0 : parseInt(a[1].replace('−', '-').replace('X', '0'), 10) || 0, x: /X/.test(a[1]), text: a[2], cost: a[1], slow: true }); continue; }
    if ((a = /^Equip(?=[ —{])(?: [^{—]*)?(?:—| )?(\{.+\}|.+)$/.exec(l))) { out.acts.push({ ...price(a[1]), cost: 'Equip ' + a[1], text: 'Attach ~ to target creature you control.', slow: true, attach: true }); continue; }
    if ((a = /^([^".]{1,140}?): (.+)$/.exec(l)) && /\{|^(Sacrifice|Pay|Discard|Tap|Remove|Exile|Untap|Return|Reveal|Mill)/.test(a[1])) { if (/\{T\}/.test(a[1]) && /^Add /.test(a[2]) || /^Add /.test(a[2]) && !/Sacrifice (?!~)/.test(a[1])) continue; out.acts.push({ ...price(a[1]), cost: a[1], text: a[2], slow: /only as a sorcery|only during your turn/.test(a[2]) }); continue; }
    // "Other Goblins you control get +1/+1 and have haste."
    for (const p of l.split(/(?<=\.) /)) {
      const per = /^(~|[Ee]quipped creature|[Ee]nchanted creature|(?:Other |Each other )?[^.]*? you control) (?:gets?|get) (?:([+−-]\d+)\/([+−-]\d+) for each ([^.]+?)|([+−-](?:X|\d+))\/([+−-](?:X|\d+)), where X is ([^.]+?))\.?$/.exec(p); if (per) { if (!/until|unless| if |as long/.test(p)) { const v = x => parseInt(String(x).replace('−', '-'), 10) || 0; out.stat.push({ who: per[1].replace(/^(?:Each other|Other) /, ''), other: /^(?:Each other|Other) /.test(per[1]), p: per[7] ? (/X/.test(per[5]) ? v(per[5].replace('X', '1')) : 0) : v(per[2]), t: per[7] ? (/X/.test(per[6]) ? v(per[6].replace('X', '1')) : 0) : v(per[3]), kw: [], per: per[4] || per[7] }); if (per[7] && /[1-9]/.test(per[5] + per[6])) out.stat.push({ who: per[1].replace(/^(?:Each other|Other) /, ''), other: /^(?:Each other|Other) /.test(per[1]), p: /X/.test(per[5]) ? 0 : v(per[5]), t: /X/.test(per[6]) ? 0 : v(per[6]), kw: [] }); } continue; }
      const q = /^(Each other |Other |Each |All )?(.*?\b(?:you control|[Ee]quipped creature|[Ee]nchanted creature|~)) (?:gets?|has|have) (.+)$/.exec(p.replace(/^(Equipped|Enchanted) creature/, m0 => m0)); if (!q || /until|for each|where|as long as|unless|if /.test(p)) continue; const pt = /([+−-]\d+)\/([+−-]\d+)/.exec(q[3]), kw = KW.filter(k => new RegExp(`\\b${k}\\b`, 'i').test(q[3].replace(/"[^"]*"/g, ''))); if (pt || kw.length) out.stat.push({ who: q[2], other: /other/i.test(q[1] || ''), p: pt ? parseInt(pt[1].replace('−', '-'), 10) : 0, t: pt ? parseInt(pt[2].replace('−', '-'), 10) : 0, kw }); }
  }
  kept.set(f, out); return out;
}
const KW = ['flying', 'first strike', 'double strike', 'deathtouch', 'haste', 'hexproof', 'shroud', 'indestructible', 'lifelink', 'menace', 'reach', 'trample', 'vigilance', 'infect', 'ward', 'defender'];
function price(c) { return { mana: (c.match(/\{[^}]+\}/g) || []).filter(x => !/^\{[TQE]\}$/.test(x)).join(''), tap: /\{T\}/.test(c), sac: /Sacrifice ~/.test(c), life: num((/Pay (\w+) life/.exec(c) || [])[1]) || 0, also: /Discard|Sacrifice (?!~)|Remove|Exile|Tap (?!~)|Reveal|Return|Mill/.test(c) }; }

// What has to happen for an ability to trigger.
function when(c) {
  const out = []; let m;
  if ((m = /^the beginning of (.+)$/.exec(c))) { const w = m[1], step = /upkeep/.test(w) ? 'upkeep' : /draw step/.test(w) ? 'draw' : /combat/.test(w) ? 'combat' : /end step/.test(w) ? 'end' : /main phase/.test(w) ? 'main' : null; if (step && !/enchanted player|next/.test(w)) out.push({ k: 'step', step, who: /\byour?\b/.test(w) && !/each/.test(w) ? 'you' : /opponent/.test(w) ? 'foe' : 'any' }); return out; }
  const who = w => (/^you/.test(w) ? 'you' : /opponent/.test(w) ? 'foe' : /another/.test(w) ? 'foe' : 'any');
  if (/^you cast this spell/.test(c)) return [{ k: 'cast', self: true, who: 'you' }];
  if ((m = /^(you|an opponent|a player|another player|each opponent) casts? (?:or cop(?:y|ies) )?(.+)$/.exec(c))) { const nth = /\b(first|second|third)\b/.exec(m[2])?.[1]; out.push({ k: 'cast', who: who(m[1]), what: m[2].replace(/\bspells?\b.*$/, x => (/mana value|power/.test(x) ? x : 'spell')), nth: { first: 1, second: 2, third: 3 }[nth] }); }
  else if ((m = /^(you|an opponent|a player|another player) draws? (.+)$/.exec(c))) out.push({ k: 'draw', who: who(m[1]), nth: { first: 1, second: 2, third: 3 }[/\b(first|second|third)\b/.exec(m[2])?.[1]], each: /^a card/.test(m[2]), extra: /except the first/.test(m[2]) });
  else if ((m = /^(you|an opponent|a player) gains? life/.exec(c))) out.push({ k: 'gain', who: who(m[1]) });
  else if ((m = /^(you|an opponent|a player|one or more opponents) loses? life/.exec(c))) out.push({ k: 'lose', who: who(m[1]) });
  else if ((m = /^(you|an opponent|a player) (sacrifices?|discards?) (.+)$/.exec(c))) out.push({ k: /^sac/.test(m[2]) ? 'sac' : 'discard', who: who(m[1]), what: m[3] });
  else if (/^you attack\b/.test(c)) out.push({ k: 'charge', who: 'you', what: /with (?:one|two|three) or more (.+)/.exec(c)?.[1], n: num(/with (one|two|three) or more/.exec(c)?.[1]) || 1 });
  else if ((m = /^(.+?) (enters?|dies?|attacks?|leaves?|deals? combat damage to|deals? damage to|is put into a graveyard from|are put into a graveyard from|blocks?|becomes tapped)\b(.*)$/.exec(c))) {
    const what = m[1], all = m[2] + m[3]; const add = k => out.push({ k, what, once: /one or more/.test(what) }); if (/\benters?\b/.test(all)) add('enter'); if (/\bdies?\b|graveyard from the battlefield|graveyard from/.test(all) && !/graveyard from (?!the battlefield)/.test(all)) add('die'); if (/\battacks?\b/.test(all)) { add('attack'); if (/alone/.test(all)) out.at(-1).alone = true; } if (/\bleaves?\b/.test(all) && !/graveyard/.test(all)) add('leave'); if (/deals? (combat )?damage to (a player|an opponent|one or more|that player|one of your opponents)/.test(all)) add('hit'); if (/\bblocks?\b/.test(all)) add('block'); if (/you control/.test(m[3]) || /under your control/.test(m[3])) out.forEach(o => { o.mine = true; }); if (/an opponent('s)? control/.test(m[3])) out.forEach(o => { o.foe = true; });
  }
  return out;
}

// Does this card or spell fit a description such as "another Goblin you control"?
const SINGLE = { Elves: 'Elf', Wolves: 'Wolf', Dwarves: 'Dwarf', Werewolves: 'Werewolf', Faeries: 'Faerie', Zombies: 'Zombie', Harpies: 'Harpy', Mercenaries: 'Mercenary', Allies: 'Ally' };
export function fits(s, src, what, c) {
  if (what == null) return true; let w = what.replace(/^(?:one or more|each|all|a|an) /i, ''); const same = c.iid === src.iid; if (w === '~') return same; if (/^~ or (another|one or more other|a) /.test(w)) { if (same) return true; w = w.replace(/^~ or /, ''); } else if (/^~/.test(w)) return same;
  if (/^(equipped|enchanted) (creature|permanent|artifact|land)/i.test(w)) return !!src.att && c.iid === src.att; if (/\b(another|other)\b/i.test(w) && same) return false; if (/dealt damage by|chosen|named|you own but/.test(w)) return false;
  if (/you control|your control/.test(w) && c.ctrl !== src.ctrl) return false; if (/opponents? controls?|your opponents|you don['’]t control/.test(w) && c.ctrl === src.ctrl) return false;
  const T = typ(s, c), t = T.toLowerCase(), col = s.defs[c.def]?.colors || []; if (/\bnontoken\b/.test(w) ? c.token : /\btokens?\b/.test(w) && !c.token) return false; if (/\blegendary\b/.test(w) && !/Legendary/.test(T)) return false; if (/\bhistoric\b/.test(w) && !/Legendary|Artifact|Saga/.test(T)) return false; if (/\bmulticolored\b/.test(w) && col.length < 2) return false; if (/\bcolorless\b/.test(w) && col.length) return false; if (/\bcommanders?\b/.test(w) && !c.commander) return false; if (/\bbasic\b/.test(w) && !/Basic/.test(T)) return false;
  let m; const pt = m0 => parseInt(face(s, c)[m0 === 'power' ? 'p' : 't'], 10) || 0; if ((m = /with (power|toughness) (\d+) or (greater|less)/.exec(w)) && (m[3] === 'greater' ? pt(m[1]) < +m[2] : pt(m[1]) > +m[2])) return false; if ((m = /with mana value (\d+) or (greater|less)/.exec(w))) { const v = s.defs[c.def]?.cmc || 0; if (m[2] === 'greater' ? v < +m[1] : v > +m[1]) return false; } if ((m = /\bwith (flying|trample|haste|deathtouch|lifelink|defender|first strike)/.exec(w)) && !has(s, c, m[1])) return false; if (/with a \+1\/\+1 counter/.test(w) && !c.counters?.['+1/+1']) return false;
  const core = w.replace(/ (you control|under your control|an opponent controls|your opponents control|you don['’]t control|with|that|you own|on the battlefield)\b.*$/, '').replace(/\b(another|other|nontoken|token|tokens|legendary|historic|multicolored|colorless|basic|untapped|tapped|attacking|your|first|second|third|their)\b/gi, ' ');
  return core.split(/,? (?:and\/or|or|and) |, /).some(alt => alt.trim().split(/\s+/).filter(Boolean).every(q => { const z = q.replace(/s$/, ''), lz = z.toLowerCase(); if (/^(permanent|card|spell|the|a|an|of|those|these)$/i.test(lz)) return true; if (/^non/i.test(q)) { const r = q.replace(/^non-?/i, '').replace(/s$/, ''); return HUE[r] ? !col.includes(HUE[r]) : !new RegExp(`\\b${esc(r)}\\b`, 'i').test(T); } if (lz === 'sorcerie') return t.includes('sorcery'); if (CORE.includes(lz)) return t.includes(lz); if (HUE[lz]) return col.includes(HUE[lz]); if (/^[A-Z]/.test(q)) return new RegExp(`\\b(${esc(q)}|${esc(z)}|${esc(SINGLE[q] || z)})\\b`).test(T) || !!s.defs[c.def]?.kw?.includes('Changeling'); return true; }));
}

// ---- always-on effects ------------------------------------------------------
// Power, toughness and keywords that other cards give this one.
// The few cards whose text changes others, found once for each move. Every creature asks about them, and there may be thousands.
const lords = new WeakMap(); export const recount = s => { lords.delete(s.cards); forget(s); };
const sources = s => { let l = lords.get(s.cards); if (!l) lords.set(s.cards, l = Object.values(s.cards).filter(q => s.defs[q.def]?.faces?.some(f => read(f).stat.length))); return l; };
export function boosts(s, c) {
  const out = { p: 0, t: 0, kw: new Set() }; if (c.zone !== 'battlefield' || !/Creature/.test(typ(s, c)) && !c.down) return out;
  for (const q of sources(s)) { if (s.cards[q.iid] !== q || q.zone !== 'battlefield' || q.hidden || q.down || q.phased) continue; const st = read(face(s, q)).stat; if (!st.length) continue; for (const x of st) { if (x.other && q.iid === c.iid) continue; const hit = /^equipped|^enchanted/i.test(x.who) ? q.att === c.iid : x.who === '~' ? q.iid === c.iid && !!(x.p || x.t) : fits(s, q, x.who, c), many = !hit ? 0 : x.per ? amount(s, q.ctrl, q, x.per) || 0 : 1; if (hit) { out.p += x.p * many; out.t += x.t * many; x.kw.forEach(k => out.kw.add(k)); } } }
  return out;
}
export function has(s, c, k) { if (c.down) return false; k = k.toLowerCase(); if (c.kw) return c.kw.some(x => x.toLowerCase() === k); return !!(s.defs[c.def]?.kw?.some(x => x.toLowerCase() === k) || c.counters?.[k] || (c.zone === 'battlefield' && boosts(s, c).kw.has(k))); }

// ---- triggers ---------------------------------------------------------------
// `news` lists what just happened. Returns the abilities that trigger, in the order they go on the stack:
// the player whose turn it is goes first, then around the table, so theirs resolve last.
export function triggers(s, news) {
  const got = [], first = s.order.indexOf(s.turn.active), rank = id => (s.order.indexOf(id) - first + s.order.length) % s.order.length, field = Object.values(s.cards).filter(c => c.zone === 'battlefield' && !c.down && !s.players[c.ctrl]?.out), gone = news.filter(n => n.k === 'leave').map(n => n.c).filter(c => !c.down), seen = new Set();
  const push = (src, t, n) => { const once = t.when.some(w => w.once || w.k === 'charge') ? src.iid + t.text : null; if (once && seen.has(once)) return; if (once) seen.add(once); got.push({ src: src.iid, def: src.def, face: src.face || 0, by: src.ctrl, name: cardName(s, src), text: tell(s, src, t.text), does: t.does, about: n.c && n.c.iid !== src.iid ? cardName(s, n.c) : null }); };
  const who = (w, src, pid) => w === 'any' || w == null || (w === 'you' ? pid === src.ctrl : pid !== src.ctrl);
  const check = (src, t, left) => { for (const n of news) for (const w of t.when) {
    if (w.k === 'step') { if (n.k !== 'step' || n.step !== w.step || left || !who(w.who, src, n.pid)) continue; push(src, t, n); break; }
    if (w.k === 'cast') { if (n.k !== 'cast' || !who(w.who, src, n.pid) || left) continue; if (w.self ? n.c.iid !== src.iid : n.c.iid === src.iid || !fits(s, src, w.what, n.c) || w.nth && n.nth !== w.nth) continue; push(src, t, n); break; }
    if (['draw', 'gain', 'lose'].includes(w.k)) { if (n.k !== w.k || !who(w.who, src, n.pid) || left) continue; if (w.k === 'draw' && (w.nth ? !(n.from < w.nth && n.to >= w.nth) : w.extra && n.step)) continue; for (let i = 0; i < (w.k === 'draw' && w.each ? Math.min(12, n.n) : 1); i++) push(src, t, n); break; }
    if (w.k === 'sac' || w.k === 'discard') { if (n.k !== w.k || !who(w.who, src, n.pid) || !fits(s, src, w.what?.replace(/ cards?$/, ' card'), n.c)) continue; push(src, t, n); break; }
    if (w.k === 'charge') { if (n.k !== 'charge' || n.pid !== src.ctrl || left || n.list.filter(c => fits(s, src, w.what, c)).length < w.n) continue; push(src, t, n); break; }
    if (w.k === 'die' || w.k === 'leave') { if (n.k !== 'leave' || w.k === 'die' && n.to !== 'graveyard') continue; } else if (n.k !== w.k || left && n.c.iid !== src.iid) continue;
    if (left && w.k !== 'die' && w.k !== 'leave') continue; if (w.mine && n.c.ctrl !== src.ctrl || w.foe && n.c.ctrl === src.ctrl || w.alone && !n.alone) continue; if (!fits(s, src, w.what, n.c)) continue; push(src, t, n); break;
  } };
  for (const c of field) for (const t of read(face(s, c)).trig) if (!t.when[0].self) check(c, t, false); for (const c of gone) for (const t of read(face(s, c)).trig) check(c, t, true); for (const n of news) if (n.k === 'cast') for (const t of read(face(s, n.c)).trig) if (t.when[0].self) push(n.c, t, n);
  return got.sort((a, b) => rank(a.by) - rank(b.by)).slice(0, 1000);
}
export const tell = (s, c, t) => t.replace(/^~/, cap(cardName(s, c))).replace(/~/g, cardName(s, c));

// ---- effects the table can carry out by itself --------------------------------
// Returns the actions for a text when every part of it is understood, otherwise null.
export function effects(text, def, defs, self) {
  const t = String(text || '').replace(/\([^)]*\)/g, '').replace(/([^.])\n/g, '$1. ').replace(/\s+/g, ' ').trim(), acts = []; if (!t || /\b(if|unless|may|for each|equal to|where|X|target|choose|chosen|up to|instead|until|additional|except|any number|another|copy|that many|rather)\b/.test(t) || /•/.test(t)) return null;
  const W = '(a|an|one|two|three|four|five|six|seven|eight|nine|ten|\\d+)', R = (r, f) => { const m = new RegExp('^' + r + '$', 'i').exec(part); if (m) f(m); return !!m; }; let part, k = 0;
  for (part of t.split(/\. |, then |, and |; | and (?=you |each |draw|gain|lose|create|scry|put |mill|proliferate|surveil|investigate)/)) {
    part = part.replace(/^(then|and|you) /i, '').replace(/^you /i, '').replace(/\.$/, '').trim(); if (!part) continue;
    const ok = R(`draws? ${W} cards?`, m => acts.push({ a: 'draw', n: num(m[1]) })) || R(`gains? ${W} life`, m => acts.push({ a: 'life', d: num(m[1]) })) || R(`loses? ${W} life`, m => acts.push({ a: 'life', d: -num(m[1]) })) || R(`each opponent loses ${W} life`, m => acts.push({ a: 'lifeEach', d: -num(m[1]) })) || R(`(?:~|it|this spell) deals ${W} damage to each opponent`, m => acts.push({ a: 'lifeEach', d: -num(m[1]) })) || R(`each player draws ${W} cards?`, m => acts.push({ a: 'drawEach', n: num(m[1]) }))
      || R(`(scry|surveil) (\\d+)`, m => acts.push({ a: 'peek', mode: m[1].toLowerCase(), n: +m[2] })) || R(`mills? ${W} cards?`, m => acts.push({ a: 'mill', n: num(m[1]) })) || R('proliferate', () => acts.push({ a: 'proliferate' })) || R('become the monarch', () => acts.push({ a: 'crown', kind: 'monarch' })) || R('take the initiative', () => acts.push({ a: 'crown', kind: 'initiative' })) || R(`untap ~`, () => self && acts.push({ a: 'tap', iids: [self], v: false }))
      || R(`put ${W} \\+1/\\+1 counters? on (~|it|each creature you control)`, m => acts.push({ a: 'counter', iids: /each/.test(m[2]) ? 'creatures' : [self], kind: '+1/+1', d: num(m[1]) })) || R(`put ${W} \\+1/\\+1 counters? on each ((?:other )?[^.,]+? you control)`, m => (kind(m[2]) ? acts.push({ a: 'counter', each: m[2], kind: '+1/+1', d: num(m[1]) }) : (part = null))) || R('investigate', () => { const d = tok('Clue'); d ? acts.push({ a: 'token', defId: d, n: 1 }) : (part = null); }) || R(`create ${W} (.+?) tokens?(?: with .+)?`, m => { const d = tok(m[2]); if (d) acts.push({ a: 'token', defId: d, n: num(m[1]), tapped: /\btapped\b/.test(m[2]) }); else part = null; });
    if (!ok || part === null) return null; if (++k > 5) return null;
  }
  return acts.length ? acts : null;
  function tok(n) { const l = (def?.tokens || []).map(i => defs[i]).filter(Boolean); return (l.find(d => n.toLowerCase().includes(d.name.toLowerCase())) || (l.length === 1 ? l[0] : null))?.id; }
}

// ---- mana -------------------------------------------------------------------
function manaOf(type, lines) {
  let c = '', n = 0, sac = false; for (const [k, v] of Object.entries(BASIC)) if (type.includes(k)) { c += v; n = 1; } if (!/Land|Artifact|Creature|Enchantment|Planeswalker/.test(type)) return null;
  for (const l of lines) { const m = /^(?:[A-Z][\w' ]+ — )?([^".]*?\{T\}[^".:]*): Add (.+?)(?:\.|$)/.exec(l) || /^(Sacrifice ~[^:]*): Add (.+?)(?:\.|$)/.exec(l); if (!m) continue; const a = m[2], sy = (a.match(/\{([WUBRGC])\}/g) || []).map(x => x[1]), either = / or /.test(a); if (/any (?:one )?color|any type|commander's color|commander’s color|that color|chosen color/.test(a)) { c += 'WUBRG'; n = Math.max(n, num(a.split(' ')[0]) || 1); } else if (sy.length) { c += sy.join(''); n = Math.max(n, either ? 1 : sy.length - (/\{\d\}/.test(m[1]) ? 1 : 0)); } else { n = Math.max(n, 1); c += 'C'; } if (/Sacrifice ~/.test(m[1])) sac = true; }
  return n ? { c: [...new Set(c)].join(''), n: Math.max(1, n), sac } : null;
}
export const makesMana = (s, c) => (c.down || c.hidden ? null : read(face(s, c)).mana);
const sick = (s, c) => c.sick && /Creature/.test(typ(s, c)) && !has(s, c, 'haste');
export function pips(cost) { const out = { gen: 0, need: [], x: 0, phy: 0 }; for (const m of String(cost || '').matchAll(/\{([^}]+)\}/g)) { const q = m[1]; if (/^\d+$/.test(q)) out.gen += +q; else if (q === 'X') out.x++; else if (/P/.test(q)) out.need.push({ c: q.replace(/[^WUBRG]/g, ''), phy: true }); else if (/^2\//.test(q)) out.need.push({ c: q[2], two: true }); else if (/[WUBRGC]/.test(q)) out.need.push({ c: q.replace(/[^WUBRGC]/g, '') }); else if (q === 'S') out.gen++; } return out; }
// Works out what to tap for a cost. Uses mana you already made first, then lands, then everything else.
export function pay(s, pid, cost, { extra = 0, x = 0, skip = [], cut = 0 } = {}) {
  const p = s.players[pid], k = pips(cost), units = []; let gen = Math.max(0, k.gen + extra + k.x * x - cut); /* what a spell costs less comes off everything that isn't colored, X and commander tax included */
  for (const [i, m] of (p.pool || []).entries()) units.push({ c: m.c, pool: i, w: 0 });
  const src = p.zones.battlefield.map(i => s.cards[i]).filter(c => c && !c.tapped && !c.hidden && !skip.includes(c.iid) && makesMana(s, c) && !sick(s, c)); for (const c of src) { const m = makesMana(s, c), land = /Land/.test(typ(s, c)); for (let j = 0; j < m.n * (c.n || 1); j++) units.push({ c: m.c, iid: c.iid, sac: m.sac, w: (land ? 1 : /Creature/.test(typ(s, c)) ? 30 : 12) + (m.sac ? 60 : 0) + m.c.length }); }
  const have = units.length, total = gen + k.need.length, owner = Array(units.length).fill(-1), order = units.map((_, i) => i).sort((a, b) => units[a].w - units[b].w); let life = 0; const lack = [];
  const find = (j, seen) => { for (const i of order) if (!seen.has(i) && [...k.need[j].c].some(z => units[i].c.includes(z))) { seen.add(i); if (owner[i] < 0 || find(owner[i], seen)) { owner[i] = j; return true; } } return false; };
  k.need.forEach((q, j) => { if (find(j, new Set())) return; if (q.phy) life += 2; else if (q.two) gen += 2; else lack.push(q.c[0]); });
  const used = new Set(units.filter((u, i) => owner[i] >= 0 && u.iid).map(u => u.iid)), rest = order.filter(i => owner[i] < 0).sort((a, b) => (used.has(units[b].iid) - used.has(units[a].iid)) || units[a].w - units[b].w); let left = gen; for (const i of rest) { if (!left) break; owner[i] = 99; left--; }
  const spent = units.filter((_, i) => owner[i] >= 0), tap = [...new Set(spent.filter(u => u.iid).map(u => u.iid))], ok = !lack.length && !left;
  // What a tapped source makes beyond the cost stays available until the step ends.
  const over = ok ? units.filter((u, i) => owner[i] < 0 && u.iid && tap.includes(u.iid)).map(u => ({ c: u.c })) : [];
  return { ok, tap, life, over, pool: spent.filter(u => u.pool != null).map(u => u.pool), have, total: total - (k.need.filter(q => q.phy).length ? life / 2 : 0), lack: [...new Set(lack)], sac: tap.filter(i => makesMana(s, s.cards[i]).sac) };
}
// How much less a spell costs because of cards in play, and whether it has its own way of being paid for.
function discount(s, pid, c, f = face(s, c)) {
  const off = rebate(s, pid, c, f); let cut = off.cut, loose = !off.sure; const own = f.text || ''; if (/\b(convoke|delve|improvise|emerge|evoke|overload|spectacle|dash|prowl|miracle|madness|suspend|foretell|morph|disguise|plot|bestow|mutate|casualty)\b/i.test(own) || /costs? up to .{0,20} less|without paying|rather than pay|as an additional cost/i.test(own)) loose = true;
  for (const i of s.players[pid].zones.battlefield) { const q = s.cards[i]; if (!q || q.hidden || q.down) continue; for (const l of read(face(s, q)).lines) { const m = /^(.*?)\bspells? (?:of the chosen type )?(?:you cast )?(?:from .{3,30} )?costs? \{(\d)\} less/.exec(l); if (m) { if (/chosen/.test(l)) loose = true; else if (fits(s, { ...q, iid: '-' }, m[1].trim() ? m[1] + 'spell' : 'spell', { ...c, ctrl: pid })) cut += +m[2]; } else if (/without paying (its|their) mana cost/.test(l)) loose = true; } }
  return { cut, loose };
}
export function price4(s, pid, c, o = {}) { const p = s.players[pid], f = s.defs[c.def]?.faces[o.face || 0] || face(s, c), d = o.down ? { cut: 0, loose: false } : discount(s, pid, c, f), tax = c.zone === 'command' ? 2 * (p.tax?.[c.iid] || 0) : 0; return { cost: o.down ? '{3}' : f.cost, extra: tax, x: o.x || 0, ...d }; }

// How high X can go with what's untapped. `sure` is false when a card in play may change the price or the mana in a way that isn't counted here.
const ODD = /\badd\b[^.]*\b(for each|equal to|amount|twice|that much|additional|X)\b|spend this mana only|tap[^.]* for mana,[^.]*\badds?\b/i, DEAR = /costs? (up to )?\{?\w+\}? more|costs? \{?\w+\}? more/i;
const text4 = (s, i) => (s.cards[i].hidden || s.cards[i].down ? '' : face(s, s.cards[i]).text || '');
// The same table with the mana already made as a pool, and whether nothing lies in play that changes prices or mana in a way that isn't counted here.
const pooled = (s, pid) => { const p = s.players[pid]; return p.pool || !p.mana ? s : { ...s, players: { ...s.players, [pid]: { ...p, pool: Object.entries(p.mana).flatMap(([k, n]) => Array(Math.min(n, 999)).fill({ c: k })) } } }; }, plainly = (s, pid) => !s.players[pid].zones.battlefield.some(i => ODD.test(text4(s, i))) && !s.order.some(id => s.players[id].zones.battlefield.some(i => DEAR.test(text4(s, i))));
export function mostX(s, pid, c, o = {}) {
  const t = pooled(s, pid), q = price4(t, pid, c, o), k = pips(q.cost).x, at = x => pay(t, pid, q.cost, { ...q, x }), r = at(0);
  let x = k && r.ok ? Math.floor((r.have + q.cut) / k) : 0; while (x > 0 && !at(x).ok) x--; return { have: r.have, x, ok: r.ok, sure: !!k && !q.loose && plainly(s, pid) };
}
// One way to use a card, at its own price: what's missing to pay for it, in a few words. Nothing when it can be paid, or when it isn't certain.
export function unpaid(s, pid, c, way) {
  const t = pooled(s, pid), f = s.defs[c.def]?.faces[way.face || 0] || face(s, c), q = way.own ? { cut: 0, extra: 0 } : price4(t, pid, c, { face: way.face, down: way.down }); if (way.loose || !way.own && !way.down && (/\b(convoke|delve|improvise|assist|affinity|undaunted)\b|costs? .{0,30}less|without paying|rather than pay|additional cost/i.test(f.text || '') || discount(t, pid, c, { ...f, text: '' }).loose) || !plainly(s, pid)) return '';
  const r = pay(t, pid, way.cost, { cut: q.cut, extra: q.extra }); return r.ok ? '' : r.have < r.total ? `Needs ${r.total} mana. You can make ${r.have}.` : r.lack.length ? `You can’t make ${list(r.lack.map(x => HUES[x]))} mana for it.` : 'You can’t pay for this right now.';
}

// ---- why something can't be done ----------------------------------------------
const list = a => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : a[0]);
const fieldSays = (s, pid, re) => s.players[pid].zones.battlefield.some(i => { const c = s.cards[i]; return c && !c.hidden && !c.down && read(face(s, c)).lines.some(l => re.test(l)); });
function slowTime(s, pid, what) {
  const t = s.turn, who = s.players[t.active]?.name; if (t.active !== pid) return `It’s ${who}’s turn. You can only ${what} on your own turn.`; if (s.stack.length) return `Something is still on the stack. ${cap(what)} once it has resolved.`;
  if (t.phase < 3) return `It’s still your ${['untap step', 'upkeep', 'draw step'][t.phase]}. ${cap(what)} in a main phase.`; if (t.phase === 4) return `You’re in combat. ${cap(what)} in a main phase, before or after it.`; if (t.phase === 6) return `It’s your end step. ${cap(what)} in a main phase.`; return null;
}
// Returns the reason an action breaks the rules, or null when it's fine.
// The rest of the ways to slip past a blocker. A creature the rules engine describes says so in its own words, which win over the printed card.
function dodges(s, at, c, n, nm) {
  const cd = s.defs[c.def], hue = c.down ? [] : cd?.colors || [], art = /Artifact/.test(typ(s, c)), q = c.pt ? c.pt[0] : parseInt(face(s, c).p, 10) || 0, Q = at.pt ? at.pt[0] : parseInt(face(s, at).p, 10) || 0, mine = s.defs[at.def]?.colors || [], says = x => x.text != null && x.pt ? x.text.split(/\n/) : [], more = says(at).filter(l => /can['’]t be blocked/i.test(l));
  if (more.some(l => /can['’]t be blocked(?: this turn)?\.?\)?$/i.test(l) && !/except|by |unless|as long/i.test(l))) return `${n} can’t be blocked.`; if (says(c).some(l => /can['’]t (?:attack or )?block(?: this turn)?\.?$/i.test(l) && !/unless|as long/i.test(l))) return `${nm} can’t block.`;
  if (has(s, at, 'shadow') !== has(s, c, 'shadow')) return has(s, at, 'shadow') ? `${n} has shadow. Only creatures with shadow can block it.` : `${nm} has shadow, so it can only block creatures with shadow.`; if (has(s, at, 'horsemanship') && !has(s, c, 'horsemanship')) return `${n} has horsemanship. Only creatures with horsemanship can block it.`;
  if (has(s, at, 'fear') && !art && !hue.includes('B')) return `${n} has fear. Only artifact creatures and black creatures can block it.`; if (has(s, at, 'intimidate') && !art && !hue.some(x => mine.includes(x))) return `${n} has intimidate. Only artifact creatures and creatures that share a color with it can block it.`; if (has(s, at, 'skulk') && q > Q) return `${n} has skulk, so creatures with more power can’t block it.`;
  return shielded(s, at, c) ? `${n} is protected from ${nm}, so ${nm} can’t block it.` : null;
}
// "Protection from red" means no damage from red things, and no red blockers.
export function shielded(s, c, from) {
  const text = s.defs[c.def]?.faces[c.face || 0]?.text || '', l = c.kw ? c.kw.map(x => String(x).toLowerCase()) : c.down ? [] : [...text.toLowerCase().matchAll(/protection from ([a-z]+(?:,? (?:and )?from [a-z]+)*)/g)].flatMap(m => m[1].split(/,? (?:and )?from /).map(x => 'protection from ' + x)), col = from.down ? [] : s.defs[from.def]?.colors || [];
  return l.some(x => { const m = /^protection from (?:from )?(.+)$/.exec(x), w = m?.[1]; return !!m && (w === 'everything' || w === 'creatures' || col.includes(HUE[w]) || w === 'all colors' && col.length > 0 || w === 'multicolored' && col.length > 1 || w === 'monocolored' && col.length === 1); });
}
export function whyNot(s, pid, a) {
  const p = s.players[pid], c = s.cards[a?.iid] || s.cards[a?.iids?.[0]], nm = c && !c.hidden ? cardName(s, c) : ''; if (!p || s.status !== 'playing') return null;
  if (a.a === 'cast' && c) {
    const f = s.defs[c.def]?.faces[a.face || 0] || {}, T = a.down ? 'Creature' : f.type || '', fast = !a.down && (/Instant/.test(T) || s.defs[c.def]?.kw?.includes('Flash') || /^Flash\b/m.test(f.text || '')) || fieldSays(s, pid, /as though (they|it) had flash/); if (/Land/.test(T) && !a.down) return `${nm} is a land, so it’s played, not cast.`;
    const kind = /Sorcery/.test(T) ? 'sorceries' : /Creature/.test(T) ? 'creatures' : /Planeswalker/.test(T) ? 'planeswalkers' : /Artifact/.test(T) ? 'artifacts' : /Enchantment/.test(T) ? 'enchantments' : 'this'; if (!fast) { const w = slowTime(s, pid, 'cast ' + kind); if (w) return w; }
    if (c.zone === 'graveyard' && !/flashback|escape|disturb|jump-start|aftermath|retrace|encore|cast .{0,40}from your graveyard|from your graveyard/i.test(f.text || '') && !fieldSays(s, pid, /(cast|play) .{0,80}from your graveyard/)) return `${nm} is in the graveyard, and nothing lets you cast it from there.`; if (c.zone === 'exile' && c.owner !== pid) return null;
    const no = !a.down && counters(s, pid, c, f); if (no?.sure && !no.list.length) return s.stack.length ? `${nm} can only counter ${/^[aeiou]/.test(no.what) ? 'an' : 'a'} ${no.what}. There’s none on the stack.` : `${nm} counters ${/abilit/.test(no.what) ? 'something on the stack' : 'a spell'}, and there’s nothing on the stack.`; if (no?.sure && a.aim && !no.list.some(q => q.iid === a.aim)) return `${nm} can’t counter that. It has to be ${/^[aeiou]/.test(no.what) ? 'an' : 'a'} ${no.what}.`;
    const q = price4(s, pid, c, a), r = pay(s, pid, q.cost, q); if (!r.ok && !q.loose && c.zone !== 'graveyard' && c.zone !== 'exile') return short(nm, q, r); return null;
  }
  if (a.a === 'move' && a.to === 'battlefield' && c?.zone === 'hand' && c.owner === pid && /Land/.test(typ(s, c))) { const w = slowTime(s, pid, 'play lands'); if (w) return w; let n = 1; for (const i of p.zones.battlefield) for (const l of read(face(s, s.cards[i])).lines) { const m = /play (an|one|two|three) additional lands?/.exec(l); if (m) n += num(m[1]); } if (p.lands >= n) return n > 1 ? `You’ve already played ${p.lands} lands this turn.` : 'You’ve already played a land this turn.'; }
  if (a.a === 'attack') {
    if (s.turn.active !== pid) return `It’s ${s.players[s.turn.active]?.name}’s turn. You can only attack on your own.`; if (s.stack.length) return 'Something is still on the stack. Attack once it has resolved.'; if (s.turn.phase < 3) return 'It’s too early in the turn to attack.'; if (s.turn.phase > 4) return 'Combat is over for this turn.';
    for (const { iid } of a.list || []) { const q = s.cards[iid]; if (!q || q.ctrl !== pid) continue; const n = cardName(s, q); if (!/Creature/.test(typ(s, q))) return `${n} isn’t a creature, so it can’t attack.`; if (q.tapped) return `${n} is tapped, so it can’t attack.`; if (sick(s, q)) return `${n} came in this turn, so it can’t attack until your next one.`; if (has(s, q, 'defender')) return `${n} has defender, so it can’t attack.`; if (read(face(s, q)).lines.some(l => /^~ can['’]t attack(?: or block)?\.?$/.test(l))) return `${n} says it can’t attack.`; }
  }
  if (a.a === 'block' && c && !a.off) {
    const at = s.cards[a.attacker], x = s.combat.find(q => q.iid === a.attacker); if (!at || !x) return `Tap a creature that’s attacking.`; const n = cardName(s, at); if (x.target !== pid && s.cards[x.target]?.ctrl !== pid) return `${n} isn’t attacking you, so you can’t block it.`; if (!/Creature/.test(typ(s, c))) return `${nm} isn’t a creature, so it can’t block.`; if (c.tapped) return `${nm} is tapped, so it can’t block.`;
    if (has(s, at, 'flying') && !has(s, c, 'flying') && !has(s, c, 'reach')) return `${n} is flying. ${nm} can only block it with flying or reach.`; const L = read(face(s, at)).lines; if (L.some(l => /^~ can['’]t be blocked\.?$/.test(l)) || s.defs[at.def]?.kw?.includes('Unblockable')) return `${n} can’t be blocked.`; if (read(face(s, c)).lines.some(l => /^~ can['’]t (attack or )?block\.?$/.test(l))) return `${nm} says it can’t block.`; const m = L.map(l => /^~ can['’]t be blocked by creatures with power (\d+) or (less|greater)/.exec(l)).find(Boolean), pw = parseInt(face(s, c).p, 10) || 0; if (m && (m[2] === 'less' ? pw <= +m[1] : pw >= +m[1])) return `${n} can’t be blocked by creatures with power ${m[1]} or ${m[2]}.`;
    return dodges(s, at, c, n, nm);
  }
  if (a.a === 'tap' && a.v !== false && c?.zone === 'battlefield' && a.iids.length === 1 && !c.tapped && c.ctrl === pid && sick(s, c) && /\{T\}/.test(face(s, c).text || '')) return `${nm} came in this turn, so it can’t use its tap ability until your next one.`;
  if (a.a === 'activate' && c) {
    const k = read(face(s, c)).acts[a.k]; if (!k) return null; if (c.zone !== 'battlefield') return `${nm} isn’t on the battlefield.`; if (k.slow) { const w = slowTime(s, pid, k.attach ? 'equip' : 'use that'); if (w) return w; }
    if (k.loy != null) { if (c.used === s.turn.n) return `${nm} has already used an ability this turn.`; if (k.loy < 0 && (c.counters.loyalty || 0) < -k.loy) return `${nm} has ${c.counters.loyalty || 0} loyalty, and that needs ${-k.loy}.`; } if (k.tap && c.tapped) return `${nm} is already tapped.`; if (k.tap && sick(s, c)) return `${nm} came in this turn, so it can’t use its tap ability until your next one.`; if (k.life && p.life < k.life) return `You don’t have ${k.life} life to pay.`;
    const r = pay(s, pid, k.mana, { x: a.x || 0, skip: k.tap ? [c.iid] : [] }); if (!r.ok) return short('That', { cost: k.mana, extra: 0, x: a.x || 0 }, r);
  }
  if ((a.a === 'move' && ['destroy', 'exile', 'bounce'].includes(a.how) || a.a === 'damage' || a.a === 'give') && a.aimed) { const q = s.cards[a.iid || a.iids?.[0] || a.targets?.[0]]; if (q && q.zone === 'battlefield') { const n = cardName(s, q); if (q.ctrl !== pid && has(s, q, 'hexproof')) return `${n} has hexproof, so you can’t target it.`; if (has(s, q, 'shroud')) return `${n} has shroud, so it can’t be targeted.`; if (a.how === 'destroy' && has(s, q, 'indestructible')) return `${n} is indestructible, so destroying it does nothing.`; } }
  if (a.a === 'combatDamage') { const w = choosing(s).filter(i => i !== pid); if (w.length) return `${list(w.map(i => s.players[i].name))} ${w.length > 1 ? 'are' : 'is'} still choosing blockers.`; if (s.stack.length) return 'Something is still on the stack. It has to resolve before damage.'; }
  if (a.a === 'phase') { if (s.turn.active !== pid) return `It’s ${s.players[s.turn.active]?.name}’s turn, so only they move it along.`; if (a.i < s.turn.phase) return 'Turns don’t go backwards. Use “Take back” if you moved on by mistake.'; if (s.stack.length) return 'Something is still on the stack. It has to resolve before the turn moves on.'; }
  if (a.a === 'nextTurn' && s.turn.active !== pid && !s.players[s.turn.active]?.out) return `It’s ${s.players[s.turn.active]?.name}’s turn. Only they can end it.`;
  if (a.a === 'nextTurn' && s.turn.active === pid) { if (s.stack.length) return 'Something is still on the stack. It has to resolve before the turn ends.'; if (s.combat.length) return 'Your attackers haven’t dealt damage yet.'; const h = p.zones.hand.length; if (h > 7 && !fieldSays(s, pid, /no maximum hand size/)) return `You have ${h} cards. Discard down to 7 before ending your turn.`; }
  return null;
}
function short(nm, q, r) { const gen = q.cut ? pips(q.cost).gen : 0, need = (q.cut ? String(q.cost).replace(/\{\d+\}/, gen > q.cut ? `{${gen - q.cut}}` : '') || '{0}' : String(q.cost || '')) + (q.extra ? ` plus {${q.extra}} commander tax` : ''); if (r.lack.length && r.have >= r.total) return `${nm} costs ${need}. You have enough mana, but nothing that makes ${list(r.lack.map(c => HUES[c]))}.`; return `${nm} costs ${need}, and you can make ${r.have ? r.have + ' mana' : 'no mana'} right now.`; }
// Players under attack who could still block and haven't said they're done.
export const choosing = s => s.order.filter(id => { const p = s.players[id]; return !p.out && (p.bot || p.connected) && !(s.turn.set || []).includes(id) && s.combat.some(a => a.target === id || s.cards[a.target]?.ctrl === id) && p.zones.battlefield.some(i => { const c = s.cards[i]; return !c.tapped && /Creature/.test(typ(s, c)) && !s.combat.some(a => a.blocks.includes(i)); }); });
// Fills in X and "for each" where the text says how to count them.
export function countX(s, pid, src, text, xv) {
  let t = String(text || ''), m; const count = w => amount(s, pid, src, w), n1 = w => (/^(?:the number of |your |twice )/.test(w) ? count(w) : null);
  if ((m = /,? where X is ~['’]s power/.exec(t)) && src) t = t.replace(m[0], '').replace(/\bX\b/g, Math.max(0, (parseInt(face(s, src).p, 10) || 0) + (src.counters?.['+1/+1'] || 0))); else if ((m = /,? where X is ([^.,;]+)(?=[.;]|$)/.exec(t))) { const n = n1(m[1]); if (n != null) t = t.replace(m[0], '').replace(/\bX\b/g, n); } else if (xv != null) t = t.replace(/\bX\b/g, xv);
  if ((m = /\b(draw|gain|lose|loses|create|mill) (a|an|one|two|three|\d+) ([^.]*?) for each (other )?([^.,;]+)(?=[.,;]|$)/.exec(t))) { const each = count((m[4] || '') + m[5]); if (each != null) { const n = num(m[2]) * each; t = t.replace(m[0], `${m[1]} ${n} ${m[3].replace(/\b(card|token)$/, '$1s')}`); } }
  return t;
}
