// Reads a card's printed text and works out (1) which animation suits it and (2) which one-tap
// actions to offer. It assists the players; it is not a rules engine.
import { kind } from './count.js';
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, thirteen: 13, twenty: 20 };
const n = w => (w == null ? 1 : NUM[w.toLowerCase()] ?? (parseInt(w, 10) || 1));
const W = '(a|an|one|two|three|four|five|six|seven|eight|nine|ten|thirteen|twenty|\\d+)';
const re = (s, f = 'i') => new RegExp(s, f);
const strip = t => (t || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ');

const THEMES = [
  ['extraturn', /take an extra turn/], ['wipe', /(destroy|exile) (all|each) |each creature gets -|deals? \w+ damage to each creature|return all|all creatures get -/],
  ['counterspell', /counter (target|that|it|up to)/], ['reanimate', /from (a|your|any) graveyard (on)?to the battlefield|return .{0,60}graveyard to the battlefield/],
  ['destroy', /destroy (target|up to|another target)/], ['exile', /exile (target|up to|another target)/], ['damage', /deals? (\w+|damage equal).{0,24}damage|fights?/],
  ['drain', /(opponent|player) loses .{0,20}life/], ['bounce', /return (target|up to|another target).{0,60}owner's hand/], ['control', /gain control of/],
  ['token', /create .{0,90}token/], ['ramp', /search your library for .{0,60}lands? cards?|add (\{|one|two|three|x)/], ['tutor', /search your library/],
  ['draw', /draws? (\w+ )?cards?/], ['lifegain', /you gain .{0,16}life/], ['counters', /\+1\/\+1 counter/], ['mill', /mills? /], ['discard', /discards? /],
  ['ward', /hexproof|indestructible|protection from|ward|prevent all/], ['buff', /gets? \+|gain (flying|haste|trample|double strike)/],
];
export function themeOf(def, face = 0) { const t = strip(def?.faces?.[face]?.text).toLowerCase(); for (const [k, r] of THEMES) if (r.test(t)) return k; return 'cast'; }

export function colorOf(def) { const c = def?.colors?.length ? def.colors : def?.ci || []; return c.length === 1 ? c[0] : c.length > 1 ? 'M' : 'C'; }

// Each action: {label, icon, act} runs straight away; {label, icon, target} waits for a tap on a target.
export function quickActions(def, face = 0, defs = {}) {
  const f = def?.faces?.[face]; if (!f) return [];
  const t = strip(f.text), low = t.toLowerCase(), out = [], seen = new Set(); let m;
  const add = (label, icon, o) => { if (!seen.has(label) && out.length < 7) { seen.add(label); out.push({ label, icon, ...o }); } };
  if ((m = low.match(re(`each opponent loses ${W} life`)))) add(`Each opponent loses ${n(m[1])}`, 'skull', { act: { a: 'lifeEach', d: -n(m[1]), self: /gain life equal to the life lost/.test(low) ? 'sum' : (low.match(re(`and you gain ${W} life`)) ? n(low.match(re(`and you gain ${W} life`))[1]) : 0) } });
  if ((m = low.match(re(`deals? ${W} damage to each opponent`)))) add(`${n(m[1])} damage to each opponent`, 'bolt', { act: { a: 'lifeEach', d: -n(m[1]), bolt: 1 } });
  if ((m = low.match(re(`deals? ${W} damage to (any target|target|up to|another|each of|the)`)))) add(`Deal ${n(m[1])} damage`, 'bolt', { target: { kind: 'damage', n: n(m[1]) } });
  else if (/deals? (x|damage equal|that much)/.test(low)) add('Deal damage…', 'bolt', { target: { kind: 'damage', ask: true } });
  if ((m = low.match(/(destroy|exile) (all|each) (?:other )?(?:nontoken )?(creature|artifact|enchantment|planeswalker|nonland|land)/))) add(`${m[1] === 'exile' ? 'Exile' : 'Destroy'} all ${m[3] === 'nonland' ? 'nonland permanents' : m[3] + 's'}`, 'wave', { act: { a: 'wipe', what: m[3] + 's', how: m[1] }, confirm: true });
  if (/return all (nonland permanents|creatures)/.test(low)) add('Return all to hands', 'wave', { act: { a: 'wipe', what: /return all creatures/.test(low) ? 'creatures' : 'nonlands', how: 'bounce' }, confirm: true });
  if (/owner of target .{0,40} shuffles it into|shuffle target .{0,60} into (its|their) owner|target .{0,50}'s owner shuffles/.test(low)) add('Shuffle target into its library', 'shuffle', { target: { kind: 'tuck' } });
  if (/destroy (target|up to|another target)/.test(low)) add('Destroy target', 'shatter', { target: { kind: 'destroy' } });
  if (/attach (~|it|this \w+|[\w ,'’-]{2,40}) to target|^enchant \w+$/m.test(String(f.text).toLowerCase())) add('Choose what to attach it to', 'link', { target: { kind: 'attach' } });
  if (/exile (target|up to|another target)/.test(low)) add('Exile target', 'mote', { target: { kind: 'exile' } });
  if ((m = /counter (target [^.]*?(?:spell|ability)[^.]*|that spell)/i.exec(t))) add(/abilit/.test(m[1]) ? 'Counter it' : 'Counter a spell', 'ward', { counter: `Counter ${/^that/.test(m[1]) ? 'target spell' : m[1]}.` });
  if (/return (target|up to|another target).{0,60}owner's hand/.test(low)) add('Return target to hand', 'swirl', { target: { kind: 'bounce' } });
  if (/gain control of/.test(low)) add('Take control of target', 'hand', { target: { kind: 'control' } });
  if ((m = low.match(re(`(each player|each opponent|target player|you|,|\\.|^|then|may|and|:)\\s*(?:may )?draws? ${W} cards?`)))) { const k = n(m[2]); if (/each player/.test(m[1])) add(`Everyone draws ${k}`, 'cards', { act: { a: 'drawEach', n: k } }); else if (!/each opponent/.test(m[1])) add(`Draw ${k}`, 'cards', { act: { a: 'draw', n: k } }); }
  if ((m = low.match(re(`you gain ${W} life`)))) add(`Gain ${n(m[1])} life`, 'heart', { act: { a: 'life', d: n(m[1]) } });
  if ((m = low.match(re(`(?:you lose|pay) ${W} life`)))) add(`Lose ${n(m[1])} life`, 'skull', { act: { a: 'life', d: -n(m[1]) } });
  const tm = [...low.matchAll(re(`create ${W} ([^.]{0,90}?)tokens?`, 'g'))];
  for (const [i, id] of (def.tokens || []).entries()) { const d = defs[id]; if (!d) continue; const hit = tm.find(x => x[2].includes(d.name.toLowerCase())) || tm[i]; const k = hit ? n(hit[1]) : 1; add(`Create ${k > 1 ? k + ' ' : ''}${d.name}`, 'portal', { act: { a: 'token', defId: id, n: k, tapped: !!hit && /tapped/.test(hit[2]) } }); }
  /* "each … you control" is all of them at once. Only a card that says so asks for a target. */
  if ((m = t.match(re(`put ${W} \\+1/\\+1 counters? on each ((?:other )?[^.,;]+? you control)(?=[.,;]|$| and )`))) && kind(m[2])) { const who = m[2].replace(/ you control$/, '').replace(/creature$/, 'creatures'), k = n(m[1]); add(`${k > 1 ? `${k} +1/+1 counters` : 'A +1/+1 counter'} on ${who === 'creatures' ? 'all my creatures' : `each ${m[2].replace(/ you control$/, '')}`}`, 'up', { act: { a: 'counter', each: m[2], kind: '+1/+1', d: k } }); }
  else if ((m = low.match(re(`put ${W} \\+1/\\+1 counters? on (?!each (?!of ))`)))) add(`Add ${n(m[1])} +1/+1`, 'up', { target: { kind: 'counter', ck: '+1/+1', n: n(m[1]) } });
  if ((m = low.match(/scry (\d+)/))) add(`Scry ${m[1]}`, 'eye', { act: { a: 'peek', mode: 'scry', n: +m[1] } });
  if ((m = low.match(/surveil (\d+)/))) add(`Surveil ${m[1]}`, 'eye', { act: { a: 'peek', mode: 'surveil', n: +m[1] } });
  if ((m = low.match(re(`look at the top ${W} cards`)))) add(`Look at top ${n(m[1])}`, 'eye', { act: { a: 'peek', mode: 'look', n: n(m[1]) } });
  if ((m = low.match(re(`mills? ${W} cards?`)))) add(`Mill ${n(m[1])}`, 'mill', { act: { a: 'mill', n: n(m[1]) } });
  if (/search your library/.test(low)) add('Search library', 'search', { act: { a: 'peek', mode: 'search' } }); else if (/\bshuffles? (your|their|his or her|all|the|each|it|them|this|those)\b/.test(low) && !/owners? shuffles?/.test(low)) add('Shuffle your deck', 'shuffle', { act: { a: 'shuffle' } });
  if (/proliferate/.test(low)) add('Proliferate', 'up', { act: { a: 'proliferate' } });
  if (/become the monarch/.test(low)) add('Become the monarch', 'crown', { act: { a: 'crown', kind: 'monarch' } });
  if (/take the initiative/.test(low)) add('Take the initiative', 'crown', { act: { a: 'crown', kind: 'initiative' } });
  if (/roll a d20/.test(low)) add('Roll a d20', 'die', { act: { a: 'roll', sides: 20 } });
  if (/flip a coin/.test(low)) add('Flip a coin', 'die', { act: { a: 'roll', sides: 2 } });
  return out;
}
export const loyaltyLines = text => [...(text || '').matchAll(/^\[?([+−-]?\d+|[+−-]X|0)\]?:\s*(.+)$/gm)].map(m => ({ d: parseInt(m[1].replace('−', '-'), 10) || 0, text: m[2] }));
