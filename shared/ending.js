// The turn that decided a game, in a few lines. It's made only of what was said out loud at the table, so it can't give anything away.
// `story`: every line in the order it happened, { k, who, t, turn, on, small }.
const TELLS = { out: 6, hit: 5, attack: 5, wipe: 4, life: 4, damage: 4, extraturn: 4, steal: 3, cast: 3, countered: 3, block: 2, trigger: 2 };
export function ending(story, v, most = 4) {
  const last = story?.at(-1); if (!last || v.solo) return null; const l = story.filter(x => x.turn === last.turn && x.on === last.on && !x.small && !x.quiet && x.k !== 'roll' && x.t); if (!l.length) return null;
  // The end of the turn matters most, and in it whatever hurt somebody. They're told in the order they happened.
  const worth = l.map((x, i) => ({ x, i, w: (TELLS[x.k] || 1) + i / l.length * 3 })).sort((a, b) => b.w - a.w), seen = new Set(), lines = []; for (const w of worth) { if (seen.has(w.x.t) || lines.length >= most) continue; seen.add(w.x.t); lines.push(w); }
  return { n: last.turn, on: last.on, lines: lines.sort((a, b) => a.i - b.i).map(w => ({ t: w.x.t, who: w.x.who, k: w.x.k })) };
}
