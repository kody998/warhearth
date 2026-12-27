// The database's tables, and how an older file is brought up to date. Never change a step that has shipped: add another.
export const STEPS = [
  db => db.exec(`CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, name TEXT NOT NULL, token TEXT NOT NULL UNIQUE, at INTEGER NOT NULL, deck TEXT NOT NULL, packs INTEGER NOT NULL DEFAULT 0 CHECK (packs >= 0),
      topped INTEGER NOT NULL DEFAULT 0, cap INTEGER, next_cap INTEGER, next_at INTEGER, away INTEGER NOT NULL DEFAULT 0) STRICT;
    CREATE TABLE IF NOT EXISTS owned (player TEXT NOT NULL REFERENCES players (id), card TEXT NOT NULL, n INTEGER NOT NULL CHECK (n >= 0), PRIMARY KEY (player, card)) STRICT;
    CREATE TABLE IF NOT EXISTS offers (id TEXT PRIMARY KEY, seller TEXT NOT NULL REFERENCES players (id), card TEXT NOT NULL, price INTEGER NOT NULL CHECK (price > 0), at INTEGER NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS matches (id TEXT PRIMARY KEY, ante INTEGER NOT NULL, a TEXT NOT NULL, b TEXT NOT NULL, status TEXT NOT NULL, how TEXT, net_a INTEGER, net_b INTEGER, fee INTEGER, at INTEGER NOT NULL, ended INTEGER) STRICT;
    CREATE INDEX IF NOT EXISTS matches_a ON matches (a, ended); CREATE INDEX IF NOT EXISTS matches_b ON matches (b, ended);`),

  // Accounts you can sign in to, on more than one device. Looks. Orders for chips.
  db => db.exec(`CREATE TABLE players2 (id TEXT PRIMARY KEY, name TEXT NOT NULL, at INTEGER NOT NULL, deck TEXT NOT NULL, packs INTEGER NOT NULL DEFAULT 0 CHECK (packs >= 0),
      topped INTEGER NOT NULL DEFAULT 0, cap INTEGER, next_cap INTEGER, next_at INTEGER, away INTEGER NOT NULL DEFAULT 0,
      login TEXT UNIQUE, pass TEXT, rescue TEXT, back TEXT NOT NULL DEFAULT 'house', cloth TEXT NOT NULL DEFAULT 'plain', gone INTEGER) STRICT;
    INSERT INTO players2 (id, name, at, deck, packs, topped, cap, next_cap, next_at, away) SELECT id, name, at, deck, packs, topped, cap, next_cap, next_at, away FROM players;
    CREATE TABLE sessions (key TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players (id), seen INTEGER NOT NULL) STRICT;
    INSERT INTO sessions SELECT token, id, unixepoch() * 1000 FROM players;
    DROP TABLE players; ALTER TABLE players2 RENAME TO players; CREATE INDEX sessions_player ON sessions (player);
    CREATE TABLE looks (player TEXT NOT NULL REFERENCES players (id), item TEXT NOT NULL, PRIMARY KEY (player, item)) STRICT;
    CREATE TABLE orders (id TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players (id), bundle TEXT NOT NULL, chips INTEGER NOT NULL CHECK (chips > 0), cents INTEGER NOT NULL CHECK (cents > 0), mode TEXT NOT NULL, status TEXT NOT NULL, ref TEXT UNIQUE, at INTEGER NOT NULL, paid INTEGER) STRICT;`),
];

export function upgrade(db) {
  const has = db.prepare('PRAGMA user_version').get().user_version; if (has > STEPS.length) throw new Error('This database was made by a newer version of the game.'); if (has === STEPS.length) return;
  // A table that others point to can only be replaced with those checks off, so they are run by hand before anything is kept.
  db.exec('PRAGMA foreign_keys = OFF; BEGIN IMMEDIATE');
  try { for (const step of STEPS.slice(has)) step(db); if (db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('The database upgrade would have lost something.'); db.exec(`PRAGMA user_version = ${STEPS.length}; COMMIT`); } catch (e) { db.exec('ROLLBACK'); throw e; } finally { db.exec('PRAGMA foreign_keys = ON'); }
}
