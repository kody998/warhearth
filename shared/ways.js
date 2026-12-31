// A card that can be used in more than one way: what each way is called, what it costs, and what it does. The engine only gives its rules text.
// Nothing is guessed: what isn't recognised keeps the engine's own words.
const bare = t => String(t || '').replace(/\([^)]*\)/g, ' ').replace(/[^\p{L}\p{N}{}+/]+/gu, ' ').trim().toLowerCase(), first = (t, n) => (t ? t.slice(0, n) : '');
const cap = t => t.charAt(0).toUpperCase() + t.slice(1), inside = t => cap((/^\((.*)\)$/s.exec(t.trim())?.[1] || t.trim()).replace(/^You may cast this (?:spell|card)(?: from your graveyard)? for its [\w ]+? cost\. If you do, /, ''));
// A split card or a creature with an adventure is one picture, so it's kept as one face with everything on it. Here its halves are taken apart again.
export function halves(def) {
  const f = def.faces?.[0], n = def.name.split(' // '), costs = String(f?.cost || '').split(' // '), types = String(f?.type || '').split(' // '); if (def.faces?.length !== 1 || n.length !== 2) return def.faces || []; if (costs.length !== 2) return []; /* both halves run together: neither has a price of its own here */
  const at = String(f.text || '').indexOf(`\n${n[1]}: `), text = [String(f.text || '').slice(0, at < 0 ? undefined : at), at < 0 ? '' : f.text.slice(at + 1)]; return n.map((name, i) => ({ name, cost: costs[i] || '', type: types[i] || '', text: text[i].replace(`${name}: `, ''), half: true }));
}
// def is the card, labels are the engine's texts, one for each way.
export function ways(def, labels) {
  const faces = halves(def), side = f => (f.half ? 0 : faces.indexOf(f)), seen = new Set(), it = f => (f && faces.length > 1 ? f.name : 'it');
  return labels.map(l => {
    let m; const t = String(l || '').trim(), whole = /\boverload\b/i.test(t);
    if ((m = /^Play land(?: \((.+)\))?$/.exec(t))) { const f = faces.find(f => f.name === m[1]); return { title: `Play ${f ? f.name : 'it'} as your land`, text: f ? bareText(f) : '' }; }
    if ((m = /^\(You may cast this card face down as a (\d+\/\d+) creature(?: with ward \{(\d+)\})? for ((?:\{[^}]+\})+)/.exec(t))) return { title: 'Cast it face down', cost: m[3], down: true, text: `A ${m[1]} creature without a name${m[2] ? `, with ward ${m[2]}` : ''}. You can turn it up later.` };
    if ((m = /^(.+?) - Creature (-?[\d*+]+) \/ (-?[\d*+]+)$/.exec(t))) { const f = faces.find(f => f.name === m[1]) || (m[1] === def.name && faces[0]); if (f) { seen.add(f); return { title: `Cast ${it(f)}`, cost: f.cost, face: side(f), text: `A ${m[2]}/${m[3]} creature` }; } }
    const same = faces.find(f => f.name === t); if (same && !/Land/.test(same.type)) { seen.add(same); return { title: `Cast ${it(same)}`, cost: same.cost, face: side(same), text: same.type }; }
    if ((m = /^([A-Z][A-Za-z’' ]{2,28}?)(?: [—–-])? ((?:\{[^}]+\})+)(.*)$/s.exec(t)) && !/ (deals?|gets?|gains?|costs?|pay|add) /i.test(m[1] + ' ')) return { title: m[1], cost: m[2], own: /cycling|channel|forecast|reinforce|transmute|bloodrush/i.test(m[1]), loose: /costs? .{0,30}(less|more)/i.test(m[3]), text: whole ? 'Every “target” in its text becomes “each”.' : inside(m[3].replace(/^,\s*/, '')) };
    // The spell itself: one of its faces, told by its text. The second time the same text comes up, it's another way to pay for it.
    const f = faces.find(f => f.text && bare(f.text).includes(first(bare(t), 28)) && bare(t).length > 5); if (f) { const other = /\(([^()]*(?:rather than pay|without paying)[^()]*)\)\s*$/.exec(t)?.[1]; if (other) return { title: 'Another way to pay', text: other }; if (!seen.has(f)) { seen.add(f); return { title: `Cast ${it(f)}`, cost: f.cost, face: side(f), text: t.replace(/\s*\([^)]*\)\s*$/, '') }; } }
    return null;
  });
}
const bareText = f => String(f.text || '').replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
