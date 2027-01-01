// What a card does for a deck, worked out from its rules text, and how to look for another card that does the same job.
const txt = d => (d?.faces || []).map(f => f.text || '').join('\n').replace(/\([^)]*\)/g, ''), typ = d => (d?.faces || []).map(f => f.type || '').join(' // ');
export const isLand = d => /\bLand\b/.test(d?.faces?.[0]?.type || ''), isBasic = d => /\bBasic\b/.test(typ(d)), kind = d => ['Creature', 'Planeswalker', 'Battle', 'Land', 'Instant', 'Sorcery', 'Artifact', 'Enchantment'].find(k => (d?.faces?.[0]?.type || '').includes(k)) || 'Other', canLead = d => /Legendary/.test(d?.faces?.[0]?.type || '') && /Creature/.test(d.faces[0].type) || /can be your commander/i.test(txt(d));
// id: [what players call it, the same thing in the online card search, how its text gives it away, how many a deck of 100 likes to have]
export const ROLES = {
  land: ['Lands', 't:land', null, 37],
  ramp: ['Mana', 'otag:ramp -t:land', /\{T\}[^.\n]*: Add|\bAdd (?:\{|one mana|two mana|three mana|an amount|X mana)|search your library for [^.]*\b(?:land|Plains|Island|Swamp|Mountain|Forest)\b[^.]*(?:onto the battlefield)|additional land|create [^.]*Treasure|cost \{\d\} less to cast/i, 10],
  draw: ['Card draw', 'otag:draw -t:land', /\bdraws? (?:a|an additional|two|three|four|five|six|seven|X|that many|cards|half)\b|exile the top [^.]*you may play|put (?:it|that card|one of them|two of them|them) into your hand/i, 10],
  removal: ['Removal', 'otag:removal -otag:sweeper', /owner of target|(?:destroy|exile) (?:up to (?:one|two|three|X) (?:other )?)?(?:another )?target (?!(?:card|player)|[^.]*graveyard)|deals? (?:\w+|X) damage (?:to (?:any|up to|another|target)|divided)|deals damage equal to [^.]* to (?:any|target)|target creature [^.]*gets? -|\bfights?\b|return (?:up to one )?(?:other )?target [^.]*to (?:its|their) owner/i, 9],
  wipe: ['Board wipes', 'otag:sweeper', /(?:destroy|exile) (?:all|each) (?!(?:cards?|opponents?|players?|of them)\b|[^.]*(?:graveyards?|library|libraries|hands?)\b)|return (?:all|each) [^.]*to (?:its|their) owner|deals? (?:\w+|X) damage to each (?:other )?(?:creature|nontoken|non-)|damage equal to [^.]* to each (?:other )?creature|(?:all|each) creatures? (?:your opponents control )?gets? -/i, 3],
  counter: ['Counterspells', 'otag:counterspell', /counter target/i],
  tutor: ['Finds cards', 'otag:tutor -t:land', /search your library for (?!(?:a|up to \w+|two|X) (?:basic )?(?:\w+ or )?(?:land|Plains|Island|Swamp|Mountain|Forest))/i],
  back: ['Brings cards back', 'otag:recursion', /(?:return|put|cast|play) [^.]*(?:from|in) (?:your|a|any) graveyard/i],
  guard: ['Protection', 'otag:protects-creature', /(?:gains?|have|has) [^.]*(?:hexproof|indestructible|shroud|protection from|ward)|phases? out|prevent all/i],
  tokens: ['Makes creatures', 'o:/create .* creature token/', /create [^.]*creature token/i],
  team: ['Boosts your team', 'otag:anthem', /(?:creatures|\w+s) you control (?:get|have) (?!.*hexproof)|other \w+(?: creatures)? you control get/i],
  life: ['Life gain', 'otag:lifegain', /you gain (?:\w+|X) life|gain that much life|\blifelink\b/i],
  sac: ['Sacrifice', 'otag:sacrifice-outlet', /sacrifice (?:a|another|two|X) [^.:]*:/i],
};
export const roleName = r => ROLES[r]?.[0] || r;
const seen = new WeakMap();
export function rolesOf(d) { if (!d) return []; if (seen.has(d)) return seen.get(d); const t = txt(d), r = isLand(d) ? ['land'] : Object.keys(ROLES).filter(k => ROLES[k][2]?.test(t)); if (r.includes('wipe') && r.includes('removal') && !/target/i.test(t)) r.splice(r.indexOf('removal'), 1); seen.set(d, r); return r; }
export const countRole = (cards, r) => cards.reduce((n, c) => n + (rolesOf(c.def).includes(r) ? c.q : 0), 0);
export const NEEDS = Object.keys(ROLES).filter(r => ROLES[r][3]).map(r => [r, ROLES[r][3]]);
// More than one of a creature type: Elves, Allies, Eldrazi.
const SAME = /^(?:Merfolk|Treefolk|Kithkin|Eldrazi|Samurai|Ninja|Naga|Moonfolk|Kor|Kavu|Viashino|Vedalken|Aetherborn|Fish|Squid|Sheep|Elk|Moose|Myr)$/, ODD = { Elf: 'Elves', Dwarf: 'Dwarves', Wolf: 'Wolves', Werewolf: 'Werewolves', Mouse: 'Mice', Ox: 'Oxen', Praetor: 'Praetors' };
export const herd = t => ODD[t] || (SAME.test(t) ? t : /(?:s|x|ch|sh)$/.test(t) ? t + 'es' : /[^aeiou]y$/.test(t) ? t.slice(0, -1) + 'ies' : t + 's');
// The creature type a deck is built around, if there is one.
export function tribe(cards) { const n = {}; for (const c of cards) { const t = typ(c.def); if (/Creature/.test(t)) for (const s of new Set(t.split('—').slice(1).join(' ').split(/[\s/]+/).filter(Boolean))) n[s] = (n[s] || 0) + c.q; } const all = cards.reduce((s, c) => s + (/Creature/.test(typ(c.def)) ? c.q : 0), 0), [t, k] = Object.entries(n).sort((a, b) => b[1] - a[1])[0] || []; return k >= 9 && k >= all * .45 && t !== 'Human' ? t : null; }

// What to look for: {role, type, sub, min, max, ci, text, usd, lead, raw (search words as they are), is (a test)}. The same wish as words for the online search, and as a test for cards already here.
export function toQuery(o) {
  const p = [], t = (o.text || '').trim(); if (t) p.push(/[:<>=]/.test(t) ? `(${t})` : `(name:"${t.replace(/"/g, '')}" or oracle:"${t.replace(/"/g, '')}")`); if (o.raw) p.push(o.raw); if (o.lead) p.push('is:commander'); if (o.role && ROLES[o.role]) p.push(ROLES[o.role][1]); if (o.type) p.push('t:' + o.type.toLowerCase()); if (o.sub) p.push('t:' + o.sub.toLowerCase());
  if (Number.isFinite(o.min)) p.push('mv>=' + o.min); if (Number.isFinite(o.max)) p.push('mv<=' + o.max); if (o.usd) p.push('usd<' + o.usd); if (o.ci) p.push('id<=' + (o.ci.join('') || 'c')); if (o.over) p.push('id>=' + (o.over.join('') || 'c')); p.push('legal:commander'); return p.join(' ');
}
export function fits(d, o) {
  const t = (o.text || '').trim().toLowerCase(), T = typ(d); if (t && !(d.name + ' ' + txt(d) + ' ' + T).toLowerCase().includes(t)) return false; if (o.is && !o.is(d) || o.lead && !canLead(d)) return false; if (o.role && !rolesOf(d).includes(o.role)) return false; if (o.type && !T.includes(o.type)) return false; if (o.sub && !T.includes(o.sub)) return false;
  if (o.min != null && d.cmc < o.min || o.max != null && d.cmc > o.max || o.usd && !(d.usd < o.usd)) return false; if (o.ci && d.ci?.some(c => !o.ci.includes(c))) return false; if (o.over && o.over.some(c => !d.ci?.includes(c))) return false; return !d.legal || ['legal', 'restricted'].includes(d.legal);
}
// What the mana value filter says, as [least, most]. Anything that isn't a number means any.
export const MANA = ['Any mana value', '0–1', '2', '3', '4', '5', '6+'];
export function manaOf(l) { const m = /^(\d+)(?:–(\d+)|(\+))?$/.exec(l || ''); return m ? [+m[1], m[3] ? null : +(m[2] ?? m[1])] : [null, null]; }
// Why a card that was asked for by name isn't among the others: [in short, in a sentence], or null.
export function outside(d, o) {
  if (d.legal && !['legal', 'restricted'].includes(d.legal)) return ['Not allowed', 'It isn’t allowed in Commander.']; if (o.ci && d.ci?.some(c => !o.ci.includes(c))) return ['Wrong colors', 'It’s outside your commander’s colors.']; return fits(d, { ...o, text: '' }) ? null : ['Filtered out', 'Your filters would hide it.'];
}
// The questions worth asking when this card leaves the deck, best first.
export function ideas(c, d, ci) {
  const def = c.def, n = Math.round(def.cmc || 0), out = [], put = (label, o) => out.push([label, { ci, ...o }]); if (c.commander) return [['Same colors', { lead: true, ci: def.ci, over: def.ci }], ['Any commander', { lead: true }]];
  const R = rolesOf(def).slice(0, 3), t = tribe(d.cards), k = kind(def); for (const r of R) put(roleName(r), { role: r }); if (t && k === 'Creature') put(herd(t), { sub: t }); if (k !== 'Land') { if (k !== 'Other') put(`${k === 'Sorcery' ? 'Sorceries' : k + 's'}, same cost`, { type: k, min: n, max: n }); if (n > 1) put('Cheaper to cast', { ...(R[0] ? { role: R[0] } : { type: k }), max: n - 1 }); } put('Under $1', { ...(R[0] ? { role: R[0] } : { type: k }), usd: 1 }); return out;
}
// What's different from the deck it started as. Another printing of the same card isn't a change.
export function changes(base, cards) { const n = {}; for (const c of cards) n[c.def.name] = (n[c.def.name] || 0) + c.q; for (const b of base || []) n[b.name] = (n[b.name] || 0) - b.q; const L = Object.entries(n).filter(([, q]) => q).sort((a, b) => a[0].localeCompare(b[0])); return { in: L.filter(([, q]) => q > 0), out: L.filter(([, q]) => q < 0).map(([k, q]) => [k, -q]) }; }
// Basic lands to fill a deck up, shared out by the mana its cards ask for.
export function basics(cards, ci, n) { const L = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' }; if (n < 1) return []; if (!ci?.length) return [{ name: 'Wastes', q: n }]; const w = Object.fromEntries(ci.map(k => [k, 1])); for (const c of cards) for (const f of c.def.faces) for (const m of (f.cost || '').matchAll(/[WUBRG]/g)) if (w[m[0]]) w[m[0]] += c.q; const all = Object.values(w).reduce((a, b) => a + b), out = ci.map(k => ({ name: L[k], q: Math.floor(n * w[k] / all), r: n * w[k] / all % 1 })); let left = n - out.reduce((s, x) => s + x.q, 0); for (const x of [...out].sort((a, b) => b.r - a.r)) if (left-- > 0) x.q++; return out.filter(x => x.q).map(({ name, q }) => ({ name, q })); }
// What's left in a library, by kind: [[what, how many, the chance the next card is one]], the likeliest first and lands always on top.
export function odds(defs) {
  const n = {}; for (const d of defs) { const k = isLand(d) ? 'Land' : kind(d); n[k] = (n[k] || 0) + 1; } const all = defs.length || 1, land = n.Land || 0; delete n.Land;
  return [['Land', land, land / all], ...Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v, v / all])];
}
