// Selling chips for money. OFF unless PAYMENTS is set, and the only other setting is a pretend checkout for trying it out.
// There is deliberately no way to take real money yet. When a payment company is connected, its signed "paid" message calls paid(), and nothing else does.
// Chips never turn back into money, whatever this is set to.
import { randomUUID } from 'node:crypto';

// Placeholder prices, in US cents.
export const BUNDLES = [{ id: 'pocket', name: 'Pocketful', chips: 1000, cents: 199 }, { id: 'stack', name: 'Tall Stack', chips: 3000, cents: 499 }, { id: 'case', name: 'The Briefcase', chips: 14000, cents: 1999 }];
const bad = (why, code = 400) => Object.assign(new Error(why), { code });

export function openOrders({ db, all, move }, player, mode = 'off') {
  if (!['off', 'test'].includes(mode)) throw new Error(`PAYMENTS can be off or test, not “${mode}”. No payment company is connected.`);
  return {
    mode,
    start(id, bundle) {
      if (mode === 'off') throw bad('Not found', 404); const b = BUNDLES.find(x => x.id === bundle), p = player(id); if (!b) throw bad('That isn’t for sale.');
      if (!p.login) throw bad('Save your account first, so what you buy can’t be lost.', 403); if (p.away > Date.now()) throw bad('You’re taking a break. You can buy chips when it ends.', 403);
      const o = { id: randomUUID(), ...b }; db.prepare("INSERT INTO orders (id, player, bundle, chips, cents, mode, status, at) VALUES (?, ?, ?, ?, ?, ?, 'new', ?)").run(o.id, id, b.id, b.chips, b.cents, mode, Date.now()); return { order: o.id, name: b.name, chips: b.chips, cents: b.cents };
    },
    // ref is the payment's own number. The same payment, or the same order, can only ever be credited once.
    paid(order, ref) {
      return all(() => {
        const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(String(order)); if (!o) throw bad('No such order.', 404); if (o.status === 'paid') return false;
        db.prepare("UPDATE orders SET status = 'paid', ref = ?, paid = ? WHERE id = ?").run(ref, Date.now(), o.id); move('order', o.id, [['mint', -o.chips], ['p:' + o.player, o.chips]]); return true;
      });
    },
    pretend(id, order) { if (mode !== 'test') throw bad('Not found', 404); if (!db.prepare('SELECT 1 FROM orders WHERE id = ? AND player = ?').get(String(order), id)) throw bad('No such order.', 404); this.paid(order, 'test:' + order); },
    // Pretend sales are kept apart, so they can never be mistaken for income.
    sales: () => Object.fromEntries(['test', 'live'].map(m => [m, db.prepare("SELECT COUNT(*) n, COALESCE(SUM(cents), 0) cents FROM orders WHERE status = 'paid' AND mode = ?").get(m)])),
  };
}
