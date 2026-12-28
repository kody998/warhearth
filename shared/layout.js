// Where permanents sit on a playmat: creatures in front, lands at the back, everything else between.
// Identical lands and tokens fan out in small stacks so a full board still fits. A pile (see pile.js) is one card, next to others of its kind. A card is about .165 of a mat wide and .32 deep.
// Rows nearer the player lie on top, so where cards must overlap, their names and pictures stay in sight.
const row = t => (/Creature/.test(t) ? 'c' : /Land/.test(t) ? 'l' : 'o');
export function arrange(list, typeOf) { // list: one player's battlefield cards in the order they arrived; sets x, y and z
  const hosts = new Set(list.map(c => c.att).filter(Boolean)), rows = { c: [], o: [], l: [] }; let z = 0;
  for (const c of list) {
    if (c.att) continue; const t = typeOf(c), r = rows[row(t)], plain = !(c.n > 1) && (c.token || r === rows.l) && !hosts.has(c.iid) && !Object.keys(c.counters || {}).length, g = plain && r.find(g => g.plain && g.def === c.def && g.cards.length < 6);
    if (g) g.cards.push(c); else { const g = { plain, def: c.def, cards: [c] }, k = c.token || c.n > 1 ? r.findLastIndex(x => x.def === c.def) : -1; k < 0 ? r.push(g) : r.splice(k + 1, 0, g); }
  }
  const place = (groups, y) => {
    const wide = g => (g.cards.length - 1) * .022, span = groups.reduce((s, g, i) => s + wide(g) + (i ? .168 : 0), 0), k = Math.min(1, .66 / (span || 1)); let x = .415 - span * k / 2;
    groups.forEach(g => { g.cards.forEach((c, n) => { c.x = x + n * .022 * k; c.y = y + n * .01; c.z = ++z; }); x += (wide(g) + .168) * k; });
  };
  const two = rows.c.length > 7, half = two ? Math.ceil(rows.c.length / 2) : rows.c.length, four = two && rows.o.length;
  place(rows.c.slice(0, half), .17); place(rows.c.slice(half), four ? .385 : .5); place(rows.o, four ? .605 : .5); place(rows.l, .815);
  for (const c of list) if (c.att) { const h = list.find(x => x.iid === c.att); c.x = h?.x ?? .5; c.y = h?.y ?? .5; c.z = h ? h.z - .5 : ++z; }
}
