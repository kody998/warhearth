// How strong is this deck? Two answers: the official Commander bracket (1 to 5), and a finer power grade from 1 to 10.
// The bracket rules are the Commander Format Panel's, as of December 14, 2026. The grade was fitted to public decks whose owners said what bracket they play in.
import { rolesOf, isLand, isBasic } from './roles.js';
export const BRACKETS = [, ['Exhibition', 'Built around a theme, just for fun'], ['Battlecruiser', 'Slower games that build up over many turns'], ['Clash', 'Strong, focused decks with a few powerhouse cards'], ['High-Power', 'Fast, tuned decks with combos and explosive starts'], ['Unlimited', 'No limits. Built to win as fast as it can']];
// The official Game Changers. Fast mana is counted on its own: brackets 1 to 3 don't allow any.
const FAST = new Set(['Ancient Tomb', 'Chrome Mox', 'Gaea’s Cradle', 'Gemstone Caverns', 'Grim Monolith', 'Lion’s Eye Diamond', 'Mana Vault', 'Mishra’s Workshop', 'Mox Amber', 'Mox Diamond', 'Mox Opal', 'Serra’s Sanctum'].map(s => s.replace(/’/g, "'")));
let GC = new Set([...FAST, ...`Drannith Magistrate|Enlightened Tutor|Farewell|Humility|Smothering Tithe|Teferi's Protection|Cyclonic Rift|Displacer Kitten|Fierce Guardianship|Force of Will|Gifts Ungiven|Intuition|Mana Drain|Mystical Tutor|Narset, Parter of Veils|Rhystic Study|Thassa's Oracle|Ad Nauseam|Bolas's Citadel|Braids, Cabal Minion|Demonic Consultation|Demonic Tutor|Entomb|Griselbrand|Imperial Seal|Necropotence|Opposition Agent|Orcish Bowmasters|Tainted Pact|Tergrid, God of Fright|Vampiric Tutor|Gamble|Jeska's Will|Underworld Breach|Crop Rotation|Natural Order|Seedborn Muse|Survival of the Fittest|Sylvan Primordial|Worldly Tutor|Aura Shards|Grand Arbiter Augustin IV|Notion Thief|Field of the Dead|Glacial Chasm|The One Ring|The Tabernacle at Pendrell Vale`.split('|')]);
// The list changes a few times a year. The server looks it up and passes on the newest one.
export const setGameChangers = l => { if (l?.length > 30) { GC = new Set(l.map(first)); GCV++; seen = new WeakMap(); } };
export const gameChangers = () => [...GC];
// Cards that take everyone's lands away, or stop them from working.
const DENY = new Set(`Blood Moon|Winter Moon|Winter Orb|Magus of the Moon|Armageddon|Harbinger of the Seas|Back to Basics|Static Orb|Stasis|Contamination|Worldfire|Ruination|Worldslayer|Obliterate|Zhao, the Moon Slayer|Mana Breach|Storm Cauldron|Jokulhaups|Ravages of War|Decree of Annihilation|Overburden|Catastrophe|Cataclysm|Wildfire|Impending Disaster|Boom|Sunder|Fall of the Thran|Quicksilver Fountain|Hokori, Dust Drinker|Boil|Boiling Seas|Tectonic Break|Wake of Destruction|Epicenter|Devastation|Choke|Keldon Firebombers|Rising Waters|Apocalypse|Burning of Xinye|Destructive Force|Flashfires|Tsunami|Acid Rain|Death Cloud|Pox|Smokestack|Sway of the Stars|Limited Resources|Mana Vortex|Global Ruin|Bend or Break|Thoughts of Ruin|Raze the Effigy|Myojin of Infinite Rage|Razia's Purification|Soulscour|Infernal Darkness|Hall of Gemstone|Naked Singularity|Reality Twist|Root Maze|Kismet|Price of Glory|Tainted Aether|Urza's Sylex`.split('|')); for (const n of ['Kismet', 'Root Maze', 'Raze the Effigy', 'Tainted Aether', 'Price of Glory', 'Smokestack', 'Pox']) DENY.delete(n);
const first = n => String(n || '').split(' // ')[0], txt = d => (d.faces || []).map(f => f.text || '').join('\n').replace(/\([^)]*\)/g, ''), sum = (l, f) => l.reduce((n, x) => n + f(x), 0), clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---- what one card does for the deck
let seen = new WeakMap(); const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, X: 2 };
export function read(d) {
  if (seen.has(d)) return seen.get(d); const t = txt(d), name = first(d.name), land = isLand(d), v = d.cmc || 0, front = /\bLand\b/.test(d.faces?.[1]?.type || '') && !land ? txt({ faces: d.faces.slice(0, 1) }) : t, R = new Set(rolesOf(d)), type = (d.faces?.[0]?.type || ''), quick = /Instant/.test(type) || /\bflash\b/i.test(t.split('\n')[0]); let make = 0, how = null, m;
  // Mana it makes: 'rock' the turn it lands, 'dork' the turn after, 'fetch' puts a land out, 'burst' only once.
  if (!land) {
    const tap = /\{T\}[^:\n]*: Add ([^.\n]*)/.exec(front), n = s => clamp((/^(\{[^}]+\})+/.exec(s)?.[0].match(/\{/g) || []).length || NUM[(/\b(one|two|three|four|five|X)\b mana/.exec(s) || [])[1]] || (/amount|for each/.test(s) ? 2 : 1), 1, 5);
    if (tap && !/Sacrifice/i.test(/([^\n]*): Add/.exec(front)[1])) { make = n(tap[1].replace(/ or .*/, '')); how = /Creature/.test(type) ? 'dork' : /enters tapped/i.test(front) ? 'dork' : 'rock'; if (/doesn't untap during/.test(front)) how = 'burst'; }
    else if ((m = /(?:Sacrifice|Discard)[^:\n]*: Add ([^.\n]*)/i.exec(front)) && v <= 2 && /Artifact/.test(type)) { make = n(m[1]); how = 'burst'; }
    else if (/Instant|Sorcery/.test(type) && (m = /\bAdd (\{[^.\n]*|(?:two|three|four|five|X) mana[^.\n]*)/.exec(front))) { make = n(m[1]); how = 'burst'; }
    else if (/search your library for [^.]*\b(?:lands?|Plains|Island|Swamp|Mountain|Forest)\b[^.]*onto the battlefield|put [^.]*land[^.]*onto the battlefield/i.test(front) && v <= 5) { make = /two|up to two/i.test(/search your library for ([^.]*)/i.exec(front)?.[1] || '') && !/other into your hand|one onto the battlefield/i.test(front) ? 2 : 1; how = 'fetch'; }
    else if (/Enchant (?:land|Forest)[^]*\badds? /i.test(front)) { make = 1; how = 'dork'; }
    else if (/\{T\}: Untap (?:another )?target (?:land|Forest|permanent)/i.test(front) && v <= 3) { make = 1; how = 'dork'; }
    else if (/additional land/i.test(front) && v <= 4) { make = .6; how = 'fetch'; }
    else if ((m = /create (a|two|three|X)[^.]*Treasure/i.exec(front)) && v <= 4) { make = NUM[m[1].toLowerCase()] || 1; how = 'burst'; }
  }
  const free = /rather than pay this spell's mana cost|you may cast this spell without paying its mana cost/i.test(t) && !/suspend/i.test(t);
  const out = {
    name, land, v, make, how, free, tutor: R.has('tutor') && !/basic|search your library for [^.]*\bland\b/i.test(t), any: /search your library for (?:a|up to \w+|three|X) cards?\b/i.test(t),
    draw: R.has('draw'), engine: R.has('draw') && !/Instant|Sorcery/.test(type) && /\bWhenever\b|At the beginning/i.test(t), kill: R.has('removal'), wipe: R.has('wipe'), counter: /counter target [^.]*(?:spell|ability)|counter (?:it|that spell)\b/i.test(t), quick, guard: quick && R.has('guard'),
    turn: /\bextra turn/i.test(t) && !/can't take extra|would (?:begin|take) an extra/i.test(t), deny: DENY.has(name) || /destroy all lands|sacrifices? all lands|lands don't untap/i.test(t), gc: GC.has(name), fast: FAST.has(name),
    tapped: land && /enters tapped/i.test(t) && !/unless|you may pay|if you don't|if you control/i.test(t), colors: land ? (/any color|any type|commander's color identity|search your library for an? [^.]*(?:Plains|Island|Swamp|Mountain|Forest)|chosen color/i.test(t) ? 5 : new Set([...(t.match(/Add [^.\n]*/g) || []).join(' ').matchAll(/\{([WUBRG])\}/g)].map(x => x[1]).concat((type.match(/Plains|Island|Swamp|Mountain|Forest/g) || []).map(x => ({ Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G' })[x]))).size) : 0, big: land && /\{C\}\{C\}|for each/.test((t.match(/Add [^.\n]*/g) || []).join(' ')),
    stax: /(?:opponents?|players?|spells?)[^.\n]* (?:can't|cost \{?\d\}? more|don't untap)|skip (?:their|your) (?:draw|untap)/i.test(t) && !/Instant|Sorcery/.test(type) && !/can't (?:block|be blocked|attack)/i.test(t), cheat: /onto the battlefield/i.test(t) && /from your (?:hand|graveyard)|from a graveyard|reanimat/i.test(t) && !land, less: /without paying (?:its|their) mana cost|cost \{\d\} less to cast/i.test(t) && !free,
  };
  seen.set(d, out); return out;
}

// ---- the first turns, played out a few hundred times: how much mana there is, and when the commander can come down
const dice = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export function opening(cards, games = 400) {
  const deck = [], boss = cards.filter(c => c.commander), cost = Math.min(...boss.map(c => c.def.cmc || 0), 20), rnd = dice(20261214); for (const c of cards) if (!c.commander) for (let i = 0; i < c.q; i++) deck.push(read(c.def)); if (deck.length < 20) return null;
  const T = 7, mana = Array(T + 1).fill(0), spent = Array(T + 1).fill(0), when = []; let flat = 0;
  for (let g = 0; g < games; g++) {
    let hand, at; for (let k = 0; k < 3; k++) { for (let i = deck.length - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [deck[i], deck[j]] = [deck[j], deck[i]]; } hand = deck.slice(0, 7); at = 7; const l = sum(hand, c => c.land), r = sum(hand, c => !c.land && c.how && c.v <= 2); if (l >= 3 && l <= 5 || l === 2 && r) break; if (k) hand.splice(hand.findIndex(c => !c.land && c.v > 4), 1); }
    let lands = 0, more = 0, soon = 0, out = 0, used = 0;
    for (let t = 1; t <= T; t++) {
      hand.push(deck[at++]); more += soon; soon = 0; let now = 0, i = hand.findIndex(c => c.land && !c.tapped); const j = hand.findIndex(c => c.land && c.tapped); if (t < 3 && j >= 0 && !hand.some(c => c.how && c.v === t)) i = j; if (i < 0) i = j;
      if (i >= 0) { const [l] = hand.splice(i, 1); lands += l.big ? 1.6 : 1; if (l.tapped) now--; } now += lands + more; let top = now, burst = 0;
      for (;;) { const k = hand.reduce((b, c, i) => (!c.land && c.make && c.v <= now && (c.how !== 'burst' || !out && now + c.make - c.v >= cost && now < cost) && (b < 0 || c.v < hand[b].v) ? i : b), -1); if (k < 0) break; const [c] = hand.splice(k, 1); now -= c.v; used += c.v; if (c.how === 'rock') { more += c.make; now += c.make; top += c.make; } else if (c.how === 'burst') { now += c.make; burst += c.make; } else soon += c.make; }
      if (!out && now >= cost) { out = t; now -= cost; used += cost; }
      for (;;) { const k = hand.reduce((b, c, i) => (!c.land && c.v <= now && c.v > 0 && (b < 0 || c.v > hand[b].v) ? i : b), -1); if (k < 0) break; const [c] = hand.splice(k, 1); now -= c.v; used += c.v; } mana[t] += top + burst; spent[t] += used;
    }
    when.push(out || T + 1); if (lands < 3) flat++;
  }
  when.sort((a, b) => a - b); return { mana: mana.map(x => x / games), spent: spent.map(x => x / games), boss: boss.length ? when[games >> 1] : null, early: when.filter(x => x <= 3).length / games, flat: flat / games };
}

// ---- combos: cards that win, or go on forever, together
let C = null; export const DOES = { wins: 'wins the game', turns: 'endless turns', damage: 'endless damage', lock: 'locks everyone out', mill: 'empties a library', attacks: 'endless attackers', mana: 'endless mana', draw: 'draws your deck', tokens: 'endless tokens', life: 'endless life', triggers: 'loops forever' };
export function setCombos(j) { const at = new Map(), by = new Map(); for (let i = 0; i * 8 < j.cards.length; i++) at.set(j.cards.slice(i * 8, i * 8 + 8), i); j.rows.forEach(r => { for (let i = 1; i < r.length; i++) { const k = r[i] < 0 ? -1 - r[i] : r[i]; if (!by.has(k)) by.set(k, []); by.get(k).push(r); } }); C = { at, by, does: j.does, made: j.made }; }
export const hasCombos = () => !!C;
export function combos(cards) {
  if (!C) return null; const here = new Map(), boss = new Set(), out = new Set(); for (const c of cards) { const i = C.at.get(String(c.def.oid || '').slice(0, 8)); if (i == null) continue; here.set(i, c.def); if (c.commander) boss.add(i); }
  for (const i of here.keys()) for (const r of C.by.get(i) || []) { let ok = !out.has(r); for (let k = 1; ok && k < r.length; k++) ok = r[k] < 0 ? boss.has(-1 - r[k]) : here.has(r[k]); if (ok) out.add(r); }
  return [...out].map(r => ({ cards: r.slice(1).map(i => here.get(i < 0 ? -1 - i : i)), hard: r[0] >> 4, does: C.does[r[0] & 15], boss: r.slice(1).some(i => boss.has(i < 0 ? -1 - i : i)) })).sort((a, b) => a.cards.length - b.cards.length || b.hard - a.hard || C.does.indexOf(a.does) - C.does.indexOf(b.does));
}

// ---- everything measured about a deck
export function facts(cards) {
  const all = cards.map(c => ({ c, q: c.q, d: c.def, r: read(c.def) })), sp = all.filter(x => !x.r.land), ld = all.filter(x => x.r.land), n = (l, f) => sum(l, x => (f(x.r) ? x.q : 0)), L = sum(ld, x => x.q), S = sum(sp, x => x.q), o = opening(cards), k = combos(cards) || [], ci = new Set(cards.filter(c => c.commander).flatMap(c => c.def.ci || [])).size || new Set(cards.flatMap(c => c.def.ci || [])).size;
  const two = k.filter(x => x.cards.length <= 2), more = k.filter(x => x.cards.length > 2);
  return {
    size: L + S, lands: L, ci, mv: S ? sum(sp, x => x.q * x.r.v) / S : 0, heavy: n(sp, r => r.v >= 6), light: n(sp, r => r.v <= 2),
    gc: n(all, r => r.gc), fast: n(all, r => r.fast), jet: n(sp, r => r.make && (r.how === 'rock' && r.v <= 1 || r.how === 'burst' && r.v <= 1)), ramp: n(sp, r => r.make), ramp2: n(sp, r => r.make && r.v <= 2), dork: n(sp, r => r.how === 'dork' && r.v <= 1),
    tutor: n(sp, r => r.tutor), tutor2: n(sp, r => r.tutor && r.v <= 2), any: n(sp, r => r.tutor && r.any && r.v <= 4), draw: n(sp, r => r.draw), engine: n(sp, r => r.engine && r.v <= 4),
    kill: n(sp, r => r.kill), kill2: n(sp, r => r.kill && r.v <= 2), quick: n(sp, r => (r.kill || r.counter || r.guard) && r.quick && r.v <= 2), counter: n(sp, r => r.counter), wipe: n(sp, r => r.wipe), free: n(sp, r => r.free), guard: n(sp, r => r.guard), stax: n(sp, r => r.stax), cheat: n(sp, r => r.cheat), less: n(sp, r => r.less),
    turn: n(sp, r => r.turn), deny: n(all, r => r.deny), tapped: L ? sum(ld, x => (x.r.tapped ? x.q : 0)) / L : 0, duals: L && ci > 1 ? sum(ld, x => (x.r.colors > 1 && !x.r.tapped ? x.q : 0)) / L : null, basic: L ? sum(ld, x => (isBasic(x.d) ? x.q : 0)) / L : 0,
    two: two.filter(x => x.hard >= 2).length, twoS: two.filter(x => x.hard === 3).length, twoL: two.filter(x => x.hard < 2).length, three: more.filter(x => x.hard >= 2).length, more: more.length,
    boss: o?.boss ?? null, cost: Math.min(...cards.filter(c => c.commander).map(c => c.def.cmc || 0), 9), early: o?.early ?? 0, mana2: o?.mana[2] ?? 0, mana3: o?.mana[3] ?? 0, mana4: o?.mana[4] ?? 0, mana5: o?.mana[5] ?? 0, spent4: o?.spent[4] ?? 0, spent5: o?.spent[5] ?? 0, spent6: o?.spent[6] ?? 0, flat: o?.flat ?? 0,
  };
}

// ---- the grade. Weights come from a fit to 449 public decks labeled by their owners, plus every official deck (README.md tells how).
const W = { jet: .347, ramp2: .0275, dork: .074, fast: .635, tutor2: .187, engine: .03, duals: .99, quick: .06, counter: .037, two: .868, more: .38, deny: .8, cheat: .14, gc: .527 }, CUTS = [.677, 2.586, 4.223, 7.295], STEPS = [[CUTS[0] - 3, 1], [CUTS[0], 2.5], [CUTS[1], 4.5], [CUTS[2], 6.5], [CUTS[3], 8.5], [CUTS[3] + 6, 10]];
const along = (P, x) => { if (x <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (x <= P[i][0]) { const [a, b] = P[i - 1], [c, d] = P[i]; return b + (x - a) / (c - a) * (d - b); } return P.at(-1)[1]; }, up = (x, max, p) => Math.min(x, max) ** p, ln = (x, max) => Math.log1p(Math.min(x, max));
export const bandOf = n => (n < 4.5 ? 2 : n < 6.5 ? 3 : n < 8.5 ? 4 : 5);
const signature = cards => cards.map(c => `${c.def.oid || c.def.id}${c.q}${c.commander ? '*' : ''}`).sort().join(), kept = new Map();
// Decks sold like this by Wizards. A combo or a card that hits lands isn't in there on purpose, so the bracket doesn't count it.
const SOLD = new Set(); export const markOfficial = cards => { SOLD.add(signature(cards)); };
let GCV = 0; // goes up when the list of Game Changers is replaced
export function grade(cards) {
  if (!cards?.length || sum(cards, c => c.q) < 60) return null; const id = signature(cards), official = SOLD.has(id), sig = id + official + !!C + GCV; if (kept.has(sig)) return kept.get(sig);
  const f = facts(cards), all = combos(cards) || [], z = W.jet * up(f.jet, 10, .8) + W.ramp2 * Math.min(f.ramp2, 16) + W.dork * Math.min(f.dork, 6) + W.fast * Math.sqrt(f.fast) + W.tutor2 * Math.sqrt(Math.min(f.tutor2, 8)) + W.engine * Math.min(f.engine, 10) + W.duals * (f.duals ?? .45) + W.quick * Math.min(f.quick, 14) + W.counter * Math.min(f.counter, 10) + W.two * ln(f.two, 8) + W.more * ln(f.more, 20) + W.deny * Math.sqrt(Math.min(f.deny, 3)) + W.cheat * Math.min(f.cheat, 6) + W.gc * up(f.gc - f.fast, 14, .8) - (f.jet < 5 ? Math.max(0, f.flat - .12) * 8 : 0);
  const power = Math.round(along(STEPS, z) * 10) / 10, plays = bandOf(power), named = g => cards.filter(c => read(c.def)[g]).map(c => c.def), gc = named('gc'), fast = named('fast'), turn = named('turn'), deny = named('deny'), two = all.filter(x => x.cards.length <= 2 && x.hard >= 2 && x.does !== 'triggers'), more = all.filter(x => x.cards.length > 2);
  // What the rules say, one at a time: [the lowest bracket that allows it, what it is, the cards].
  const rules = [[!gc.length ? 1 : gc.length <= 3 ? 3 : gc.length <= 6 ? 4 : 5, 'gc', gc], [!fast.length ? 1 : fast.length <= 3 ? 4 : 5, 'fast', fast], [two.length ? 4 : 1, 'two', two], [turn.length > 1 ? 4 : 1, 'turn', turn], [deny.length ? 5 : 1, 'deny', deny]].map(([b, k, l]) => ({ k, list: l, b: official && k !== 'gc' && k !== 'fast' ? 1 : b }));
  const floor = Math.max(2, ...rules.map(r => r.b)), why = rules.filter(r => r.b === floor && r.b > 1).sort((a, b) => ['deny', 'two', 'fast', 'gc', 'turn'].indexOf(a.k) - ['deny', 'two', 'fast', 'gc', 'turn'].indexOf(b.k));
  const bars = { speed: along([[0, 1], [3.1, 3], [5.3, 6], [12.2, 9], [16, 10]], up(f.jet, 12, 1) + .35 * f.ramp2 + .4 * f.dork + 1.6 * Math.sqrt(f.fast)), steady: along([[0, 1], [3, 3], [7.1, 6.5], [9.7, 9], [12, 10]], 1.6 * Math.sqrt(f.tutor2) + .8 * Math.sqrt(f.tutor) + .12 * f.draw + .2 * f.engine + 3 * (f.duals ?? .45)), answers: along([[0, 1], [1.7, 3], [5, 6], [8, 9], [11, 10]], .5 * f.quick + .35 * f.counter + 1.2 * Math.sqrt(f.free) + .35 * f.kill2), punch: along([[0, 2], [1, 4], [3.1, 6.5], [5.5, 9], [7.5, 10]], 1.6 * ln(f.two, 8) + .7 * ln(f.more, 20) + .12 * f.cheat + .3 * Math.sqrt(f.turn) + .45 * up(f.gc - f.fast, 14, .8)) };
  const out = { power, plays, floor, bracket: Math.max(floor, plays), name: BRACKETS[Math.max(floor, plays)][0], rules, why, bars, two, more, facts: f, tutors: named('tutor').filter(d => read(d).v <= 3), jets: cards.filter(c => { const r = read(c.def); return !r.land && r.make && r.v <= 1 && (r.how === 'rock' || r.how === 'burst'); }).map(c => c.def), slow: cards.filter(c => read(c.def).tapped).reduce((n, c) => n + c.q, 0), combosKnown: !!C, official };
  if (kept.size > 400) kept.clear(); kept.set(sig, out); return out;
}
export const brief = g => g && { n: g.power, b: g.bracket };
// How many cards of each kind a bracket has room for, by the official rules.
export const room = (k, b) => (b > 4 ? Infinity : { gc: b < 3 ? 0 : b === 3 ? 3 : 6, fast: b < 4 ? 0 : 3, two: b < 4 ? 0 : Infinity, turn: b < 4 ? 1 : Infinity, deny: 0 }[k]);
// What would have to go for this deck to fit a lower bracket.
export const toFit = (g, b) => g.rules.filter(r => r.b > b).map(r => { const keep = room(r.k, b); return { ...r, keep, out: r.list.length - keep }; }).filter(r => r.out > 0);
// How fair a table is. One bracket is worth two points.
export function match(l) { const s = l.filter(x => x.n).sort((a, b) => b.n - a.n); if (s.length < 2) return null; const gap = Math.round((s[0].n - s.at(-1).n) * 10) / 10; return { gap, top: s[0], low: s.at(-1), level: gap <= 1.5 ? 'even' : gap <= 3 ? 'near' : 'far' }; }
