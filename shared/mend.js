// Putting a game right by hand: what may be corrected, and how it's said. Both the server and the screens use this, so they agree about it.
// Only what everybody can see may be touched: life, counters, tapped or untapped, and taking a permanent off the table. Never a hand, a library or a hidden card.
export const WAYS = { life: 'Life', counters: 'Counters', tap: 'Tap or untap', exile: 'Take off the table' };
export const COMMON = ['+1/+1', '-1/-1', 'loyalty', 'charge', 'time', 'lore', 'shield', 'stun']; const TOP = 9999;
// A clean copy of what somebody asks for, with how it stands now, or a sentence that says why not.
export function vet(v, m) {
  if (!m || typeof m !== 'object' || !Object.hasOwn(WAYS, m.k)) return 'That can’t be put right by hand.'; const whole = Number.isInteger(m.n) && m.n >= 0 && m.n <= TOP;
  if (m.k === 'life') { const p = Object.hasOwn(v.players, m.pid || '') && v.players[m.pid]; if (!p || p.out) return 'They’re not in this game any more.'; if (!whole || m.n < 1) return 'Life can be set to anything from 1 up.'; return m.n === p.life ? 'Their life is that already.' : { k: 'life', pid: m.pid, n: m.n, was: p.life }; }
  const c = Object.hasOwn(v.cards, m.iid || '') && v.cards[m.iid]; if (!c || c.zone !== 'battlefield') return 'That card isn’t on the table any more.'; const o = { k: m.k, iid: m.iid };
  if (m.k === 'exile') return o; if (m.k === 'tap') return !!m.on === !!c.tapped ? `It’s ${c.tapped ? 'tapped' : 'untapped'} already.` : { ...o, on: !!m.on };
  const kind = String(m.c || '').toLowerCase().slice(0, 24), was = c.counters?.[kind] || 0; if (!/^([+-]\d\/[+-]\d|[a-z][a-z' -]*)$/.test(kind)) return 'Choose a kind of counter.'; if (!whole) return 'Choose how many counters it should have.'; return m.n === was ? 'It has that many already.' : { ...o, c: kind, n: m.n, was };
}
// "Set Rook’s life from 31 to 28." `name` is what the card is called for everybody.
export function words(m, player, name = 'a face-down card') {
  const x = m.n === 1 ? 'counter' : 'counters'; return m.k === 'life' ? `Set ${player}’s life from ${m.was} to ${m.n}` : m.k === 'tap' ? `${m.on ? 'Tap' : 'Untap'} ${player}’s ${name}` : m.k === 'exile' ? `Take ${player}’s ${name} off the table, into exile` : m.n ? `Give ${player}’s ${name} ${m.n} ${m.c} ${x}${m.was ? ` instead of ${m.was}` : ''}` : `Take ${m.was === 1 ? `the ${m.c} counter` : `all ${m.was} ${m.c} counters`} off ${player}’s ${name}`;
}
