// The engine's notes about what happened, said the way people at a table would say it. Nothing is added: a line only ever says what the engine reported.
const AN = n => (/^(8|11|18)(\D|$)/.test(String(n)) || /^8\d*$/.test(String(n)) ? 'an' : 'a'), PLACE = { Battlefield: 'the battlefield', Graveyard: 'the graveyard', Exile: 'exile', Hand: 'its owner’s hand', Library: 'the library', Command: 'the command zone', Stack: 'the stack' };
const list = t => { const l = [...t.matchAll(/\[([^\]]+)\]/g)].map(m => m[1]); return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]; };
// Why an attack or a block isn't allowed, in the words people use.
export const refusal = (t, who = []) => String(t || '').replace(/^(.+) cannot be blocked with (\d+) creatures you've assigned\.?$/m, (x, n, k) => `${n} can’t be blocked by ${k === '1' ? 'just one creature' : `${k} creatures`}.`).replace(/^(.+) must block an attacker, but has not been assigned to block (any|the right ones)\.$/m, (x, n, w) => `${n} has to block${w === 'any' ? '' : ' something else'}.`)
  .replace(/^(.+) must block each combat but was not assigned to block any attacker now\.$/m, '$1 has to block each combat if it can.').replace(/^(.+) must still block (.+)\.$/m, '$1 has to block $2.').replace(/^(.+) must attack if able because of \1: (?=.)/gm, '').replace(/^Legal attacks close to the one you declared:\s*/m, 'This would be allowed:\n').replace(/^- Not attacking at all$/gim, '• Nobody attacks').replace(/^- .+ attacking .+$/gm, l => who.reduce((l, n) => l.replaceAll(` attacks ${n}, `, ` attacks ${n} · `), `• ${l.slice(2).replaceAll(' attacking ', ' attacks ')}`));
export function tidyLine(type, raw) {
  let t = String(raw || '').trim(); if (!t) return ''; let m;
  if ((m = /^Life: (.+) (-?\d+) > (-?\d+)$/.exec(t))) return `${m[1]} goes from ${m[2]} to ${m[3]} life`;
  if (type === 'STACK_RESOLVE') {
    t = t.replace(/\s*\[Damage Source:[^\]]*\]$/, '').replace(/\s*\(\[[^\]]*\]\)$/, ''); if ((m = /^(.+?) - Creature (-?[\d*+]+) \/ (-?[\d*+]+)$/.exec(t))) return `${m[1]} resolves as ${AN(m[2])} ${m[2]}/${m[3]}`;
    if ((m = /^([^.:]{2,60}?) - (.+)$/s.exec(t))) return `${m[1]} resolves: ${m[2]}`; return t.length < 60 && !/[.:—]/.test(t) ? `${t} resolves` : `Resolves: ${t}`;
  }
  return t.replace(/targeting ((?:\[[^\]]+\],? ?)+)$/, (x, l) => `targeting ${list(l)}`).replace(/^(.+) was put into (\w+) from (\w+)\.?$/, (x, n, to, from) => (PLACE[to] && PLACE[from] ? `${n} goes from ${PLACE[from]} to ${PLACE[to]}` : x))
    .replace(/\b(\d+) card\(s\)/g, (x, n) => `${n} card${n === '1' ? '' : 's'}`).replace(/\bpicked (\{[WUBRGC]\})/, 'chose $1').replace(/\bassigned (.+) to attack (.+?)\.?$/, 'attacks $2 with $1').replace(/\bassigned (.+) to block (.+?)\.?$/, 'blocks $2 with $1');
}
