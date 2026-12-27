// Every chip that exists, and where it is. Double entry: each movement takes from one account exactly what it gives to others,
// so the whole ledger always adds up to zero. Only the mint can go below zero, and its balance is the number of chips handed out.
//
// Accounts: p:<player>  escrow:<match>  house:table  house:packs  house:market  mint
import { DatabaseSync } from 'node:sqlite';

export function openLedger(file) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS accounts (name TEXT PRIMARY KEY, balance INTEGER NOT NULL DEFAULT 0, CHECK (balance >= 0 OR name = 'mint')) STRICT;
    CREATE TABLE IF NOT EXISTS moves (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, ref TEXT NOT NULL, at INTEGER NOT NULL, UNIQUE (kind, ref)) STRICT;
    CREATE TABLE IF NOT EXISTS legs (move INTEGER NOT NULL REFERENCES moves (id), account TEXT NOT NULL REFERENCES accounts (name), amount INTEGER NOT NULL) STRICT;
    CREATE INDEX IF NOT EXISTS legs_account ON legs (account, move);`);
  const q = {
    account: db.prepare('INSERT OR IGNORE INTO accounts (name) VALUES (?)'), add: db.prepare('UPDATE accounts SET balance = balance + ? WHERE name = ?'), get: db.prepare('SELECT balance FROM accounts WHERE name = ?'),
    move: db.prepare('INSERT INTO moves (kind, ref, at) VALUES (?, ?, ?)'), leg: db.prepare('INSERT INTO legs (move, account, amount) VALUES (?, ?, ?)'),
  };
  let deep = 0;
  const ledger = {
    db,
    // Everything inside happens, or none of it does.
    all(fn) {
      if (deep) return fn(); db.exec('BEGIN IMMEDIATE'); deep++;
      try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } finally { deep--; }
    },
    // kind and ref together name one event. The same event can't be booked twice.
    move(kind, ref, legs) {
      legs = legs.filter(([, n]) => n !== 0);
      if (legs.some(([, n]) => !Number.isSafeInteger(n)) || legs.reduce((n, l) => n + l[1], 0) !== 0) throw new Error(`Unbalanced move ${kind} ${ref}`);
      return ledger.all(() => {
        const id = q.move.run(kind, ref, Date.now()).lastInsertRowid;
        // Take first, so nobody can spend what the same move is about to give them.
        for (const [name, n] of legs.toSorted((a, b) => a[1] - b[1])) {
          q.account.run(name);
          try { q.add.run(n, name); } catch (e) { if (/CHECK/.test(e.message)) throw Object.assign(new Error('You don’t have enough chips for that.'), { code: 402 }); throw e; }
          q.leg.run(id, name, n);
        }
      });
    },
    balance: name => q.get.get(name)?.balance ?? 0,
    // Two independent checks: the balances agree with the history, and the total is zero.
    audit() {
      const total = db.prepare('SELECT COALESCE(SUM(balance), 0) n FROM accounts').get().n;
      const off = db.prepare('SELECT a.name FROM accounts a LEFT JOIN legs l ON l.account = a.name GROUP BY a.name HAVING a.balance <> COALESCE(SUM(l.amount), 0)').all().map(r => r.name);
      return { ok: total === 0 && !off.length, total, off };
    },
    close: () => db.close(),
  };
  return ledger;
}
