// Accounts: a nickname and a password that open the same player on any device.
// An account is made from the player somebody already is, so nothing they've earned is lost. No email address is asked for or kept.
// Passwords are only kept as scrypt hashes, and recovery codes and signed-in devices as SHA-256 of long random strings.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { ABC, cleanKey } from '../shared/ranks.js';
import { sameName } from '../shared/names.js';
import { idOf } from './league.js';
import { q, all, openDb } from './db.js';
const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 2 ** 26 }, SIZE = 32, DEVICES = 12, HOUR = 36e5, CODE = 16, sha = s => createHash('sha256').update(s).digest('hex'), same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const oops = (m, code = 400) => Object.assign(new Error(m), { code });
let find = () => null;
const letters = n => { let s = ''; while (s.length < n) for (const x of randomBytes(n * 2)) if (x < 248 && s.length < n) s += ABC[x % 31]; return s; }, plain = (v, n) => { v = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return v.length === n && [...v].every(c => ABC.includes(c)) ? v : null; };
// What a signed-in device shows: 28 letters, so it can't be taken for a player's own key, which has 20.
const pass = v => plain(v, 28), row = id => q('SELECT * FROM accounts WHERE id = ?').get(id);
export const cleanPass = v => pass(v) || cleanKey(v);
export function initAccounts(dir, look) { find = look || find; openDb(dir); }
export const isAccount = id => !!id && !!q('SELECT 1 FROM accounts WHERE id = ?').get(id), howMany = () => q('SELECT count(*) n FROM accounts').get().n;

// ---- who somebody is
// Whose key or signed-in device this is, or null. A player's own key stops working once they've signed out everywhere.
export function whoIs(v) {
  const t = pass(v), now = Date.now(); if (t) { const h = sha(t), d = q('SELECT id, seen FROM devices WHERE h = ?').get(h); if (d && now - d.seen > HOUR) q('UPDATE devices SET seen = ? WHERE h = ?').run(now, h); return d?.id || null; }
  const k = cleanKey(v); if (!k) return null; const id = idOf(k); return q('SELECT shut FROM accounts WHERE id = ?').get(id)?.shut ? null : id;
}
// It was good once, and isn't any more.
export const signedOut = v => !!cleanPass(v) && !whoIs(v);
export const isDevice = v => !!pass(v);
const device = ua => (/iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android phone' : 'Android tablet') : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux computer' : 'Another device');
function letIn(id, ua) { const t = letters(28), now = Date.now(); q('INSERT INTO devices (h, id, at, seen, kind) VALUES (?, ?, ?, ?, ?)').run(sha(t), id, now, now, device(String(ua || ''))); q('DELETE FROM devices WHERE id = ? AND h NOT IN (SELECT h FROM devices WHERE id = ? ORDER BY seen DESC, at DESC LIMIT ?)').run(id, id, DEVICES); return t; }
const only = (id, keep) => { q('DELETE FROM devices WHERE id = ? AND h != ?').run(id, pass(keep) ? sha(pass(keep)) : ''); q('UPDATE accounts SET shut = 1 WHERE id = ?').run(id); };

// ---- passwords
// Hashing is slow on purpose. Two at a time, so a rush of people signing in never slows down the games.
let busy = 0; const line = []; const next = () => { while (busy < 2 && line.length) { const { pw, salt, ok, no } = line.shift(); busy++; scrypt(pw.normalize('NFKC'), salt, SIZE, COST, (e, k) => { busy--; next(); e ? no(e) : ok(k); }); } };
const stretch = (pw, salt) => new Promise((ok, no) => { if (line.length > 60) return no(oops('A lot of people are signing in right now. Try again in a moment.', 503)); line.push({ pw, salt, ok, no }); next(); });
const seal = async pw => { const salt = randomBytes(16); return `1$${salt.toString('base64')}$${(await stretch(pw, salt)).toString('base64')}`; }, NOBODY = `1$${randomBytes(16).toString('base64')}$${randomBytes(SIZE).toString('base64')}`;
const fits = async (pw, sealed) => { const [, salt, k] = sealed.split('$'); return timingSafeEqual(await stretch(pw, Buffer.from(salt, 'base64')), Buffer.from(k, 'base64')); };
const WEAK = new Set('password passw0rd password1 password12 password123 password1234 12345678 123456789 1234567890 0123456789 87654321 987654321 11223344 12341234 11112222 qwertyui qwertyuiop qwerty12 qwerty123 asdfghjk asdfghjkl zxcvbnm1 1q2w3e4r 1qaz2wsx zaq12wsx abcd1234 abc12345 a1b2c3d4 abcdefgh iloveyou iloveyou1 sunshine princess football football1 baseball baseball1 superman batman123 trustno1 letmein1 letmein123 welcome1 welcome123 whatever starwars pokemon1 pokemon123 charlie1 michael1 jennifer computer internet dragon123 monkey123 shadow123 master123 changeme magic123 commander commander1 blacklotus planeswalker shadowwizard moneygang shadowwizardmoneygang'.split(' '));
export function weak(pw, name) {
  pw = typeof pw === 'string' ? pw : ''; const n = [...pw].length, low = pw.toLowerCase().replace(/\s/g, ''), me = sameName(name || ''); if (n < 8) return 'Use at least 8 characters for your password.'; if (pw.length > 200) return 'That password is too long.';
  if (WEAK.has(low) || /^(.{1,3})\1+$/.test(low)) return 'That password is too easy to guess. Try three words that don’t belong together.'; if (me && (sameName(low) === me || sameName(low.replace(/[\d\W_]+$/, '')) === me)) return 'Don’t use your nickname as your password.'; return null;
}
// Guessing. Five wrong tries in a row on one account, and it makes everybody wait, longer each time. Devices that are already signed in don't notice.
const tries = new Map(); setInterval(() => { for (const [k, t] of tries) if (Date.now() - t.at > 2 * HOUR) tries.delete(k); }, 6e5).unref();
function attempt(key, free, step) {
  const now = Date.now(), t = tries.get(key) || { n: 0, until: 0 }; if (now < t.until) { const s = Math.ceil((t.until - now) / 1000); throw oops(`Too many wrong tries. Wait ${s > 90 ? Math.ceil(s / 60) + ' minutes' : s + ' seconds'} and try again.`, 429); }
  t.n++; t.at = now; if (t.n >= free) t.until = now + Math.min(15 * 6e4, step * 2 ** (t.n - free)); tries.set(key, t); return () => { if (tries.get(key) === t) tries.delete(key); };
}
const guess = (what, id, ip) => { const a = attempt(`${what}:${id}`, 5, 3e4), b = attempt(`ip:${ip}`, 30, 6e4); return () => { a(); b(); }; };
// Asked again before anything that can't be undone.
export async function check(id, pw, ip) { const good = guess('pw', id, ip), a = row(id); if (!a || !await fits(String(pw || ''), a.pw)) throw oops('That isn’t your password.', 403); good(); }

// ---- making one, getting in, getting back in
export async function create(id, { name, password, claim, ua, ip }) {
  if (isAccount(id)) throw oops('You already have an account.'); const no = weak(password, name); if (no) throw oops(no); attempt(`new:${ip}`, 12, 5 * 6e4); const pw = await seal(password), code = letters(CODE); if (isAccount(id)) throw oops('You already have an account.');
  claim(); /* takes the nickname, or says why not */ return { code, key: all(() => { q('INSERT INTO accounts (id, at, pw, rec) VALUES (?, ?, ?, ?)').run(id, Date.now(), pw, sha(code)); return letIn(id, ua); }) };
}
export async function enter({ name, password, ua, ip }) {
  const id = find(name), a = id && row(id), good = guess('pw', a ? id : 'none:' + sameName(name), ip), ok = await fits(String(password || ''), a ? a.pw : NOBODY); if (!a || !ok || row(id)?.pw !== a.pw) throw oops('That nickname and password don’t go together. Check both and try again.', 403); good(); return { id, key: letIn(id, ua) };
}
// A forgotten password: the recovery code lets you choose a new one, and every device has to sign in again.
export async function recover({ name, code, password, ua, ip }) {
  const id = find(name), a = id && row(id), good = guess('rec', a ? id : 'none:' + sameName(name), ip), c = plain(code, CODE); if (!a || !c || !same(sha(c), a.rec)) throw oops('That nickname and recovery code don’t go together. The code has 16 letters and numbers.', 403); good(); const no = weak(password, name); if (no) throw oops(no);
  const pw = await seal(password), fresh = letters(CODE); tries.delete('pw:' + id);
  return { id, code: fresh, key: all(() => { if (!q('UPDATE accounts SET pw = ?, rec = ? WHERE id = ? AND rec = ?').run(pw, sha(fresh), id, a.rec).changes) throw oops('That recovery code has been used already.', 403); only(id); return letIn(id, ua); }) };
}
export async function change(id, { old, password, name, here, ip }) { await check(id, old, ip); const no = weak(password, name); if (no) throw oops(no); const pw = await seal(password); all(() => { q('UPDATE accounts SET pw = ? WHERE id = ?').run(pw, id); only(id, here); }); }
export async function newCode(id, { password, ip }) { await check(id, password, ip); const c = letters(CODE); q('UPDATE accounts SET rec = ? WHERE id = ?').run(sha(c), id); return c; }
export const others = (id, here) => all(() => only(id, here));
export const leave = v => { const t = pass(v); if (t) q('DELETE FROM devices WHERE h = ?').run(sha(t)); };
export const drop = id => all(() => { for (const t of ['devices', 'saves', 'accounts']) q(`DELETE FROM ${t} WHERE id = ?`).run(id); });
// A device that was already this player before there was an account gets a sign-in of its own.
export const upgrade = letIn;
export const account = (id, here) => { const a = row(id), h = pass(here) ? sha(pass(here)) : ''; return a && { since: a.at, devices: q('SELECT * FROM devices WHERE id = ? ORDER BY h = ? DESC, seen DESC').all(id, h).map(s => ({ on: s.kind, seen: s.seen, ...(s.h === h && { here: true }) })) }; };
