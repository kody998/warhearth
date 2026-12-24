// Where permanents sit on a playmat: creatures in front, lands at the back, everything else between.
// Identical lands and tokens fan out in small stacks so a full board still fits.
const row = t => (/Creature/.test(t) ? 'c' : /Land/.test(t) ? 'l' : 'o');
export function arrange(list, typeOf) { // list: one player's battlefield cards in the order they arrived; sets x, y and z
  const hosts = new Set(list.map(c => c.att).filter(Boolean)), rows = { c: [], o: [], l: [] }; let z = 0;
  for (const c of list) {
    if (c.att) continue; const t = typeOf(c), r = rows[row(t)], plain = (c.token || r === rows.l) && !hosts.has(c.iid) && !Object.keys(c.counters || {}).length, g = plain && r.find(g => g.plain && g.def === c.def && g.cards.length < 6);
    if (g) g.cards.push(c); else r.push({ plain, def: c.def, cards: [c] });
  }
  const place = (groups, y) => {
    const w = groups.map(g => .112 + (g.cards.length - 1) * .015), total = w.reduce((a, b) => a + b, 0), k = Math.min(1, .77 / (total || 1)); let x = .43 - total * k / 2;
    groups.forEach((g, i) => { g.cards.forEach((c, n) => { c.x = Math.min(.82, Math.max(.05, x + (.056 + n * .015) * k)); c.y = y - n * .024; c.z = ++z; }); x += w[i] * k; });
  };
  const two = rows.c.length > 9, half = Math.ceil(rows.c.length / 2); place(rows.l, .86); place(rows.o, two ? .58 : .53);
  if (two) { place(rows.c.slice(half), .33); place(rows.c.slice(0, half), .11); } else place(rows.c, .2);
  for (const c of list) if (c.att) { const h = list.find(x => x.iid === c.att); c.x = h?.x ?? .5; c.y = h?.y ?? .5; c.z = h ? h.z - .5 : ++z; }
}
