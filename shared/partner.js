// Two commanders: which cards may lead a deck together, and what to look for when somebody wants a second one. It goes by what's printed on the cards, because the kinds of partner don't mix.
import { canLead } from './roles.js';
const same = s => String(s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim(), lines = d => (d?.faces || []).flatMap(f => String(f.text || '').split('\n')).map(l => l.trim()), type = d => d?.faces?.[0]?.type || '', names = d => [d.name, ...d.faces.map(f => f.name)].map(same), short = n => n.split(' // ')[0];
const isGround = d => /\bLegendary\b/.test(type(d)) && /\bBackground\b/.test(type(d)), isDoctor = d => /\bLegendary\b.*\bCreature\b.*— Time Lord Doctor$/.test(type(d).trim()); // the Doctor is a Time Lord Doctor and nothing else
// Everything on a card that lets it share the lead: [kind, and for some the name or the words it asks for].
export function bonds(d) {
  const out = []; for (const l of lines(d)) {
    let m; if ((m = /(?:^|, )partner with ([^(]+?)\s*(?:\(|$)/i.exec(l))) out.push(['name', m[1]]); else if ((m = /^partner ?[—–] ?([^(]+?)\s*(?:\(|$)/i.exec(l))) out.push(['alike', m[1]]); else if (/^friends forever\b/i.test(l)) out.push(['alike', 'Friends forever']); else if (/(?:^|, )partner\s*(?:\(|$)/i.test(l)) out.push(['any']);
    if (/^choose a background\b/i.test(l)) out.push(['picks']); if (/^doctor['’]s companion\b/i.test(l)) out.push(['friend']);
  }
  if (isGround(d)) out.push(['ground']); if (isDoctor(d)) out.push(['doctor']); if (!out.length && d?.partner && !lines(d).some(Boolean)) out.push(['any']); /* a card that came without its text */ return out;
}
// A Background only ever comes second.
export const alone = d => !isGround(d) || canLead(d);
const FITS = { any: 'any', picks: 'ground', ground: 'picks', friend: 'doctor', doctor: 'friend' };
// May these two lead a deck together?
export function pairs(a, b) {
  if (!a?.faces || !b?.faces || same(a.name) === same(b.name) || ![a, b].every(d => canLead(d) || isGround(d))) return false; const A = bonds(a), B = bonds(b);
  return A.some(([k, x]) => (k === 'name' ? names(b).includes(same(x)) && B.some(([j, y]) => j === 'name' && names(a).includes(same(y))) : B.some(([j, y]) => (k === 'alike' ? j === k && same(x) === same(y) : j === FITS[k]))));
}
// What to call the second commander, what to say about it, and how to look for one (see toQuery in roles.js), or null for a card that always leads alone.
const SAY = {
  any: ['a partner', () => 'Anybody else with Partner can lead with {me}.', () => 'keyword:partner -o:"partner with" -o:"partner—"'],
  name: ['a partner', n => `${n} is the one who can lead with {me}.`, n => `!"${n.replace(/"/g, '')}"`],
  alike: ['a partner', w => `Anybody else with “${w}” can lead with {me}.`, w => `(o:"partner—${w.replace(/"/g, '')}" or o:"${w.replace(/"/g, '')}")`],
  picks: ['a Background', () => 'A Background leads with {me} and makes your commander stronger.', () => 't:background t:legendary'],
  ground: ['a commander', () => 'Somebody who chooses a Background can lead with {me}.', () => 'o:"choose a background"'],
  friend: ['a Doctor', () => 'Any of the Doctors can lead with {me}.', () => 't:"time lord doctor"'],
  doctor: ['a companion', () => 'Any of the Doctor’s companions can lead with {me}.', () => 'o:"doctor\'s companion"'],
};
export function seeks(d) {
  if (!canLead(d) && !isGround(d)) return null; const B = bonds(d).filter(([k], i, l) => l.findIndex(x => x[0] === k) === i); if (!B.length) return null; const me = short(d.name);
  return { what: B.length > 1 ? 'a partner' : SAY[B[0][0]][0], one: B.length === 1 && B[0][0] === 'name' ? B[0][1] : null, say: B.map(([k, x]) => SAY[k][1](x).replace('{me}', me)).join(' '), raw: B.length > 1 ? `(${B.map(([k, x]) => `(${SAY[k][2](x)})`).join(' or ')})` : SAY[B[0][0]][2](B[0][1]), is: c => pairs(d, c) };
}
