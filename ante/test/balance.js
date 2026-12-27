// npm run balance [matches]: practice matches between bots with random decks, to find cards that win too much or too little,
// and to make sure the free starter deck holds its own. Uses every processor core but one.
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { CARDS, STARTER } from '../shared/cards.js';
import { act, create, options, view } from '../shared/engine.js';
import { think } from '../shared/bot.js';

const mix = a => a.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]), random = () => mix(CARDS.map(c => c.id)).slice(0, 12);
export function play(decks, opt = {}) { const s = create(decks.map(mix), Math.random() < .5 ? 0 : 1); while (!s.over) for (const p of [0, 1]) if (options(s, p).length) act(s, p, think(view(s, p), decks[p], { tries: 14, bluff: .08, ...opt })); return s; }
const worth = (s, p) => s.over.winner === null ? .5 : +(s.over.winner === p);

function run(N) {
  const t = { n: N, how: {}, pot: 0, bets: 0, lead: 0, start: 0, startN: 0, net: 0, cards: {} }; for (const c of CARDS) t.cards[c.id] = [0, 0, 0, 0];
  for (let g = 0; g < N; g++) {
    const decks = [random(), random()], s = play(decks); t.how[s.over.how] = (t.how[s.over.how] || 0) + 1; t.pot += Math.min(...s.seats.map(x => x.put)) * 2; t.bets += s.seats[0].bets + s.seats[1].bets; t.lead += worth(s, s.first);
    for (const p of [0, 1]) { const v = worth(s, p); for (const id of decks[p]) { t.cards[id][0]++; t.cards[id][1] += v; } for (const e of s.seats[p].line) if (e) { t.cards[e.id][2]++; t.cards[e.id][3] += v; } }
    if (g % 2) { const q = play([STARTER, random()]); t.startN++; t.start += worth(q, 0); }
  }
  return t;
}
if (!isMainThread) parentPort.postMessage(run(workerData));
else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const k = Math.max(1, availableParallelism() - 1), N = +process.argv[2] || 3000, all = await Promise.all(Array.from({ length: k }, () => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: Math.ceil(N / k) }).on('message', ok).on('error', no))));
  const sum = f => all.reduce((n, t) => n + f(t), 0), n = sum(t => t.n), pc = x => +(x * 100).toFixed(1), c = (id, i) => sum(t => t.cards[id][i]);
  console.log(`${n} matches. Ended by ${['power', 'fold', 'blood', 'tie'].map(h => `${h} ${pc(sum(t => t.how[h] || 0) / n)}%`).join(', ')}. Average pot ${(sum(t => t.pot) / n).toFixed(1)} antes, ${(sum(t => t.bets) / n).toFixed(1)} bets. First to bet wins ${pc(sum(t => t.lead) / n)}%. Starter deck against random decks: ${pc(sum(t => t.start) / sum(t => t.startN))}%.`);
  console.log(CARDS.map(x => ({ x, w: pc(c(x.id, 1) / c(x.id, 0)) })).sort((a, b) => b.w - a.w).map(({ x, w }) => `${x.name.padEnd(16)} ${x.cost}  in deck ${w}%  played ${pc(c(x.id, 2) / c(x.id, 0))}%  wins when played ${pc(c(x.id, 3) / c(x.id, 2))}%`).join('\n'));
}
