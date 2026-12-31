// Repeating what you just did: the steps in plain words, and how often.
export const MOST = 1000;
const DULL = /^(Pass priority|Pay mana|Pay the cost of .*|Make a choice|Finish choosing targets)$/;
// The engine's list of steps, "4. Use Kiki-Jiki, Mirror Breaker", as people would say it. i is the place in the engine's own list, n how many times in a row.
export function stepsOf(list, from = 0) {
  const out = []; list.forEach((raw, i) => {
    if (i < from) return; const s = String(raw).replace(/^\d+\. /, '').trim(); if (!s || DULL.test(s)) return; const x = /^(Use|Target|Choose|Activate) (.+)$/s.exec(s), t = !x ? s.replace(/^\.\.\.and (\d+) more steps$/, 'and $1 more') : x[1] === 'Use' ? x[2] : x[1] === 'Activate' ? x[2].replace(/: .*$/s, '') : `${x[1] === 'Target' ? 'targets' : 'chooses'} ${x[2]}`;
    const last = out.at(-1); if (last?.t === t) last.n++; else out.push({ i, t, n: 1 });
  }); return out;
}
// How many of the last ones make a round, if the list ends in the same thing twice. 0: it doesn't.
export function rounds(l, real = () => true) { for (let p = 1; p * 2 <= l.length; p++) if (l.slice(-p).every((x, i) => x === l[l.length - 2 * p + i]) && l.slice(-p).some(real)) return p; return 0; }
// Where one round begins. Whoever did the same thing twice in a row means that. Otherwise it's what the engine thinks: everything since they last had nothing going on,
// which leaves out what a combo does before anything goes on the stack, such as tapping for mana.
export function begins(list, guess = 0) {
  const all = list.map(x => String(x).replace(/^\d+\. /, '').trim()), real = x => !DULL.test(x), p = rounds(all, real); if (p) return all.length - p;
  // The passes in between can differ from one round to the next.
  const some = all.map((x, i) => [x, i]).filter(([x]) => !/^(Pass priority|Pay )/.test(x)), q = rounds(some.map(x => x[0]), real); return q ? some.at(-q)[1] : guess;
}
// How long is left, roughly.
export const about = s => (s < 6 ? 'a few seconds left' : s < 55 ? `about ${Math.ceil(s / 5) * 5} seconds left` : s < 90 ? 'about a minute left' : `about ${Math.round(s / 60)} minutes left`);
