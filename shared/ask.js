// The engine's yes-or-no questions, said the way a person across the table would. Nothing is left out: what the card says stays underneath.
const name = t => t.replace(/ \(\d+\)$/, '').trim(), inner = t => t.trim().replace(/^\(([\s\S]*)\)$/, '$1').trim();
export const HOME = /^Apply replacement effect of Commander Effect(?: to (.+?))?\?\s*If a (?:commander|signature spell) would be (?:exiled or )?put into/s;
// { main, lead } for a question it knows, null for any other.
export function plainAsk(text) {
  const t = String(text || '').trim(); let m;
  if ((m = /^Use triggered ability of (.+?)\?\s*([\s\S]*)$/.exec(t))) {
    const who = name(m[1]), notes = []; const lead = m[2].replace(/(?:^|\n)(Attacker|Triggered by): ([^\n]+)/gi, (x, k, n) => { if (name(n) !== who) notes.push(`${/^a/i.test(k) ? 'The attacker is' : 'It was set off by'} ${name(n)}.`); return ''; });
    return { main: `Use ${who}?`, lead: [inner(lead), ...new Set(notes)].filter(Boolean).join(' ') };
  }
  if ((m = /^Apply replacement effect of (.+?)\?\s*([\s\S]*)$/.exec(t))) { const [, a, b] = /^(.+?) to (.+)$/.exec(m[1]) || [null, m[1]]; return { main: b && name(a) !== name(b) ? `Use ${name(a)} on ${name(b)}?` : `Use ${name(a)}?`, lead: inner(m[2]) }; }
  return null;
}
