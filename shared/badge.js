// The small plate on a card on the table: its power and toughness when they aren't what's printed, its counters, its damage and its note.
// Power and toughness always come from numericPT, the same place the card panel, the attack picker and combat take them from.
import { stats, brief } from './brief.js';
import { star, starless } from './count.js';
import { numericPT } from './engine.js';
const whole = f => /^\d+$/.test(`${f?.p ?? '-'}${f?.t ?? '-'}`);
// rs: the game with its card definitions. c: the card. f: the face that's up. Returns null when there's nothing to say, and otherwise `sig`, which changes whenever anything on the plate does.
export function badge(rs, c, f) {
  if (!c) return null; const ks = Object.entries(c.counters || {}), creature = /Creature/.test(c.type || f?.type || ''), pt = (!c.hidden || c.pt) && (creature || c.dmg || c.down || ks.length) ? numericPT(rs, c) : null;
  // The rules engine knows the numbers of cards that print a star. Without it, the ones whose words can be counted are shown and the rest are left to the players. A face-down card is a 2/2.
  const printed = c.down ? { p: 2, t: 2 } : f, changed = !!pt && (c.pt || whole(printed) || !!star(rs, c) && !starless(rs, c)) && (String(pt.p) !== String(printed?.p) || String(pt.t) !== String(printed?.t)); if (!ks.length && !c.dmg && !c.note && !changed) return null;
  // Damage doesn't make a creature smaller: a 6/5 with four damage stays a 6/5, and the four stands beside it. So this plate says the same as the card.
  const text = pt && stats(pt.p, pt.t); return { text: text || '', hurt: !!c.dmg, hit: c.dmg ? `−${brief(c.dmg)}` : '', ks, note: c.note || '', sig: JSON.stringify([text, pt?.p, pt?.t, c.dmg || 0, c.counters, c.note]) };
}
