// The person who runs this copy of the game. They look at shared pictures before everyone sees them, and set the shop's affiliate link.
// They prove it once on each device with a long code only they have. Just its fingerprint is here, and the code can't be worked back out of that.
import { createHash } from 'node:crypto';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { affiliate } from '../shared/shop.js';
const MARK = process.env.OWNER_CODE_HASH || 'b5ab36bf4ae3ac26f1c33ba3a4c3951235c16e9590ffc7ef63196fe832b50a2b', DEVICES = 5, oops = (m, code = 400) => Object.assign(new Error(m), { code });
let file, O = { ids: [], aff: '', open: false }; const tries = new Map();
export const markOf = code => createHash('sha256').update('owner:' + String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');
export async function initOwner(dir) { file = join(dir, 'owner.json'); try { O = { ...O, ...JSON.parse(await readFile(file, 'utf8')) }; } catch { /* nobody yet */ } if (process.env.TCGPLAYER_AFFILIATE) O.aff ||= affiliate(process.env.TCGPLAYER_AFFILIATE); }
const save = async () => { await writeFile(file + '.new', JSON.stringify(O)); await rename(file + '.new', file); };
export const isOwner = id => !!id && O.ids.includes(id);
export async function claim(id, code, now = Date.now()) {
  const l = (tries.get(id) || []).filter(t => now - t < 6e5); if (l.length >= 8) throw oops('That’s a lot of tries. Wait ten minutes.', 429); l.push(now); tries.set(id, l); if (tries.size > 5000) tries.clear();
  if (markOf(code) !== MARK) throw oops('That isn’t the owner’s code.', 403); if (isOwner(id)) return true; if (O.ids.length >= DEVICES) throw oops(`That code has been used on ${DEVICES} devices already.`, 403); O.ids.push(id); await save(); return true;
}
export const leave = async id => { if (!isOwner(id)) return; O.ids = O.ids.filter(x => x !== id); await save(); };
export const settings = () => ({ aff: O.aff, open: !!O.open });
export const shopLink = () => O.aff || '';
export async function change({ aff, open }) { if (aff !== undefined) { const a = affiliate(aff); if (String(aff).trim() && !a) throw oops('That isn’t a TCGplayer affiliate link. Those start with partner.tcgplayer.com.'); O.aff = a; } if (open !== undefined) O.open = !!open; await save(); return settings(); }
