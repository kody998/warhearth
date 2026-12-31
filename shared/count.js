// What a card's text says about itself on the free-form table: how big it is, what it costs, how it comes in and what it can counter.
// Everything here is strict. A wording it doesn't fully understand gives null, and then the players decide. It never guesses.
import { boosts, fits, read } from './rules.js';
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, twenty: 20 };
const num = w => NUM[String(w).toLowerCase()] ?? (/^\d+$/.test(w) ? +w : null);
const N = '(a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|twenty|\\d+)';
const face = (s, c) => { const d = s.defs[c.def]; return d?.faces[c.face || 0] || d?.faces[0] || {}; };
const typ = (s, c) => (c.down ? 'Creature' : c.type || face(s, c).type || '');
// Words `fits` really checks. A word it would wave through makes the whole phrase unclear.
const PLAIN = /^(?:creatures?|artifacts?|enchantments?|lands?|planeswalkers?|battles?|instants?|sorcer(?:y|ies)|permanents?|cards?|spells?|tokens?|commanders?|non(?:token|land|creature|artifact|enchantment|basic|white|blue|black|red|green)|basic|legendary|historic|multicolored|colorless|white|blue|black|red|green|another|other|and\/or|or|and|a|an)$/;
const clear = w => w.split(/[\s,]+/).filter(Boolean).every(q => PLAIN.test(q) || /^(?:non-)?[A-Z][\w'’-]+$/.test(q));
const TYPES = ['Artifact', 'Battle', 'Creature', 'Enchantment', 'Instant', 'Kindred', 'Land', 'Planeswalker', 'Sorcery'], BASICS = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'], HUE = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };

// Counts are asked for again and again while nothing moves, so they're kept until something does.
const kept = new WeakMap(); export const forget = s => kept.delete(s.cards);
const field = s => { const k = keep(s); return k.field ||= Object.values(s.cards).filter(c => c.zone === 'battlefield' && !c.hidden && !c.phased); };
const keep = s => { let k = kept.get(s.cards); if (!k) kept.set(s.cards, k = { n: new Map(), now: new Set(), field: null }); return k; };
// "the number of artifacts you control", "Swamp you control", "creature cards in all graveyards", "your life total". src is the card that says it.
export function amount(s, pid, src, phrase) {
  const id = `${pid}|${src?.iid}|${phrase}`, { n, now } = keep(s); if (now.has(id)) return null; /* it asks about itself */ if (!n.has(id)) try { now.add(id); n.set(id, reckon(s, pid, src || { iid: '-', ctrl: pid }, String(phrase || '').replace(/[.]$/, '').trim())); } finally { now.delete(id); } return n.get(id);
}
function reckon(s, pid, src, t) {
  const p = s.players[pid], me = { ...src, ctrl: pid }, foes = s.order.filter(i => i !== pid && !s.players[i].out); let m; if (!p) return null;
  if ((m = /^twice (.+)$/.exec(t))) { const n = amount(s, pid, src, m[1]); return n == null ? null : 2 * n; }
  if ((m = new RegExp(`^${N} plus (.+)$`).exec(t)) || (m = new RegExp(`^(.+) plus ${N}$`).exec(t)?.slice().map((x, i, a) => (i === 1 ? a[2] : i === 2 ? a[1] : x)))) { const n = amount(s, pid, src, m[2]); return n == null ? null : num(m[1]) + n; }
  if ((m = /^(.+?) plus (the number of .+)$/.exec(t)) || (m = /^(.+? you control) and each (.+? in your (?:hand|graveyard))$/.exec(t))) { const x = amount(s, pid, src, m[1]), y = amount(s, pid, src, m[2]); return x == null || y == null ? null : x + y; }
  if ((m = /^(?:the )?(greatest|highest|total) (power|toughness|mana value) (?:among|of) (.+? you control)$/.exec(t))) { const l = pick(s, pid, me, m[3]); if (!l) return null; const v = l.map(c => (m[2] === 'mana value' ? s.defs[c.def]?.cmc || 0 : Math.max(0, size(s, c, m[2]))) * (m[1] === 'total' ? c.n || 1 : 1)); return m[1] === 'total' ? v.reduce((x, y) => x + y, 0) : Math.max(0, ...v); }
  if (/^(?:the number of )?colors among permanents you control$/.test(t)) return new Set(field(s).filter(c => c.ctrl === pid && !c.down).flatMap(c => s.defs[c.def]?.colors || [])).size;
  t = t.replace(/^the (?:total )?number of /, ''); if (t === 'your life total') return Math.max(0, p.life); if (/^opponents? you have$/.test(t)) return foes.length;
  if (/^basic land types among lands you control$/.test(t)) return BASICS.filter(b => field(s).some(c => c.ctrl === pid && typ(s, c).includes(b))).length;
  if (/^differently named lands you control$/.test(t)) return new Set(field(s).filter(c => c.ctrl === pid && /Land/.test(typ(s, c))).map(c => face(s, c).name)).size;
  if ((m = /^card types among cards in (your graveyard|all graveyards)$/.exec(t))) { const l = (m[1][0] === 'y' ? [pid] : s.order).flatMap(i => s.players[i].zones.graveyard).map(i => s.cards[i]).filter(Boolean); return TYPES.filter(x => l.some(c => typ(s, c).includes(x))).length; }
  if ((m = /^your devotion to (white|blue|black|red|green)$/.exec(t))) return field(s).filter(c => c.ctrl === pid && !c.down).reduce((n, c) => n + (c.n || 1) * [...String(face(s, c).cost || '').matchAll(/\{([^}]+)\}/g)].filter(x => x[1].includes(HUE[m[1]])).length, 0);
  if ((m = /^(\+1\/\+1|-1\/-1|[a-z]+) counters? on (?:~|it)$/.exec(t))) return src.counters?.[m[1]] || 0;
  if ((m = /^(Auras?|Equipment|Auras? and Equipment) attached to (?:~|it)$/.exec(t))) { const w = m[1].replace(/Auras/, 'Aura'); return field(s).filter(c => c.att === src.iid && (/Aura/.test(w) && /Aura/.test(typ(s, c)) || /Equipment/.test(w) && /Equipment/.test(typ(s, c)))).length; }
  // Cards somewhere other than in play. What's in somebody's hand can be counted, but not looked at.
  if ((m = /^(?:(.+?) )?cards? in (your hand|all players['’] hands|your graveyard|all graveyards|your opponents['’] graveyards)$/.exec(t))) {
    const who = /^your (?:hand|graveyard)$/.test(m[2]) ? [pid] : /^all/.test(m[2]) ? s.order : foes, z = /hand/.test(m[2]) ? 'hand' : 'graveyard', ids = who.flatMap(i => s.players[i].zones[z]); if (!m[1]) return ids.length;
    if (!clear(m[1]) || z === 'hand' && who.length > 1) return null; return ids.map(i => s.cards[i]).filter(c => c && !c.hidden && fits(s, me, m[1], c)).length;
  }
  const l = pick(s, pid, me, t); return l && l.reduce((n, c) => n + (c.n || 1), 0);
}
// Power or toughness as it stands: printed or counted, with counters and what others add.
const size = (s, c, k) => { const i = k === 'power' ? 'p' : 't', v = c.counters || {}, x = star(s, c); return c.pt ? c.pt[i === 'p' ? 0 : 1] : (c.down ? 2 : x?.[i] ?? (parseInt(face(s, c)[i], 10) || 0)) + (v['+1/+1'] || 0) - (v['-1/-1'] || 0) + (v[k] || 0) + boosts(s, c)[i]; };
// "other artifact creatures you control", "tapped lands you control", "creatures you control with power 4 or greater": taken apart, or null when a word in it isn't one the table knows.
const WITH = 'flying|trample|haste|deathtouch|lifelink|defender', PLACE = 'you control|your opponents control|an opponent controls|on the battlefield';
const KIND = new RegExp(`^(.+?) (${PLACE})( with (?:\\+1\\/\\+1 counters on them|a \\+1\\/\\+1 counter on it|${WITH}|power \\d+ or greater|mana value \\d+ or greater))?$`), EARLY = new RegExp(`^(.+?)( with (?:${WITH}|power \\d+ or greater|mana value \\d+ or greater)) (${PLACE})$`), was = new Map();
export function kind(t) {
  if (was.has(t)) return was.get(t); let m = KIND.exec(String(t).replace(EARLY, '$1 $3$2')), out = null; if (m) {
    let w = m[1]; const how = ['untapped', 'tapped', 'attacking', 'snow'].filter(x => new RegExp(`(^| )${x} `).test(w + ' ')); for (const x of how) w = w.replace(new RegExp(`(^| )${x} `), '$1');
    const big = /with power (\d+)/.exec(m[3] || '')?.[1]; if (clear(w)) out = { how, big: big && +big, w: w + (m[2] === 'on the battlefield' ? '' : ' ' + m[2]) + (!m[3] || big ? '' : /counter/.test(m[3]) ? ' with a +1/+1 counter' : m[3]) };
  }
  if (was.size > 3000) was.clear(); was.set(t, out); return out;
}
// The permanents a phrase means, or null when it isn't clear.
export function pick(s, pid, src, t) {
  const k = kind(t), me = { ...src, ctrl: pid }; if (!k) return null; const is = x => k.how.includes(x);
  return field(s).filter(c => (!is('snow') || /Snow/.test(typ(s, c))) && (!is('untapped') || !c.tapped) && (!is('tapped') || c.tapped) && (!is('attacking') || s.combat?.some(a => a.iid === c.iid)) && (!k.big || size(s, c, 'power') >= k.big) && fits(s, me, k.w, c));
}
// ---- cards that print a star ----
// Power and toughness for a "*", as far as the card's own words can be counted. { p, t }, where a side that isn't known is null. Null for cards without a star.
export function star(s, c) {
  const f = face(s, c); if (c.down || !/\*/.test(`${f.p ?? ''}${f.t ?? ''}`)) return null; const out = { p: null, t: null }, pid = c.ctrl || c.owner;
  for (const l of read(f).lines) {
    const m = /^(?:[A-Z][\w' ]+ — )?~['’]s (power and toughness|power|toughness) (?:is|are each) equal to (.+?)(?: and its toughness is equal to that number plus (\w+))?\.?$/.exec(l); if (!m) continue; const n = amount(s, pid, c, m[2]); if (n == null) continue;
    if (/power/.test(m[1])) out.p = n; if (/toughness/.test(m[1])) out.t = n; if (m[3]) out.t = n + (num(m[3]) || 0);
  }
  return out;
}
export const starless = (s, c) => { const q = star(s, c), f = face(s, c); return !!q && (/\*/.test(f.p) && q.p == null || /\*/.test(f.t) && q.t == null); };

// ---- what a spell costs less ----
// { cut, sure }: how much generic mana comes off because of the spell's own text, and whether every such line was understood.
export function rebate(s, pid, c, f) {
  let cut = 0, sure = true; for (const l of read(f).lines) {
    let m, n; const aff = /(?:^|, )affinity for ([^.,]+?)\.?$/i.exec(l), less = /^(?:This spell|~) costs? \{(\d+|X)\} less to cast(.*?)\.?$/.exec(l); if (!aff && !less) continue;
    if (aff) n = amount(s, pid, c, `${aff[1]} you control`);
    else if ((m = /^ for each (.+)$/.exec(less[2])) && less[1] !== 'X') { n = amount(s, pid, c, m[1]); if (n != null) n *= +less[1]; } else if ((m = /^, where X is (.+)$/.exec(less[2])) && less[1] === 'X') n = amount(s, pid, c, m[1]);
    else if ((m = /^ if you control (?:a|an) (.+)$/.exec(less[2])) && less[1] !== 'X') { n = amount(s, pid, c, `${m[1]} you control`); if (n != null) n = n ? +less[1] : 0; } else if (less[2] === ' during your turn' && less[1] !== 'X') n = s.turn.active === pid ? +less[1] : 0; else if (!less[2] && less[1] !== 'X') n = +less[1];
    if (n == null) sure = false; else cut += n;
  }
  return { cut, sure };
}

// ---- how a permanent comes in ----
// "unless you control two or more other lands", "if a player has 13 or less life". True, false, or null when the table can't tell.
function holds(s, pid, c, t) {
  let m; const cmp = (n, k, w) => (n == null ? null : w === 'fewer' ? n <= k : n >= k);
  if ((m = new RegExp(`^(you control|your opponents control) ${N} or (more|fewer) (?:other )?(.+)$`).exec(t))) return cmp(amount(s, pid, c, `other ${m[4]} ${m[1]}`), num(m[2]), m[3]);
  if ((m = /^you control (?:a|an) (.+)$/.exec(t))) return cmp(amount(s, pid, c, `other ${m[1]} you control`), 1, 'more');
  // Alone with a dummy you're trying out a deck for a full table, so lands made for those come in the way they would there.
  if ((m = new RegExp(`^you have ${N} or more opponents$`).exec(t))) return !!s.solo || amount(s, pid, c, 'opponents you have') >= num(m[1]);
  if ((m = new RegExp(`^a player has ${N} or less life$`).exec(t))) return s.order.some(i => !s.players[i].out && s.players[i].life <= num(m[1]));
  if (t === 'it’s your turn' || t === "it's your turn") return s.turn.active === pid; return null;
}
// What the card's own text and everyone else's cards say about the way it comes in: { tapped, ask, put }.
// ask: { text, life }: its controller has a choice, or has to say how it is. put: counters it comes in with.
export function arrival(s, pid, c, xv) {
  const out = { tapped: false, ask: null, put: {} }; if (c.down) return out; const L = read(face(s, c)).lines; let m;
  for (const l of L) {
    if ((m = /^As ~ enters(?: the battlefield)?, you may (?:pay (\w+) life|.+?)\. If you don['’]t, (?:it|~) enters tapped\.?/.exec(l))) { out.tapped = true; out.ask = { text: l, life: m[1] ? num(m[1]) || 0 : 0 }; continue; }
    if ((m = /^~ enters (?:the battlefield )?(tapped )?with (\w+) (\+1\/\+1|-1\/-1|[a-z]+) counters? on it\.?$/.exec(l))) { const n = m[2] === 'X' ? xv || 0 : num(m[2]); if (n) out.put[m[3]] = (out.put[m[3]] || 0) + n; if (m[1]) out.tapped = true; continue; }
    if (!/enters (?:the battlefield )?tapped/.test(l)) continue;
    if (/^~ enters (?:the battlefield )?tapped(?: and [^.]+)?\.(?: |$)|^~ enters (?:the battlefield )?tapped$/.test(l)) { out.tapped = true; continue; }
    const un = /^~ enters (?:the battlefield )?tapped unless (.+?)\.?$/.exec(l), when = /^If (.+?), ~ enters (?:the battlefield )?tapped\.?$/.exec(l); if (!un && !when) { if (/^(?:~|If|As ~)/.test(l)) out.ask = { text: l, life: 0 }; continue; }
    const y = holds(s, pid, c, (un || when)[1]); if (y == null) out.ask = { text: l, life: 0 }; else if (un ? !y : y) out.tapped = true;
  }
  if (!out.tapped || out.ask) for (const q of slowers(s)) for (const l of read(face(s, q)).lines) if ((m = /^(.+?) enter (?:the battlefield )?tapped\.?$/.exec(l)) && q.iid !== c.iid && clear(m[1].replace(/ your opponents control$/, '')) && fits(s, q, m[1], { ...c, ctrl: pid })) { out.tapped = true; out.ask = null; }
  return out;
}
const slowers = s => { const k = keep(s); return k.slow ||= field(s).filter(c => !c.down && /enter (?:the battlefield )?tapped/.test(face(s, c).text || '')); };

// ---- counterspells ----
// What a spell that counters something may be aimed at: { list, what, unless, exile, rest, sure }, or null if it isn't one. `rest` is what else it does.
export function counters(s, pid, c, f) {
  const t = String(f?.text || '').replace(/\([^)]*\)/g, '').split('\n').map(l => l.trim()).filter(Boolean), at = t.findIndex(l => /^Counter target /.test(l)); if (at < 0) return null;
  const [line, ...more] = t[at].split(/(?<=\.) /), m = /^Counter target (.+?)(?: unless its controller pays (\{(?:\d+|X)\})(?:, where X is (.+?)| for each (.+?)| plus an additional (\{\d+\}) for each (.+?))?)?(?:, then (.+?))?\.?$/.exec(line), what = m?.[1] || line.replace(/^Counter target |\.$/g, ''), exile = more.findIndex(l => /^If that spell (?:is countered this way|would be put into .+?), (?:exile it|put it) /.test(l) && /exile/.test(l)); if (exile >= 0) more.splice(exile, 1);
  if (m?.[7]) more.unshift(m[7][0].toUpperCase() + m[7].slice(1) + '.');
  const say = [...more, ...t.slice(at + 1)].join(' ').trim(), on = s.stack.map(i => s.cards[i]).filter(q => q && q.iid !== c.iid), out = { list: [], what, unless: m?.[2] || null, exile: exile >= 0, rest: say, sure: true };
  // A price that counts something is counted now, and again when the spell resolves.
  if (m?.[2]) { const k = +m[2].slice(1, -1) || 0, x = m[3] || m[4] || m[6], n = x && amount(s, pid, c, x); if (x && n == null) out.sure = false; else if (x) out.unless = `{${m[3] ? n : m[4] ? k * n : k + +m[5].slice(1, -1) * n}}`; }
  const ab = /abilit/.test(what), spell = /spell/.test(what); let mv;
  if (ab) { const act = /activated/.test(what), trig = /triggered/.test(what); const sp = /^(?:.*(?:, | or ))?(\w* ?)spell(?:,.*)?$/.exec(what), w = sp?.[1].trim() || ''; if (!/^(?:spell, |activated ability, triggered ability, or \w+ spell$|triggered ability or \w+ spell$)?(?:activated ability|triggered ability|activated or triggered ability|activated ability, or triggered ability)?$/.test(what) || !clear(w)) out.sure = false; out.list = on.filter(q => (q.ability ? (q.trigger ? trig : act) || !act && !trig : spell && (!w || fits(s, { ...c, ctrl: pid }, w, q)))); return out; }
  // "with mana value 4 or less", "you don't control": taken off first, and checked by themselves.
  mv = / with mana value (\d+)( or less| or greater)?$/.exec(what); const theirs = / you don['’]t control$/.test(what), bare = what.replace(/ with mana value \d+(?: or less| or greater)?$| you don['’]t control$/, ''), kinds = bare.split(/,? or |, /).map(x => x.trim());
  const w = kinds.map(x => x.replace(/ ?spells?$/, '')).filter(Boolean).join(' or '); if (!/ ?spell$/.test(bare) || !clear(w)) { out.sure = false; out.list = on.filter(q => !q.ability); return out; }
  const val = q => { const v = manaValue(s, q), n = +mv[1]; return mv[2] === ' or less' ? v <= n : mv[2] === ' or greater' ? v >= n : v === n; };
  out.list = on.filter(q => !q.ability && (!theirs || (q.cast?.by || q.ctrl) !== pid) && (!mv || val(q)) && (!w || fits(s, { ...c, ctrl: pid }, w, q))); return out;
}
const manaValue = (s, q) => (s.defs[q.def]?.cmc || 0) + (q.cast?.xv || 0) * (String(face(s, q).cost || '').match(/\{X\}/g) || []).length;
// "This spell can't be countered", on the spell or on something its controller has in play.
export const stubborn = (s, q) => !q.ability && (read(face(s, q)).lines.some(l => /^(?:This spell|~) can['’]t be countered/.test(l)) || field(s).some(c => !c.down && c.ctrl === (q.cast?.by || q.ctrl) && read(face(s, c)).lines.some(l => { const m = /^(.*?) ?[Ss]pells you control can['’]t be countered\.?$/.exec(l); return m && clear(m[1]) && (!m[1] || fits(s, c, m[1], { ...q, ctrl: c.ctrl })); })));
