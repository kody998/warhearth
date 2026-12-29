// Which card should come out for a new one, and which would go in best? Works out what a deck is trying to do, how much each card helps, and says why in plain words.
import { rolesOf, countRole, NEEDS, isLand, isBasic, kind, tribe, herd } from './roles.js';
import { read, combos } from './power.js';
const txt = d => (d?.faces || []).map(f => f.text || '').join('\n').replace(/\([^)]*\)/g, ''), typ = d => (d?.faces || []).map(f => f.type || '').join(' // '), cid = d => String(d?.oid || d?.id || '').slice(0, 8), short = d => d.name.split(' // ')[0], clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---- how often a card is played, over all public Commander decks: 1 is the most played card there is. server/data/popular.py makes the list.
let POP = null; export const setPopular = j => { POP = new Map(); for (let i = 0; i * 8 < j.cards.length; i++) POP.set(j.cards.slice(i * 8, i * 8 + 8), i + 1); };
export const hasPopular = () => !!POP, rankOf = d => (POP ? POP.get(cid(d)) || POP.size + 1 : null);

// ---- what a deck is about. Each theme: [what players call it, the words of a card that cares about it, what else counts as part of it, how common the words are in an average deck].
const TY = re => d => re.test(typ(d)), TX = re => d => re.test(txt(d));
export const THEMES = {
  counters: ['+1/+1 counters', /\+1\/\+1 counter|proliferate/i],
  shrink: ['-1/-1 counters', /-1\/-1 counter/i],
  tokens: ['creature tokens', /creature tokens?|tokens you control|populate/i],
  sac: ['sacrifice', /sacrifice (?:a|an|another|two|X) (?:[^.:]*)(?:creature|permanent|artifact|token)|whenever [^.]*\bdies\b|whenever you sacrifice/i],
  grave: ['the graveyard', /graveyard|\bmills?\b|surveil/i],
  artifacts: ['artifacts', /artifacts? (?:you control|spells?|cards?|creatures? you|enters)|affinity for artifacts|metalcraft|improvise|whenever an(?:other)? artifact|artifact card/i, d => /Artifact/.test(typ(d)) || /create [^.]*(?:Treasure|Clue|Food|Thopter|Servo|Blood|Map|Powerstone)/i.test(txt(d))],
  enchant: ['enchantments', /enchantments? (?:you control|spells?|cards?|enters)|constellation|eerie|whenever an(?:other)? enchantment/i, TY(/Enchantment/)],
  equip: ['Equipment', /\bequip(?:ped|ment)?\b/i, TY(/Equipment/)],
  auras: ['Auras', /\bAuras?\b|enchanted creature/i, TY(/Aura/)],
  spells: ['instants and sorceries', /instant (?:and|or|and\/or) sorcery|noncreature spell|prowess|magecraft|\bstorm\b/i, TY(/Instant|Sorcery/)],
  life: ['life gain', /you gain [^.]*life|whenever you gain life|lifelink/i],
  lands: ['lands', /landfall|whenever a land|lands? you control|additional land|play lands? from|land cards? (?:from|in)|sacrifice a land/i, TX(/land cards?[^.]*onto the battlefield/i)],
  vehicles: ['Vehicles', /\bvehicles?\b|\bcrews?\b/i, TY(/Vehicle/)],
  discard: ['discarding', /\bdiscards?\b|madness/i],
  cycling: ['cycling', /\bcycl(?:ing|e)\b/i],
  exile: ['playing cards from exile', /from exile|exile the top [^]*?(?:may (?:play|cast))|foretell|\bplot\b|suspend|time counter/i],
  blink: ['cards entering', /exile [^.]*you control[^]*?return [^.]*battlefield|triggers an additional time|whenever (?:a|another|one or more) [^.]*enters?/i, TX(/When [^.]* enters/)],
  poison: ['poison', /poison|\btoxic\b|\binfect\b|corrupted/i],
  energy: ['energy', /\{E\}|energy counter/i],
  attack: ['attacking', /whenever [^.]*\battacks?\b|attacking creatures?|combat phase|combat damage to (?:a player|one or more)/i],
  power: ['big creatures', /power (?:4|5|6|7) or greater|greatest power|equal to (?:its|that creature's|their) power|total power/i, d => /Creature/.test(typ(d)) && (+d.faces?.[0]?.p >= 5 || /\*/.test(d.faces?.[0]?.p))],
  fly: ['flying', /creatures? (?:you control )?(?:with|have|has|gains?) flying|with flying/i, d => /Creature/.test(typ(d)) && /\bflying\b/i.test(txt(d))],
  hidden: ['face-down cards', /face[- ]down|\bmorph\b|megamorph|manifest|disguise|\bcloak\b/i],
  walkers: ['planeswalkers', /planeswalkers? (?:you control|spells?|cards?)|loyalty (?:counter|abilit)/i, TY(/Planeswalker/)],
  legends: ['legendary cards', /legendary (?:creatures?|spells?|permanents?|cards?)|historic/i, TY(/Legendary/)],
  sagas: ['Sagas', /\bsagas?\b|lore counter/i, TY(/Saga/)],
  drain: ['draining opponents', /each opponent loses|damage to each opponent|opponents? loses? [^.]*life|whenever an opponent loses life/i],
  goad: ['making others fight', /\bgoad|attacks? (?:one of your opponents|a player other)/i],
  copy: ['copying', /\bcop(?:y|ies)\b/i],
  steal: ['using others’ cards', /gain control of target|you don't own|opponent's (?:library|graveyard|hand)|owned by/i],
  xspell: ['X spells', /\{X\} in (?:its|their)|spells? with \{X\}/i, d => /\{X\}/.test(d.faces?.[0]?.cost || '')],
  votes: ['voting', /\bvotes?\b|will of the council|council's dilemma/i],
  dice: ['rolling dice', /\broll\b/i],
  wheel: ['drawing extra cards', /whenever (?:you|a player|an opponent) draws?|second card|each player draws/i],
  free: ['casting for free', /\bcascade\b|\bdiscover\b|without paying/i],
  big: ['expensive spells', /mana value (?:4|5|6|7) or greater/i, d => !isLand(d) && d.cmc >= 6],
};
export const about = d => { const t = txt(d), out = []; for (const k in THEMES) { const [, re, is] = THEMES[k]; if (re.test(t)) out.push([k, 1]); else if (is?.(d)) out.push([k, .6]); } return out; };
// The share of cards in an average official deck whose words touch each theme.
const USUAL = { tokens: .132, grave: .132, attack: .116, counters: .09, life: .062, sac: .05, artifacts: .05, fly: .042, lands: .042, blink: .038, copy: .037, equip: .037, discard: .035, spells: .034, power: .027, auras: .026, enchant: .024, free: .022, exile: .021, drain: .02, walkers: .014, hidden: .014, goad: .013, wheel: .011, steal: .01, legends: .009, cycling: .008, vehicles: .007, energy: .007, big: .004, dice: .004, votes: .004, shrink: .004, poison: .003, sagas: .002, xspell: .002 };

// ---- one deck, read as a whole
// `co` is what other people play with this commander: { n: decks counted, cards: { first 8 letters of the oracle id: [decks, a printing] } }.
export function plan(cards, co) {
  const sp = cards.filter(c => !isLand(c.def)), S = sp.reduce((n, c) => n + c.q, 0) || 1, boss = cards.filter(c => c.commander), n = {}, own = new Set(boss.flatMap(c => about(c.def).filter(x => x[1] === 1).map(x => x[0]))); for (const c of sp) for (const [k, v] of about(c.def)) if (v === 1) n[k] = (n[k] || 0) + c.q;
  // A theme counts when far more cards talk about it than in an average deck. What the commander cares about counts extra.
  const themes = Object.keys(n).map(k => { const usual = USUAL[k] * S, w = Math.log((n[k] + (own.has(k) ? 4 : 0) + 1) / (usual + 1)); return { k, n: n[k], own: own.has(k), w: clamp(w, 0, 2) * (n[k] >= 4 || own.has(k) && n[k] > 1 ? 1 : 0) }; }).filter(x => x.w > .45).sort((a, b) => b.w - a.w).slice(0, 5);
  const t = tribe(cards) || boss.map(c => (typ(c.def).split('—')[1] || '').trim().split(/[\s/]+/).find(s => s && s.length > 3 && s !== 'Human' && new RegExp(`\\b${s}s?\\b`).test(txt(c.def).replaceAll(short(c.def), '')))).find(Boolean) || null;
  return { cards, co: co?.n > 5 ? co : null, boss: boss.length ? short(boss[0].def).split(',')[0] : '', themes, tribe: t, by: Object.fromEntries(themes.map(x => [x.k, x.w])), roles: Object.fromEntries(NEEDS.map(([r]) => [r, countRole(cards, r)])), heavy: sp.reduce((s, c) => s + (c.def.cmc >= 6 ? c.q : 0), 0), mv: sp.reduce((s, c) => s + c.q * (c.def.cmc || 0), 0) / S, S, pairs: combos(cards) || [], ci: boss.length ? [...new Set(boss.flatMap(c => c.def.ci || []))] : null };
}
const kin = (d, p) => !!p.tribe && new RegExp(`\\b${p.tribe}s?\\b|\\bchangeling\\b|every creature type`, 'i').test(typ(d) + '\n' + txt(d) + (d.kw || []).join(' '));
// How much a card is part of the plan: 0 is not at all, 1 is right in the middle of it.
export const fit = (d, p) => clamp((kin(d, p) ? .75 : 0) + about(d).reduce((s, [k, v]) => s + v * (p.by[k] || 0) * .55, 0), 0, 1.3);

// ---- what a card is worth to this deck
const WANT = Object.fromEntries(NEEDS), JOB = { land: ['lands', 'land'], ramp: ['cards that make mana', 'card that makes mana', 'mana', 'Both make mana', 'It makes mana too'], draw: ['cards that draw', 'card that draws', 'card draw', 'Both draw cards', 'It draws cards too'], removal: ['removal cards', 'removal card', 'removal', 'Both are removal', 'It’s removal too'], wipe: ['board wipes', 'board wipe', 'board wipes', 'Both are board wipes', 'It’s a board wipe too'] }, logit = x => Math.log(x / (1 - x)), jobs = d => rolesOf(d).filter(r => WANT[r]);
export const share = (d, p) => (p.co ? (p.co.cards[cid(d)]?.[0] || 0) / p.co.n : null);
export const measure = (d, p) => { const k = rankOf(d), s = share(d, p); return { rare: k ? clamp(Math.log(k / 900) / Math.log(30), 0, 1.15) : .4, off: 1 - Math.min(1, fit(d, p)), cost: clamp((d.cmc - 3) / 4, -.5, 1.2), left: s == null ? 0 : logit(1 - (s * p.co.n + .6) / (p.co.n + 1.2)) }; };
// How easily the deck could do without it. Learned from which cards people really take out of the official decks (README.md tells how).
const SPARE = { left: 1.1, rare: .45, off: .25, cost: 0 }, ALONE = { left: 0, rare: 2.4, off: .8, cost: .15 };
export const spare = (d, p) => { const m = measure(d, p), w = p.co ? SPARE : ALONE; return m.left * w.left + m.rare * w.rare + m.off * w.off + m.cost * w.cost; };
const illegal = (d, p) => (d.legal && !['legal', 'restricted'].includes(d.legal) ? ['Not allowed', 'It isn’t allowed in Commander.'] : p.ci && d.ci?.some(k => !p.ci.includes(k)) ? ['Wrong colors', 'It’s outside your commander’s colors.'] : null);
const others = p => `other ${p.boss} decks`, idea = p => (p.tribe ? `your ${herd(p.tribe)}` : p.themes[0]?.n >= 6 ? THEMES[p.themes[0].k][0] : null);

// A basic land counts by how much more of its color there is than the cards ask for.
const HUE = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G' };
function extra(d, p) { const k = HUE[(typ(d).match(/Plains|Island|Swamp|Mountain|Forest/) || [])[0]]; if (!k || (p.ci || []).length < 2) return 0; let ask = 0, all = 0, have = 0, src = 0; for (const c of p.cards) { if (isLand(c.def)) { const t = typ(c.def) + txt(c.def); for (const [n, h] of Object.entries(HUE)) if (p.ci.includes(h) && (t.includes(n) || t.includes(`{${h}}`))) { src += c.q; if (h === k) have += c.q; } } else for (const m of (c.def.faces[0].cost || '').matchAll(/[WUBRG]/g)) { all += c.q; if (m[0] === k) ask += c.q; } } return all && src ? have / src - ask / all : 0; }

// ---- what should come out? Best first, for `def` coming in (or for nothing, when a deck is over 100). `added` holds what the player put in: that stays.
// Each: { c: the line in the deck, s: how sure, tags: the same reasons in two or three words, why: [good reasons], hold: [reasons not to] }
export function outs(cards, def, { co, added = new Set() } = {}) {
  const p = plan(cards, co), L = p.roles.land, land = def && isLand(def), J = def ? jobs(def) : [], inCombo = new Map(), sure = p.co ? 1 : .5; for (const x of p.pairs) if (x.hard >= 1 && x.cards.length <= 3) for (const d of x.cards) if (!inCombo.has(d)) inCombo.set(d, x.cards.filter(y => y !== d));
  const basics = {}; for (const c of cards) if (isBasic(c.def)) { const b = (basics[c.def.name] ||= { c, q: 0 }); b.q += c.q; if (c.q > b.c.q) b.c = c; }
  const ranks = cards.filter(c => !c.commander && !isLand(c.def)).map(c => rankOf(c.def)).filter(Boolean).sort((a, b) => a - b), middle = ranks[ranks.length >> 1] || Infinity;
  const all = cards.filter(c => !c.commander && (!isBasic(c.def) || basics[c.def.name].c === c)).map(c => {
    const d = c.def, why = [], hold = [], say = (w, tag, t) => why.push([w, tag, t]), r = read(d), mine = jobs(d), same = J.filter(x => mine.includes(x)), sh = share(d, p), n = p.co && Math.round(sh * p.co.n), bad = illegal(d, p), k = rankOf(d), basic = isBasic(d); let s;
    if (basic) { const x = extra(d, p); s = .9 + x * 4; if (x > .04) say(x * 9, `Extra ${short(d)}`, `You have more ${short(d)}${/s$/.test(short(d)) ? '' : 's'} than your cards need.`); else say(.1, 'Basic land', basics[d.name].q > 3 ? `You have ${basics[d.name].q} of them, so one less barely matters.` : 'A basic land is easy to spare.'); }
    else if (isLand(d)) { const m = measure(d, p); s = (p.co ? m.left * .6 : m.rare * 1.6) + (r.tapped ? .5 : 0) + (r.colors < 2 ? .3 : -.3); if (r.tapped) say(.8, 'Comes in tapped', 'It comes in tapped, which slows you down.'); }
    else s = spare(d, p);
    if (!basic) {
      if (p.co && sh <= .25) say(2.4 - sh * 5, `${n} of ${p.co.n} decks`, n ? `Only ${n} of ${p.co.n} ${others(p)} ${n === 1 ? 'plays' : 'play'} it.` : `None of ${p.co.n} ${others(p)} play it.`); else if (!p.co && k > 5000) say(1.4, 'Rarely played', 'Few Commander decks play it.');
      if (p.co && sh >= .6) hold.push(`${n} of ${p.co.n} ${others(p)} play it.`); else if (!p.co && k && k <= 60) hold.push('It’s one of the most played cards in Commander.');
    }
    if (!isLand(d)) {
      if (!land) for (const x of mine) { const have = p.roles[x], w = WANT[x]; if (same.includes(x)) s += have >= w * .9 ? .6 : .15; else if (have <= w * .75) { s -= (have <= w * .5 ? 1.1 : .6) * sure; hold.push(have === 1 ? `It’s your only ${JOB[x][1]}.` : `It’s one of only ${have} ${JOB[x][0]}.`); } if (have >= w * 1.35) { s += .3 * sure; say(1.1, `Plenty of ${JOB[x][2]}`, `You have ${have} ${JOB[x][0]}, and most decks run about ${w}.`); } }
      if (same.length) { const dc = Math.round(d.cmc - def.cmc); if (dc >= 1) s += .25; say(1, 'Same job', `${JOB[same[0]][3]}${dc >= 1 ? `, and ${short(def)} costs ${dc} less` : ''}.`); } else if (def && !land && kind(d) === kind(def)) s += .15;
      if (d.cmc >= 6 && p.heavy >= 9) { s += .3 * sure; say(.9, `Costs ${d.cmc}`, `It costs ${d.cmc} mana, and you already have ${p.heavy} cards that cost 6 or more.`); } else if (d.cmc >= 6) say(.35, `Costs ${d.cmc}`, `It’s slow, at ${d.cmc} mana.`);
      if (idea(p) && !mine.length && fit(d, p) < .12) say(.95, 'Off theme', p.tribe ? `It does little for ${idea(p)}.` : `It doesn’t fit the deck’s main theme, ${idea(p)}.`); if (land) { if (L >= 36) s -= 7; else { s += (36 - L) * .5; say(1.2, 'You need lands', `You have ${L} lands, and most decks run 36 to 38.`); } }
    } else if (!land) { if (L < 40) { s -= 7; if (L <= 36) hold.push(`You’d be down to ${L - 1} lands, and most decks run 36 to 38.`); } else { s += (L - 39) * .4 - .8; say(1.5, 'Plenty of lands', `You have ${L} lands, and most decks run 36 to 38.`); } }
    if (r.gc) { s -= 2; hold.unshift('It’s a Game Changer, one of the strongest cards there is.'); } if (inCombo.has(d)) { s -= 2.2; hold.unshift(`It’s part of a combo with ${inCombo.get(d).map(short).join(' and ')}.`); } if (added.has(d.oid || d.id)) { s -= 3; hold.push('You added this one yourself.'); }
    if (bad) { s += 12; why.push([20, ...bad]); }
    if (!why.length && !basic) { if (p.co && sh < .45) say(.2, `${n} of ${p.co.n} decks`, `Only ${n} of ${p.co.n} ${others(p)} play it.`); else if (k > middle) say(.2, 'Less played', 'It’s played less than most cards in this deck.'); }
    why.sort((a, b) => b[0] - a[0]); return { c, s, tags: why.slice(0, 2).map(x => x[1]), why: why.slice(0, 3).map(x => x[2]), hold };
  });
  return all.sort((a, b) => b.s - a.s || a.c.def.name.localeCompare(b.c.def.name));
}

// ---- what should go in? Best first, from the cards in `defs`, in place of `out` if one is leaving.
export function ins(cards, out, defs, { co } = {}) {
  const p = plan(cards, co), O = out ? jobs(out.def) : [], land = out && isLand(out.def), have = new Set(cards.filter(c => c !== out).map(c => c.def.oid || c.def.id)), seen = new Set();
  return defs.filter(d => { const k = d.oid || d.id; if (seen.has(k) || have.has(k) && !isBasic(d) && !d.any || out && k === (out.def.oid || out.def.id)) return false; seen.add(k); return true; }).map(d => {
    const why = [], hold = [], say = (w, tag, t) => why.push([w, tag, t]), m = measure(d, p), sh = share(d, p), n = p.co && Math.round(sh * p.co.n), k = rankOf(d), J = jobs(d), same = O.filter(x => J.includes(x)), f = fit(d, p), dc = out ? Math.round(out.def.cmc - d.cmc) : 0, bad = illegal(d, p); let s = (p.co ? -m.left * .9 : 0) - m.rare * (p.co ? .5 : 1.3) + f * (p.co ? .6 : 1.1) + (k && k <= 300 ? .3 : 0);
    if (p.co && n >= 2 && sh >= .12) say(1.2 + sh * 2, `${n} of ${p.co.n} decks`, `${n} of ${p.co.n} ${others(p)} play it.`); else if (k && k <= 300) say(1, 'Very popular', 'It’s one of the most played cards in Commander.');
    if (!isLand(d)) for (const x of J) if (p.roles[x] - (O.includes(x) ? 1 : 0) <= WANT[x] * .75) { s += .6; say(same.includes(x) ? 1.3 : 1.9, x === 'wipe' ? 'Board wipe' : `Adds ${JOB[x][2]}`, p.roles[x] ? `You only have ${p.roles[x]} ${JOB[x][p.roles[x] === 1 ? 1 : 0]}, and most decks run about ${WANT[x]}.` : `You have no ${JOB[x][0]} yet.`); }
    if (out) { if (same.length && !land) { s += 1.1; say(1.25, 'Same job', `${JOB[same[0]][4]}.`); } else if (kind(d) === kind(out.def)) s += .3; if (isLand(d) !== land) s -= 4; if (dc >= 1 && !land) { s += Math.min(dc, 3) * .12; say(.8 + dc * .1, `Costs ${dc} less`, `It costs ${dc} less mana.`); } else if (dc <= -2) s += Math.max(dc, -5) * .15; }
    if (idea(p) && f >= .4) say(.7 + f, 'Fits your theme', p.tribe ? `It works with ${idea(p)}.` : `It fits the deck’s main theme, ${idea(p)}.`); if (isLand(d) && read(d).colors > 1 && !read(d).tapped && (p.ci || []).length > 1) say(.9, 'Smooth mana', 'It comes in ready and makes more than one color.');
    if (bad) { s -= 12; hold.push(bad[1]); } why.sort((a, b) => b[0] - a[0]); return { def: d, s, tags: why.slice(0, 2).map(x => x[1]), why: why.slice(0, 3).map(x => x[2]), hold };
  }).sort((a, b) => b.s - a.s);
}
// Cards that others play with this commander and this deck doesn't have, most played first: [a printing's id, in how many decks].
export const absent = (cards, co) => { const have = new Set(cards.map(c => cid(c.def))); return Object.entries(co?.cards || {}).filter(([k]) => !have.has(k)).sort((a, b) => b[1][0] - a[1][0]).map(([, [n, id]]) => [id, n]); };
// Without that, where to look: the deck's creature type, its strongest theme, and the job it's shortest on. Words for the online search, and a test for cards already here.
const FIND = { counters: 'o:"+1/+1 counter"', shrink: 'o:"-1/-1 counter"', tokens: 'o:"creature token"', sac: '(o:"dies" or o:"sacrifice another")', grave: 'o:"your graveyard"', artifacts: '(o:"artifacts you control" or o:"artifact spell")', enchant: '(o:"enchantments you control" or o:"enchantment spell" or o:constellation)', equip: '(t:equipment or o:equipped)', auras: '(t:aura or o:"aura spell")', spells: '(o:"instant or sorcery" or o:"noncreature spell")', life: '(o:"gain life" or o:"gains life")', lands: '(o:landfall or o:"additional land")', vehicles: '(t:vehicle or o:vehicle)', discard: 'o:discard', cycling: 'o:cycling', exile: 'o:"from exile"', blink: 'o:"return it to the battlefield"', poison: '(o:poison or o:toxic or o:infect)', energy: 'o:"{E}"', attack: 'o:"attacks"', power: '(o:"power 4 or greater" or pow>=6)', fly: 'o:"with flying"', hidden: '(o:"face down" or o:"face-down" or o:morph)', walkers: '(t:planeswalker or o:"planeswalker you control")', legends: '(o:"legendary creature" or o:historic)', sagas: 't:saga', drain: 'o:"each opponent loses"', goad: 'o:goad', copy: 'o:copy', steal: 'o:"gain control of"', xspell: 'mana>={X}', votes: 'o:vote', dice: 'o:roll', wheel: 'o:"whenever you draw"', free: '(o:cascade or o:discover or o:"without paying")', big: 'mv>=6' };
export const wishes = cards => { const p = plan(cards), low = NEEDS.filter(([r, w]) => r !== 'land' && p.roles[r] <= w * .75).sort((a, b) => p.roles[a[0]] / a[1] - p.roles[b[0]] / b[1])[0]; return [p.tribe && { sub: p.tribe }, ...p.themes.slice(0, p.tribe ? 1 : 2).map(t => ({ raw: FIND[t.k], is: d => about(d).some(x => x[0] === t.k) })), low && { role: low[0] }].filter(Boolean).map(o => ({ ...o, ci: p.ci })); };
