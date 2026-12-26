// How long the table lingers on each moment, so people can follow what the computer players do.
// The numbers are for the quickest setting. Slower ones stretch them, and "step" waits for a tap.
export const LINGER = { cast: 900, trigger: 700, resolve: 750, countered: 900, attack: 1000, block: 700, combat: 1200, turn: 700, wipe: 1300, move: 260, token: 450, fx: 600, life: 350, counter: 300, draw: 220, mill: 500, out: 1500, crown: 700, day: 900, control: 700, attach: 450, pcounter: 500, reveal: 700, discard: 400, flip: 500, shuffle: 120 };
export const PACES = [['step', 'Step by step', 'Everything waits for you to tap Next.'], ['slow', 'Slow', 'Time to read each card as it’s played.'], ['normal', 'Normal', 'Easy to follow.'], ['fast', 'Fast', 'For people who know the cards.']];
const STRETCH = { step: 3, slow: 3, normal: 1.7, fast: 1 };
export const paceOf = p => (STRETCH[p] ? p : 'normal');
// A shuffle is always the same length on the table, so someone else's holds it for as long as that takes. `before` is the turn it was: mulligans don't count.
export const mixing = (events, pace, me, before = 1) => (before && events.some(e => e.e === 'shuffle' && e.pid !== me) ? pace === 'fast' ? 2400 : 3500 : 0);
// How long one batch of events holds the table. `words` is how much there is to read, in letters.
export function dwell(events, pace, words = 0) {
  const long = Math.max(0, ...events.map(e => LINGER[e.e] || 0)), k = paceOf(pace); if (!long) return 0; const read = k === 'fast' ? 0 : Math.min(2600, words * (k === 'normal' ? 13 : 26));
  return Math.max(long * STRETCH[k], read);
}
// Falling a long way behind helps nobody, except someone who asked for slow.
export const hurry = (pace, n) => (pace === 'slow' || pace === 'step' ? 1 : pace === 'fast' ? (n > 40 ? .12 : n > 18 ? .35 : n > 8 ? .65 : 1) : n > 90 ? .3 : n > 45 ? .6 : 1);
// Who a moment belongs to. Your own moves never make you wait.
export function whose(e, v, old) { const c = i => v.cards[i] || old?.cards[i]; if (e.pid) return e.pid; const i = e.iid || e.iids?.[0] || e.list?.[0]?.iid || e.hits?.[0]?.iid || e.hit?.[0]?.iid; return c(i)?.ctrl || c(e.src)?.ctrl || v.turn.active; }
// In step by step, which of a computer player's moves are worth a tap. Handing over to a person isn't.
const SEE = new Set(['cast', 'trigger', 'countered', 'attack', 'block', 'combat', 'wipe', 'token', 'fx', 'life', 'counter', 'pcounter', 'mill', 'out', 'crown', 'day', 'control', 'attach', 'reveal', 'flip', 'done', 'resolve', 'shuffle']);
export const stops = (events, s) => events.some(e => SEE.has(e.e) || e.e === 'move') && !(events.some(e => e.e === 'turn') && !s.players[s.turn.active]?.bot);
