// Who somebody is. Everyone starts as a guest on one device. Choosing a sign-in name and a password turns that into an account for any device.
// Nothing here can be read back: passwords are scrypt, and sessions and recovery codes are stored as hashes.
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { STARTER } from '../shared/cards.js';

const DAY = 864e5, LASTS = 400 * DAY, ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 2 ** 26 }, derive = promisify(scrypt);
const bad = (why, code = 400) => Object.assign(new Error(why), { code }), sha = s => createHash('sha256').update(s).digest('hex'), tidy = p => String(p ?? '').normalize('NFKC');
const COMMON = /^(.)\1+$|^(?:0?123456789?0?|87654321|password\d*|qwerty\w*|iloveyou\d*|letmein\d*|abc12345?6?|trustno1|sunshine\d*|football\d*|baseball\d*|princess\d*|dragon\d*|welcome\d*|red ?ante\d*)$/i;

export const cleanName = n => { n = String(n ?? '').normalize('NFKC').replace(/[^\p{L}\p{N} .'’-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 18); if (n.length < 2) throw bad('Pick a name with at least two letters.'); return n; };
const cleanLogin = l => { l = String(l ?? '').trim().toLowerCase(); if (!/^[a-z0-9][a-z0-9._-]{2,23}$/.test(l)) throw bad('A sign-in name has 3 to 24 letters, numbers, dots or dashes.'); return l; };
const checkPass = (pass, login) => { const p = tidy(pass); if ([...p].length < 8) throw bad('Use a password with at least 8 characters.'); if (p.length > 200) throw bad('That password is too long.'); if (COMMON.test(p) || p.toLowerCase().includes(login)) throw bad('That password is too easy to guess.'); return p; };
const lock = async pass => { const salt = randomBytes(16); return `${salt.toString('hex')}:${(await derive(pass, salt, 32, COST)).toString('hex')}`; };
const opens = async (pass, kept) => { const [salt, key] = kept.split(':'); return timingSafeEqual(await derive(pass, Buffer.from(salt, 'hex'), 32, COST), Buffer.from(key, 'hex')); };
const newCode = () => Array.from({ length: 20 }, () => ABC[randomInt(ABC.length)]).join('').replace(/(.{5})(?=.)/g, '$1-'), codeKey = c => sha('rescue:' + String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''));
const nobody = await lock('nobody has this password');

export function openAccounts({ db, all, move, balance }) {
  const get = id => db.prepare('SELECT * FROM players WHERE id = ? AND gone IS NULL').get(id), byLogin = l => db.prepare('SELECT * FROM players WHERE login = ?').get(l);
  const enter = id => { const token = randomBytes(24).toString('base64url'); db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(sha(token), id, Date.now()); return token; };
  const mustOpen = async (id, pass) => { const p = get(id); if (!p?.pass) throw bad('Save your account first.'); if (!await opens(tidy(pass), p.pass)) throw bad('That isn’t your password.', 403); return p; };
  const taken = e => { if (/UNIQUE.*login/.test(e.message)) throw bad('Somebody already has that sign-in name.', 409); throw e; };

  return {
    enter,
    // The device a token belongs to, or undefined.
    who(token) {
      if (!token) return; const key = sha(String(token)), s = db.prepare('SELECT player, seen FROM sessions WHERE key = ?').get(key), now = Date.now(); if (!s) return;
      if (now - s.seen > LASTS) { db.prepare('DELETE FROM sessions WHERE key = ?').run(key); return; }
      if (now - s.seen > 36e5) db.prepare('UPDATE sessions SET seen = ? WHERE key = ?').run(now, key); return { id: s.player, key };
    },
    alive: key => !!db.prepare('SELECT 1 FROM sessions WHERE key = ?').get(key),
    devices: id => db.prepare('SELECT COUNT(*) n FROM sessions WHERE player = ?').get(id).n,

    // Turn a guest into an account. Returns the recovery code, which is never shown again.
    async save(id, login, pass) {
      login = cleanLogin(login); pass = checkPass(pass, login); if (get(id)?.login) throw bad('This account already has a password.'); if (byLogin(login)) throw bad('Somebody already has that sign-in name.', 409);
      const kept = await lock(pass), code = newCode();
      try { if (!db.prepare('UPDATE players SET login = ?, pass = ?, rescue = ? WHERE id = ? AND login IS NULL AND gone IS NULL').run(login, kept, codeKey(code), id).changes) throw bad('This account already has a password.'); } catch (e) { taken(e); } return code;
    },
    // The same answer, after the same work, whether the name or the password was wrong.
    async signIn(login, pass) {
      const p = byLogin(String(login ?? '').trim().toLowerCase()), ok = await opens(tidy(pass).slice(0, 200), p?.pass || nobody); if (!p || !ok) throw bad('That name and password don’t match.', 403); return { id: p.id, token: enter(p.id) };
    },
    async rescue(login, code, pass) {
      const p = byLogin(String(login ?? '').trim().toLowerCase()), given = codeKey(code); if (!p || !timingSafeEqual(Buffer.from(given), Buffer.from(p.rescue))) throw bad('That name and recovery code don’t match.', 403);
      const kept = await lock(checkPass(pass, p.login)), next = newCode();
      // Each code works once, and every other device is signed out.
      return all(() => { if (!db.prepare('UPDATE players SET pass = ?, rescue = ? WHERE id = ? AND rescue = ?').run(kept, codeKey(next), p.id, given).changes) throw bad('That recovery code has been used.', 403); db.prepare('DELETE FROM sessions WHERE player = ?').run(p.id); return { id: p.id, token: enter(p.id), code: next }; });
    },
    async changePass(id, key, old, pass) { const p = await mustOpen(id, old), kept = await lock(checkPass(pass, p.login)); all(() => { db.prepare('UPDATE players SET pass = ? WHERE id = ?').run(kept, id); db.prepare('DELETE FROM sessions WHERE player = ? AND key <> ?').run(id, key); }); },
    async freshCode(id, pass) { await mustOpen(id, pass); const code = newCode(); db.prepare('UPDATE players SET rescue = ? WHERE id = ?').run(codeKey(code), id); return code; },
    signOut(id, key) { if (!get(id)?.login) throw bad('Save your account first, or you’d lose it.'); db.prepare('DELETE FROM sessions WHERE key = ? AND player = ?').run(key, id); },
    signOutOthers: (id, key) => db.prepare('DELETE FROM sessions WHERE player = ? AND key <> ?').run(id, key),
    // Everything about the person goes. What's left is an unnamed row, so finished matches and the ledger still add up.
    async close(id, pass) {
      if (get(id)?.pass) await mustOpen(id, pass);
      all(() => {
        if (db.prepare("SELECT 1 FROM matches WHERE status = 'open' AND (a = ?1 OR b = ?1)").get(id)) throw bad('Finish your match first.', 409);
        const n = balance('p:' + id); move('closed', id, [['p:' + id, -n], ['mint', n]]); for (const [t, c] of [['offers', 'seller'], ['owned', 'player'], ['looks', 'player'], ['sessions', 'player']]) db.prepare(`DELETE FROM ${t} WHERE ${c} = ?`).run(id);
        db.prepare("UPDATE players SET name = 'Former player', login = NULL, pass = NULL, rescue = NULL, deck = ?, packs = 0, back = 'house', cloth = 'plain', gone = ? WHERE id = ?").run(JSON.stringify(STARTER), Date.now(), id);
      });
    },
  };
}
