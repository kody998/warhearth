// Matches the engine's cards to pictures. The engine knows cards by name; this finds the exact printing the player chose,
// then any printing at the table, and only then asks the card database (copies, tokens and cards from outside the decks).
import { engineName } from './table.js';
const norm = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9/]+/g, ' ').trim();
const COLOR = { 1: 'W', 2: 'U', 4: 'B', 8: 'R', 16: 'G' };
export const colorsOf = mask => Object.entries(COLOR).filter(([b]) => mask & b).map(([, c]) => c);
const same = (a = [], b = []) => a.length === b.length && a.every(x => b.includes(x));

export class Names {
  // decks: { pid: { cards: [{ def }], tokens: [def] } }. find(lines) and search(query) reach the card database.
  constructor(decks, { find, search } = {}, changed = () => {}) {
    Object.assign(this, { defs: {}, own: {}, any: new Map(), tokens: {}, extra: new Map(), asked: new Set(), find, search, changed });
    for (const [pid, d] of Object.entries(decks)) { const m = this.own[pid] = new Map(); this.tokens[pid] = d.tokens || []; for (const t of this.tokens[pid]) this.defs[t.id] = t; for (const c of d.cards) this.add(c.def, m); }
  }
  add(def, own) {
    this.defs[def.id] = def; const put = (n, face) => { const k = norm(n), v = { def, face }; if (own && !own.has(k)) own.set(k, v); if (!this.any.has(k)) this.any.set(k, v); };
    put(def.name, 0); put(engineName(def), 0); def.faces.forEach((f, i) => { put(f.name, i); if (def.faces.length === 1) f.name.split(' // ').forEach(n => put(n, 0)); });
  }
  // s: the engine's description of a card's current face. Returns { def, face }.
  card(pid, s, token) {
    const isToken = token && /^t:/.test(s.ImageKey || ''), name = isToken ? s.Name.replace(/ Token$/, '') : s.Name, key = norm(name);
    if (!isToken) { const hit = this.own[pid]?.get(key) || this.any.get(key); if (hit) return hit; return this.outside(key, s, () => this.find([{ name }]).then(([d]) => d && this.add(d))); }
    const p = s.BasePower ?? s.Power, t = s.BaseToughness ?? s.Toughness, cols = colorsOf(s.Colors || 0), like = d => norm(d.faces[0].name) === key && (p == null || (String(d.faces[0].p) === String(p) && String(d.faces[0].t) === String(t))), all = [...(this.tokens[pid] || []), ...Object.values(this.tokens).flat()];
    const hit = all.find(d => like(d) && same(d.colors, cols)) || all.find(like); if (hit) return { def: hit, face: 0 }; const id = [key, p, t, cols.join('')].join('|');
    return this.outside(id, s, async () => {
      const [, set, cn] = (s.ImageKey || '').split('|'); let d = null; if (set && cn) [d] = await this.find([{ set: 't' + set.toLowerCase(), cn }]); if (d && norm(d.faces[0].name) !== key) d = null;
      if (!d && this.search) d = (await this.search(`t:token !"${name.replace(/"/g, '')}"${p != null ? ` pow=${p} tou=${t}` : ''} c=${cols.join('') || 'c'}`)).cards[0]; if (d) { d = { ...d, token: true }; this.defs[d.id] = d; this.extra.set(id, { def: d, face: 0 }); }
    });
  }
  // Until the picture arrives, the card is shown in plain type with its real rules text.
  outside(id, s, ask) {
    const got = this.extra.get(id); if (got && !got.wait) return got;
    if (!this.asked.has(id)) { this.asked.add(id); if (this.find) ask().then(() => this.changed()).catch(() => { setTimeout(() => this.asked.delete(id), 20000).unref?.(); }); }
    if (got) return got; const d = { id: 'x:' + id, name: s.Name || 'Card', faces: [{ name: s.Name || 'Card', type: s.Type || '', cost: s.ManaCost || '', text: s.OracleText || s.AbilityText || '', p: s.Power, t: s.Toughness, loy: s.Loyalty }], colors: colorsOf(s.Colors || 0), ci: [], kw: [], tokens: [], token: /^t:/.test(s.ImageKey || '') };
    this.defs[d.id] = d; const v = { def: d, face: 0, wait: true }; this.extra.set(id, v); return v;
  }
}
