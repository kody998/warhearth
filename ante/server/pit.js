// Finds opponents, runs matches, keeps the clock, and settles. One match per player at a time.
import { act, checkDeck, create, idle, options, tellTo, view } from '../shared/engine.js';
import { think } from '../shared/bot.js';
import { CARDS, STARTER } from '../shared/cards.js';
import { LOOKS } from '../shared/looks.js';
import { coin, fingerprint, isSeed, newSeed, shuffle } from '../shared/fair.js';

const NAMES = ['Mags', 'Old Tully', 'Brisket', 'The Curate', 'Nan Pike', 'Dov'];
const pick = a => a[Math.floor(Math.random() * a.length)];

export function openPit(house, send, { clock = 45000, away = 6000, botPause = () => 700 + Math.random() * 900 } = {}) {
  const queue = new Map(), seated = new Map(), sealed = new Map(); // ante → waiting player, player → match, player → { secret, … }
  const bad = why => { throw Object.assign(new Error(why), { code: 400 }); };

  const pit = {
    playing: id => seated.has(id), waiting: id => [...queue.values()].some(w => w.id === id),
    // Step 1: the server commits to its secret.
    async sit(id, { ante, practice }) {
      if (seated.has(id)) bad('You’re already at a table.'); pit.leave(id);
      const deck = [...house.home(id).deck]; checkDeck(deck, house.owned(id)); if (!practice) house.maySit(id, ante);
      const secret = newSeed(), seat = { id, name: house.player(id).name, wear: house.worn(id), deck, ante, practice: !!practice, secret, print: await fingerprint(secret) }; sealed.set(id, seat);
      return { t: 'sealed', print: seat.print, deck };
    },
    // Step 2: the player adds their own number, and only now can be matched.
    async ready(id, seed) {
      const seat = sealed.get(id); if (!seat || !isSeed(seed)) bad('Sit down first.'); sealed.delete(id); seat.seed = seed; if (seated.has(id)) return;
      if (seat.practice) return start([seat, { bot: true, name: pick(NAMES), wear: { back: pick(LOOKS.filter(l => l.kind === 'back')).id, cloth: pick(LOOKS.filter(l => l.kind === 'cloth')).id }, deck: Math.random() < .5 ? STARTER : CARDS.map(c => c.id).sort(() => Math.random() - .5).slice(0, 12), secret: newSeed(), seed: newSeed() }], null);
      const rival = queue.get(seat.ante); if (!rival || rival.id === id) { queue.set(seat.ante, seat); return send(id, { t: 'waiting', ante: seat.ante }); }
      queue.delete(seat.ante); let match;
      try { match = house.open(seat.ante, rival.id, id); } catch {
        // Somebody spent their chips while waiting. Find out who, tell them, and keep the other in the queue.
        for (const s of [rival, seat]) { try { house.maySit(s.id, s.ante); queue.set(s.ante, s); send(s.id, { t: 'waiting', ante: s.ante }); } catch (e) { send(s.id, { t: 'unseated', why: e.message }); } }
        return;
      }
      return start([rival, seat], match);
    },
    leave(id) { sealed.delete(id); for (const [k, w] of queue) if (w.id === id) queue.delete(k); },
    act(id, a) {
      const m = seated.get(id); if (!m || !m.s) bad('You’re not at a table.'); const seat = m.seats.findIndex(x => x.id === id);
      m.missed[seat] = false; step(m, seat, a);
    },
    // Everything a returning device needs.
    look(id) { const m = seated.get(id); if (m?.s) send(id, state(m, m.seats.findIndex(x => x.id === id), [])); return !!m; },
    count: () => ({ playing: new Set(seated.values()).size, waiting: Object.fromEntries([...queue].map(([k]) => [k, 1])) }),
    stop() { for (const m of new Set(seated.values())) { clearTimeout(m.timer); clearTimeout(m.botTimer); if (m.id) house.refund(m.id); } seated.clear(); queue.clear(); },
  };

  async function start(seats, id) {
    const m = { id, seats, missed: [false, false], ante: seats[0].ante || 0 }; for (const s of seats) if (s.id) seated.set(s.id, m);
    try {
      m.orders = await Promise.all(seats.map(s => shuffle(s.deck, s.secret, s.seed))); m.s = create(m.orders, await coin(seats.map(s => s.secret), seats.map(s => s.seed)));
    } catch (e) { console.error(e); if (id) house.refund(id); for (const s of seats) if (s.id) { seated.delete(s.id); send(s.id, { t: 'unseated', why: 'That match couldn’t start. Your chips are back.' }); } return; }
    tell(m, []);
  }
  const state = (m, seat, events, end) => ({ t: 'match', id: m.id, ante: m.ante, rival: m.seats[1 - seat].name, wear: { me: m.seats[seat].wear, foe: m.seats[1 - seat].wear }, practice: !m.id, view: view(m.s, seat), events: tellTo(events, seat), left: m.until ? Math.max(0, m.until - Date.now()) : null, ...end });

  function tell(m, events) {
    clearTimeout(m.timer); clearTimeout(m.botTimer);
    if (m.s.over) return finish(m, events);
    // Practice has no clock. In a staked match, someone who missed their last turn gets a short one until they act again.
    const due = [0, 1].filter(i => options(m.s, i).length);
    if (m.id) { const ms = due.every(i => m.missed[i]) ? away : clock; m.until = Date.now() + ms; m.timer = setTimeout(() => { for (const i of [0, 1]) if (!m.s.over && due.includes(i) && options(m.s, i).length) { m.missed[i] = true; step(m, i, idle(m.s, i)); } }, ms); }
    m.seats.forEach((s, i) => { if (s.id) send(s.id, state(m, i, events)); });
    const b = m.seats.findIndex(s => s.bot); if (b >= 0 && options(m.s, b).length) m.botTimer = setTimeout(() => step(m, b, think(view(m.s, b), m.seats[b].deck)), botPause());
  }
  function step(m, seat, a) {
    const round = m.s.round, was = m.s.phase, events = act(m.s, seat, a);
    // One player has chosen and the other hasn't: the clock keeps running, and nobody learns what was chosen.
    if (!events.length && was === 'pick') { m.seats.forEach((s, i) => { if (s.id) send(s.id, state(m, i, [])); }); return; }
    m.lastRound = round; tell(m, events);
  }
  function finish(m, events) {
    const { winner, how } = m.s.over; let money = null;
    if (m.id) try { money = house.settle(m.id, { put: m.s.seats.map(x => x.put), winner, how, round: m.lastRound }); } catch (e) { console.error('settle', m.id, e); house.refund(m.id); }
    m.until = null; for (const s of m.seats) if (s.id) seated.delete(s.id);
    m.seats.forEach((s, i) => { if (s.id) send(s.id, state(m, i, events, { end: { money: money && { pot: money.pot, fee: money.fee, net: money.net[i] }, proof: { secret: s.secret, print: s.print, seed: s.seed, deck: s.deck, order: m.orders[i] } } })); });
  }
  return pit;
}
