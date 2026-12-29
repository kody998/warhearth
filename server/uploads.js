// Pictures players bring: playmats, card backs and photos. Each is named after its own contents, so the same one is only kept once,
// and nobody can find a picture without being at a table that shows it. Old ones are thrown away.
import { createHash } from 'node:crypto';
import { writeFile, readdir, stat, unlink, utimes } from 'node:fs/promises';
import { join } from 'node:path';
const SIDE = 4096, KEEP = 30 * 864e5, FULL = Number(process.env.UPLOADS_MB || 500) * 1e6, EACH = 60, WINDOW = 10 * 60e3; const sent = new Map(); let dir, adding = 0, held = () => false;
// Pictures in the community gallery stay for as long as they're in it.
export const hold = f => { held = f; };
export const discard = n => unlink(join(dir, n)).catch(() => {});
// What kind of picture it really is, and how large, read from the file itself.
export function sniff(b) {
  if (b.length < 30) return null; const s = (a, n) => b.toString('latin1', a, a + n);
  if (b[0] === 0x89 && s(1, 3) === 'PNG') return { ext: 'png', w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') { const k = s(12, 4); if (k === 'VP8X') return { ext: 'webp', w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) }; if (k === 'VP8L') { const v = b.readUInt32LE(21); return { ext: 'webp', w: 1 + (v & 0x3fff), h: 1 + (v >>> 14 & 0x3fff) }; } if (k === 'VP8 ') return { ext: 'webp', w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff }; return null; }
  if (b[0] === 0xff && b[1] === 0xd8) for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) return null; const m = b[i + 1]; if (m === 0xff) { i++; continue; } if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { ext: 'jpg', w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) }; if (m === 0xda || m === 0xd9) return null; i += 2 + b.readUInt16BE(i + 2); }
  return null;
}
export async function keepPicture(b, who, now = Date.now()) {
  const bad = (m, code = 400) => Object.assign(new Error(m), { code }), k = sniff(b); if (!k) throw bad('Use a JPG, PNG or WebP picture.'); if (!k.w || !k.h || k.w > SIDE || k.h > SIDE) throw bad('That picture is too large. Try a smaller one.');
  const l = (sent.get(who) || []).filter(t => now - t < WINDOW); if (l.length >= EACH) throw bad('That’s a lot of pictures. Wait a few minutes and try again.', 429); l.push(now); sent.set(who, l); if (sent.size > 5000) sent.clear();
  const name = createHash('sha256').update(b).digest('hex').slice(0, 32) + '.' + k.ext, f = join(dir, name), t = new Date(now); try { await utimes(f, t, t); } catch { await writeFile(f, b); if (++adding % 50 === 0) await sweep(now); } return '/uploads/' + name;
}
// Pictures nobody has brought to a table for a month go, and the oldest go first if there are too many.
export async function sweep(now = Date.now()) {
  const l = []; for (const n of await readdir(dir)) if (!held(n)) try { const s = await stat(join(dir, n)); l.push({ n, at: s.mtimeMs, size: s.size }); } catch { /* just removed */ } l.sort((a, b) => a.at - b.at); let all = l.reduce((n, x) => n + x.size, 0), gone = 0;
  for (const x of l) { if (now - x.at < KEEP && all <= FULL) break; await unlink(join(dir, x.n)).catch(() => {}); all -= x.size; gone++; } return gone;
}
export async function initUploads(d) { dir = d; await sweep().catch(() => {}); setInterval(() => sweep().catch(() => {}), 6 * 36e5).unref(); }
