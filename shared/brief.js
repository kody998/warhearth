// Numbers as big as an infinite combo makes them, short enough for a badge: 1234567 is 1.23M. Always rounded down, so nobody seems to have more than they do.
// Up close, in a card's details or a player's sheet, the exact number stands instead.
const SIZES = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
export function brief(n) {
  const v = Number(n), a = Math.abs(v); if (n == null || n === '' || !Number.isFinite(v)) return String(n ?? ''); if (a < 10000) return String(n);
  const [by, l] = SIZES.find(s => a >= s[0]), x = a / by, d = x >= 100 ? 0 : x >= 10 ? 1 : 2, s = (Math.floor(x * 10 ** d + 1e-9) / 10 ** d).toFixed(d); return (v < 0 ? '-' : '') + (d ? s.replace(/\.?0+$/, '') : s) + l;
}
export const exact = n => (Number.isFinite(Number(n)) && n !== '' && n != null ? Number(n).toLocaleString('en-US') : String(n ?? ''));
export const stats = (p, t) => `${brief(p)}/${brief(t)}`;
// What somebody typed: "250" is the new number, "+40" and "-3" change the old one, and 2k, 1.5m and 1b save typing noughts. Null when it's no number.
export function amount(text, now = 0, lo = 0, hi = 1e9) {
  const m = /^([+\-−]?)(\d+(?:\.\d+)?)([kmb]?)$/i.exec(String(text ?? '').replace(/[,\s]/g, '')); if (!m) return null; const n = Math.floor(+m[2] * ({ k: 1e3, m: 1e6, b: 1e9 }[m[3].toLowerCase()] || 1) + 1e-6);
  return Math.min(hi, Math.max(lo, m[1] ? now + (m[1] === '+' ? n : -n) : n));
}
// Cards that are only being shown. The engine heads them "Looking at cards in Pim's library": say whose they are, by what, and that nothing is being asked.
export function shownSays(msg, n) {
  const m = /^(?:(.+?)(?: - |: ))?Looking at cards (?:in|from) (your|.+?['’]s?) (hand|library|graveyard|exile|command|sideboard|battlefield)\.?$/i.exec(String(msg || '').trim()); if (!m) return null;
  return { title: `${n === 1 ? 'A card' : `${n} cards`} from ${m[2].replace("'", '’')} ${m[3].toLowerCase()}`, line: `${m[1] ? `Shown by ${m[1]}.` : 'Shown to you.'} There’s nothing to choose.` };
}
