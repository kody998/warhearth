// What people call themselves. Two names count as the same when somebody could mistake one for the other:
// capitals, spaces, dots, accents and letters borrowed from other alphabets make no difference.
export const LONGEST = 24;
const ALIKE = Object.fromEntries('аa вb еe ѕs іi јj кk мm нh оo рp сc тt уy хx ԁd ԛq ԝw ɡg ɩi ıi łl øo đd ðd αa βb εe ηn ιi κk νv οo ρp τt υu χx ωw'.split(' ').map(x => [x[0], x.slice(1)]));
export const tidyName = v => String(v ?? '').normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Cs}\u115f\u1160\u3164\uffa0]/gu, c => (c === '\u200d' ? c : ' ')).replace(/\s+/g, ' ').trim().slice(0, LONGEST).replace(/[\ud800-\udbff]$/, '').trim();
export function sameName(v) {
  const s = tidyName(v).normalize('NFKD').toLowerCase(), k = [...s].map(c => ALIKE[c] ?? c).join('').replace(/[^\p{L}\p{N}]/gu, ''); return k || s.replace(/\s/g, '');
}
// Names that would make somebody look like part of the game.
const KEPT = new Set(['admin', 'administrator', 'moderator', 'mod', 'owner', 'support', 'staff', 'system', 'server', 'official', 'computer', 'someone', 'nobody', 'player', 'you', 'guest', 'shadowwizardmoneygang', 'manamob', 'themanamob', 'wizardsofthecoast', 'null', 'undefined'].map(sameName));
// Why a name can't be used, or null.
export function nameTrouble(v) { const n = tidyName(v); return !n ? 'Type a name first.' : KEPT.has(sameName(n)) ? 'That name is kept for the game itself. Try another.' : null; }
// The same name with a number after it, for whoever came second.
export function numbered(v, free) { const n = tidyName(v) || 'Wizard'; for (let i = 2; ; i++) { const t = ' ' + i, x = n.slice(0, LONGEST - t.length).replace(/[\ud800-\udbff]$/, '').trim() + t; if (free(x)) return x; } }
