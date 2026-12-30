// One database file for everything that has to last: players, accounts, and what accounts keep for their owners.
// Only what changed is written, so it makes no difference whether ten people play here or a hundred thousand.
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
const TABLES = `
  CREATE TABLE IF NOT EXISTS facts (k TEXT PRIMARY KEY, v TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, j TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, at INTEGER NOT NULL, pw TEXT NOT NULL, rec TEXT NOT NULL, shut INTEGER NOT NULL DEFAULT 0, rev INTEGER NOT NULL DEFAULT 0, bytes INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS devices (h TEXT PRIMARY KEY, id TEXT NOT NULL, at INTEGER NOT NULL, seen INTEGER NOT NULL, kind TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS devices_of ON devices (id);
  CREATE TABLE IF NOT EXISTS saves (n INTEGER PRIMARY KEY, id TEXT NOT NULL, k TEXT NOT NULL, rev INTEGER NOT NULL, t INTEGER NOT NULL, bytes INTEGER NOT NULL, gone INTEGER, d BLOB, UNIQUE (id, k));
  CREATE INDEX IF NOT EXISTS saves_since ON saves (id, rev);`, COPIED = ['facts', 'players', 'accounts', 'devices'];
let db, home, ready = new Map();
export function openDb(dir) {
  if (home === dir) return; closeDb(); mkdirSync(dir, { recursive: true }); const file = join(dir, 'game.db'), copy = file + '.bak', start = () => { db = new DatabaseSync(file, { timeout: 5000 }); db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = OFF;'); db.exec(TABLES); };
  try { start(); } catch (e) { // it can't be read: set it aside, never write over it, and go on from the last copy
    console.error('database:', e.message); try { db?.close(); } catch { /* it never opened */ } const aside = Date.now(); for (const x of ['', '-wal', '-shm']) if (existsSync(file + x)) renameSync(file + x, `${file}.broken-${aside}${x}`); start();
    if (existsSync(copy)) try { db.exec(`ATTACH '${copy.replace(/'/g, "''")}' AS was`); for (const t of COPIED) db.exec(`INSERT OR IGNORE INTO ${t} SELECT * FROM was.${t}`); db.exec('DETACH was; UPDATE accounts SET rev = 0, bytes = 0'); } catch (x) { console.error('database copy:', x.message); }
  }
  home = dir; if (!existsSync(copy) || Date.now() - statSync(copy).mtimeMs > 864e5) backup();
}
// Once a day everything but the saved decks and pictures is copied to a file of its own.
export function backup() { const copy = join(home, 'game.db.bak'), fresh = copy + '.new'; try { rmSync(fresh, { force: true }); db.exec(`ATTACH '${fresh.replace(/'/g, "''")}' AS b`); try { for (const t of COPIED) db.exec(`CREATE TABLE b.${t} AS SELECT * FROM ${t}`); } finally { db.exec('DETACH b'); } renameSync(fresh, copy); } catch (e) { console.error('backup:', e.message); } }
export function closeDb() { if (!db) return; ready = new Map(); try { db.close(); } catch { /* already closed */ } db = home = null; }
export const isOpen = () => !!db;
export const q = sql => { let s = ready.get(sql); if (!s) ready.set(sql, s = db.prepare(sql)); return s; };
// All of it happens, or none of it.
export function all(f) { db.exec('BEGIN IMMEDIATE'); try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }
