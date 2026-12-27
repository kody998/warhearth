// Players, their cards, packs, the market, stakes and the owner's books. Everything that changes chips or cards is one transaction.
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { BY_ID, CARDS, PACK, STARTER } from '../shared/cards.js';
import { checkDeck, MOST } from '../shared/engine.js';
import { LOOK, PLAIN } from '../shared/looks.js';
import { cleanName, openAccounts } from './accounts.js';
import { openLedger } from './ledger.js';
import { openOrders } from './orders.js';
import { upgrade } from './schema.js';

export const TABLES = [10, 50, 250];               // the ante at each table, in chips
export const TABLE_FEE = .05, MARKET_FEE = .05;    // the house's share of a pot, and of a card sale
const WELCOME = 2000, WELCOME_PACKS = 2, TOP_UP = 1000, HOUR = 36e5, DAY = 24 * HOUR;
const bad = (why, code = 400) => Object.assign(new Error(why), { code });

export function openHouse(file, { payments } = {}) {
  const ledger = openLedger(file), { db, all, move, balance } = ledger;
  upgrade(db);
  const player = id => db.prepare('SELECT * FROM players WHERE id = ? AND gone IS NULL').get(id), purse = id => 'p:' + id;
  const give = (id, card) => db.prepare('INSERT INTO owned VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1').run(id, card), part = (id, card) => db.prepare('UPDATE owned SET n = n - 1 WHERE player = ? AND card = ?').run(id, card);
  const owned = id => Object.fromEntries(db.prepare('SELECT card, n FROM owned WHERE player = ? AND n > 0').all(id).map(r => [r.card, r.n]));
  const cap = p => p.next_at && p.next_at <= Date.now() ? p.next_cap : p.cap;
  const lost = id => Math.max(0, -db.prepare('SELECT COALESCE(SUM(CASE WHEN a = ?1 THEN net_a ELSE net_b END), 0) n FROM matches WHERE (a = ?1 OR b = ?1) AND ended > ?2').get(id, Date.now() - DAY).n);
  const atTable = id => db.prepare("SELECT 1 FROM matches WHERE status = 'open' AND (a = ?1 OR b = ?1)").get(id);

  const accounts = openAccounts(ledger), orders = openOrders(ledger, player, payments), looks = id => db.prepare('SELECT item FROM looks WHERE player = ?').all(id).map(l => l.item);

  const house = {
    ledger, player, owned, accounts, orders,
    join(name) {
      name = cleanName(name); const id = randomBytes(8).toString('hex');
      all(() => {
        db.prepare('INSERT INTO players (id, name, at, deck, packs) VALUES (?, ?, ?, ?, ?)').run(id, name, Date.now(), JSON.stringify(STARTER), WELCOME_PACKS);
        for (const c of STARTER) give(id, c); move('welcome', id, [['mint', -WELCOME], [purse(id), WELCOME]]);
      });
      return { id, token: accounts.enter(id) };
    },
    who: token => accounts.who(token)?.id,
    rename(id, name) { db.prepare('UPDATE players SET name = ? WHERE id = ?').run(cleanName(name), id); },
    home(id) {
      const p = player(id), chips = balance(purse(id));
      return { id, name: p.name, login: p.login, devices: accounts.devices(id), looks: looks(id), wear: { back: p.back, cloth: p.cloth }, chips, packs: p.packs, deck: JSON.parse(p.deck), owned: owned(id), topUp: chips < TOP_UP / 2 && !atTable(id) ? Math.max(0, p.topped + 20 * HOUR - Date.now()) : null, limits: { cap: cap(p), next: p.next_at > Date.now() ? { cap: p.next_cap, at: p.next_at } : null, away: p.away > Date.now() ? p.away : null, lost: lost(id) } };
    },
    saveDeck(id, deck) { checkDeck(deck, owned(id)); db.prepare('UPDATE players SET deck = ? WHERE id = ?').run(JSON.stringify(deck), id); },
    topUp(id) {
      const h = house.home(id); if (h.topUp !== 0) throw bad(h.topUp ? 'Your next free chips aren’t ready yet.' : 'Free chips are for players who are nearly out.');
      all(() => { db.prepare('UPDATE players SET topped = ? WHERE id = ?').run(Date.now(), id); move('top-up', `${id}:${Date.now()}`, [['mint', h.chips - TOP_UP], [purse(id), TOP_UP - h.chips]]); });
    },

    // ---- looks. They change nothing but the picture.
    buyLook(id, item) {
      const l = Object.hasOwn(LOOK, item) && LOOK[item]; if (!l) throw bad('No such thing.');
      all(() => { if (!l.price || looks(id).includes(item)) throw bad('You already have that.', 409); move('look', `${id}:${item}`, [[purse(id), -l.price], ['house:looks', l.price]]); db.prepare('INSERT INTO looks VALUES (?, ?)').run(id, item); house.wear(id, item); });
    },
    wear(id, item) { const l = Object.hasOwn(LOOK, item) && LOOK[item]; if (!l) throw bad('No such thing.'); if (l.price && !looks(id).includes(item)) throw bad('You don’t own that yet.'); db.prepare(l.kind === 'back' ? 'UPDATE players SET back = ? WHERE id = ?' : 'UPDATE players SET cloth = ? WHERE id = ?').run(item, id); },
    worn: id => { const p = player(id); return p ? { back: p.back, cloth: p.cloth } : PLAIN; },

    // ---- packs and the market
    buyPack(id) { all(() => { move('pack', randomUUID(), [[purse(id), -PACK.price], ['house:packs', PACK.price]]); db.prepare('UPDATE players SET packs = packs + 1 WHERE id = ?').run(id); }); },
    openPack(id) {
      return all(() => {
        if (!player(id).packs) throw bad('You have no packs to open.'); db.prepare('UPDATE players SET packs = packs - 1 WHERE id = ?').run(id);
        const had = owned(id), draw = () => { let r = randomInt(1e6) / 1e6; const rarity = Object.keys(PACK.odds).find(k => (r -= PACK.odds[k]) < 0) || 'common', pool = CARDS.filter(c => c.rarity === rarity); return pool[randomInt(pool.length)].id; };
        return Array.from({ length: PACK.size }, () => { const card = draw(), fresh = !had[card]; had[card] = 1; give(id, card); return { card, fresh }; });
      });
    },
    market: id => db.prepare('SELECT o.id, o.card, o.price, o.seller, p.name FROM offers o JOIN players p ON p.id = o.seller ORDER BY o.price, o.at LIMIT 300').all().map(({ seller, ...o }) => ({ ...o, mine: seller === id })),
    offer(id, card, price) {
      if (!Object.hasOwn(BY_ID, card)) throw bad('No such card.'); if (!Number.isInteger(price) || price < 1 || price > 1e6) throw bad('Set a price from 1 to 1,000,000 chips.');
      all(() => {
        if (db.prepare('SELECT COUNT(*) n FROM offers WHERE seller = ?').get(id).n >= 20) throw bad('You can have 20 cards for sale at once.');
        const n = owned(id)[card] || 0; if (!n) throw bad('You don’t own that card.'); if (n === 1 && STARTER.includes(card)) throw bad('Keep at least one of each starter card, so you can always play.'); if (n === 1 && JSON.parse(player(id).deck).includes(card)) throw bad('Take that card out of your deck first.');
        part(id, card); db.prepare('INSERT INTO offers VALUES (?, ?, ?, ?, ?)').run(randomUUID(), id, card, price, Date.now());
      });
    },
    // The buyer names the price they saw, so a changed offer can't surprise them.
    take(id, offer, price) {
      return all(() => {
        const o = db.prepare('SELECT * FROM offers WHERE id = ?').get(String(offer)); if (!o) throw bad('That card has already gone.', 409); db.prepare('DELETE FROM offers WHERE id = ?').run(o.id);
        if (o.seller !== id) { if (o.price !== price) throw bad('The price has changed.', 409); const fee = Math.ceil(o.price * MARKET_FEE); move('sale', o.id, [[purse(id), -o.price], [purse(o.seller), o.price - fee], ['house:market', fee]]); }
        give(id, o.card); return { card: o.card };
      });
    },

    // ---- limits. Tighter starts now; looser waits a day.
    setCap(id, to) {
      if (to !== null && (!Number.isInteger(to) || to < 0 || to > 1e9)) throw bad('That limit doesn’t work.');
      const now = cap(player(id)), tighter = to !== null && (now === null || to <= now);
      if (tighter) db.prepare('UPDATE players SET cap = ?, next_cap = NULL, next_at = NULL WHERE id = ?').run(to, id); else if (now !== null) db.prepare('UPDATE players SET cap = ?, next_cap = ?, next_at = ? WHERE id = ?').run(now, to, Date.now() + DAY, id);
    },
    stepAway(id, days) { if (![1, 7, 30].includes(days)) throw bad('Choose 1, 7 or 30 days.'); db.prepare('UPDATE players SET away = MAX(away, ?) WHERE id = ?').run(Date.now() + days * DAY, id); },

    // ---- stakes
    maySit(id, ante) {
      if (!TABLES.includes(ante)) throw bad('There’s no table with that ante.'); const p = player(id), c = cap(p), hold = ante * MOST;
      if (p.away > Date.now()) throw bad('You’re taking a break from staked tables. Practice is still open.', 403);
      if (atTable(id)) throw bad('You’re already at a table.', 409);
      if (c !== null && lost(id) + hold > c) throw bad('A match here could take you past your daily loss limit. Try a smaller ante.', 403);
      if (balance(purse(id)) < hold) throw bad(`This table sets aside ${hold.toLocaleString('en')} chips while you play. You don’t have that many.`, 402);
    },
    // Set aside the most each player could lose, so every bet at the table is already covered.
    open(ante, a, b) {
      const id = randomUUID(), hold = ante * MOST;
      all(() => { for (const p of [a, b]) house.maySit(p, ante); db.prepare("INSERT INTO matches (id, ante, a, b, status, at) VALUES (?, ?, ?, ?, 'open', ?)").run(id, ante, a, b, Date.now()); move('hold', id, [[purse(a), -hold], [purse(b), -hold], ['escrow:' + id, 2 * hold]]); });
      return id;
    },
    // put: antes each player has in. A bet nobody called goes back before the fee is worked out.
    settle(id, { put, winner, how, round }) {
      return all(() => {
        const m = db.prepare("SELECT * FROM matches WHERE id = ? AND status = 'open'").get(id); if (!m) throw bad('That match is already settled.', 409);
        const risk = Math.min(...put) * m.ante, free = winner === null || how === 'fold' && round === 0, fee = free ? 0 : Math.floor(2 * risk * TABLE_FEE), hold = m.ante * MOST, net = [0, 1].map(s => winner === null ? 0 : s === winner ? risk - fee : -risk);
        move('settle', id, [['escrow:' + id, -2 * hold], [purse(m.a), hold + net[0]], [purse(m.b), hold + net[1]], ['house:table', fee]]);
        db.prepare("UPDATE matches SET status = 'done', how = ?, net_a = ?, net_b = ?, fee = ?, ended = ? WHERE id = ?").run(how, ...net, fee, Date.now(), id);
        return { pot: 2 * risk, fee, net };
      });
    },
    // A match the server couldn't finish. Everyone gets back exactly what they brought.
    refund(id) {
      all(() => { const m = db.prepare("SELECT * FROM matches WHERE id = ? AND status = 'open'").get(id); if (!m) return; const hold = m.ante * MOST; move('refund', id, [['escrow:' + id, -2 * hold], [purse(m.a), hold], [purse(m.b), hold]]); db.prepare("UPDATE matches SET status = 'refunded', net_a = 0, net_b = 0, fee = 0, ended = ? WHERE id = ?").run(Date.now(), id); });
    },

    // ---- the owner's books
    books() {
      const n = (sql, ...a) => db.prepare(sql).get(...a).n, since = Date.now() - 14 * DAY;
      return {
        earned: Object.fromEntries(['table', 'packs', 'looks', 'market'].map(k => [k, balance('house:' + k)])), minted: -balance('mint'), held: n("SELECT COALESCE(SUM(balance), 0) n FROM accounts WHERE name LIKE 'escrow:%'"), purses: n("SELECT COALESCE(SUM(balance), 0) n FROM accounts WHERE name LIKE 'p:%'"), audit: ledger.audit().ok,
        players: n('SELECT COUNT(*) n FROM players WHERE gone IS NULL'), saved: n('SELECT COUNT(login) n FROM players'), sales: orders.sales(), active: n("SELECT COUNT(DISTINCT p) n FROM (SELECT a p, at FROM matches UNION ALL SELECT b, at FROM matches) WHERE at > ?", Date.now() - DAY), matches: n("SELECT COUNT(*) n FROM matches WHERE status = 'done'"), wagered: n("SELECT COALESCE(SUM(MAX(net_a, net_b) + fee), 0) * 2 n FROM matches WHERE status = 'done'"),
        days: db.prepare("SELECT date(m.at / 1000, 'unixepoch') day, SUM(CASE WHEN l.account = 'house:table' THEN amount ELSE 0 END) \"table\", SUM(CASE WHEN l.account = 'house:packs' THEN amount ELSE 0 END) packs, SUM(CASE WHEN l.account = 'house:looks' THEN amount ELSE 0 END) looks, SUM(CASE WHEN l.account = 'house:market' THEN amount ELSE 0 END) market FROM legs l JOIN moves m ON m.id = l.move WHERE l.account LIKE 'house:%' AND m.at > ? GROUP BY day ORDER BY day").all(since),
        tables: TABLES.map(ante => ({ ante, ...db.prepare("SELECT COUNT(*) matches, COALESCE(SUM(fee), 0) fees FROM matches WHERE ante = ? AND status = 'done'").get(ante) })),
      };
    },
  };
  // Matches live in memory. If the server stopped in the middle of one, give the stakes back.
  for (const { id } of db.prepare("SELECT id FROM matches WHERE status = 'open'").all()) house.refund(id);
  return house;
}
