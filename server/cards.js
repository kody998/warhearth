// Card data from Scryfall's public API, with polite request pacing and an on-disk cache.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
const API = 'https://api.scryfall.com', HEAD = { 'User-Agent': 'warhearth-tabletop/1.0', Accept: 'application/json' };
let dir, cache = { t: {}, id: {}, name: {} }, dirty = false, tail = Promise.resolve();
const WEEK = 7 * 864e5, norm = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9/]+/g, ' ').trim();

export async function initCards(dataDir) {
  dir = dataDir; await mkdir(dir, { recursive: true });
  try { cache = JSON.parse(await readFile(join(dir, 'cards.json'), 'utf8')); } catch { /* first run */ }
  setInterval(async () => { if (!dirty) return; dirty = false; await writeFile(join(dir, 'cards.json'), JSON.stringify(cache)).catch(() => {}); }, 15000).unref();
}
// One request at a time, spaced to stay inside Scryfall's published limits.
function sf(path, init = {}, gap = 520) {
  const run = tail.then(async () => {
    for (let k = 0; k < 3; k++) {
      const r = await fetch(API + path, { ...init, headers: { ...HEAD, ...init.headers }, signal: AbortSignal.timeout(15000) });
      if (r.status === 429) { await new Promise(z => setTimeout(z, 1500 * (k + 1))); continue; }
      const j = await r.json().catch(() => null); await new Promise(z => setTimeout(z, gap)); return { ok: r.ok, status: r.status, j };
    }
    return { ok: false, status: 429, j: null };
  });
  tail = run.catch(() => {}); return run;
}
export function toDef(c) {
  const im = u => u && { img: u.normal, small: u.small, big: u.large };
  const face = f => ({ name: f.name, type: f.type_line || c.type_line || '', cost: f.mana_cost || '', text: f.oracle_text || '', p: f.power, t: f.toughness, loy: f.loyalty, by: f.artist || c.artist, ...im(f.image_uris || c.image_uris) });
  const two = c.card_faces?.length > 1 && c.card_faces[0].image_uris; // real double-faced cards only; split and adventure cards stay one picture
  const faces = two ? c.card_faces.slice(0, 2).map(face) : [{ ...face(c), text: c.oracle_text ?? (c.card_faces || []).map(f => `${f.name}: ${f.oracle_text}`).join('\n'), cost: c.mana_cost ?? c.card_faces?.[0]?.mana_cost ?? '' }];
  const parts = (c.all_parts || []).filter(p => p.id !== c.id && (p.component === 'token' || /^Emblem|Dungeon/.test(p.type_line || '')));
  return {
    id: c.id, oid: c.oracle_id || c.card_faces?.[0]?.oracle_id, name: c.name, faces, cmc: c.cmc ?? 0, layout: c.layout, ci: c.color_identity || [], colors: c.colors || c.card_faces?.[0]?.colors || [],
    kw: c.keywords || [], tokens: parts.map(p => p.id), token: /token|emblem/.test(c.layout || ''), legal: c.legalities?.commander, gc: !!c.game_changer, rarity: c.rarity, set: c.set, cn: c.collector_number,
    usd: Number(c.prices?.usd || c.prices?.usd_foil) || null, any: /a deck can have any number|up to (seven|nine)/i.test(c.oracle_text || ''), partner: (c.keywords || []).some(k => /partner|friends forever|choose a background|doctor's companion/i.test(k)) || /Background/.test(c.type_line || ''),
  };
}
function keep(d, alias) { cache.id[d.id] = d; cache.t[d.id] = Date.now(); if (alias) cache.name[norm(alias)] = d.id; dirty = true; return d; }
// Cards that ship with the game. A newer copy from Scryfall wins; without one, these always answer.
let shipped = {}; const pics = (id, n) => Object.fromEntries([['img', 'normal'], ['small', 'small'], ['big', 'large']].map(([k, s]) => [k, `https://cards.scryfall.io/${s}/${n ? 'back' : 'front'}/${id[0]}/${id[1]}/${id}.jpg`]));
export const ship = cards => { shipped = cards || {}; };
const stock = id => { const d = shipped[id]; if (!d) return null; if (!d.ready) { d.faces = d.faces.map((f, n) => (f.img || f.no ? f : { ...f, ...pics(id, n) })); d.usd ??= null; Object.defineProperty(d, 'ready', { value: true }); } return d; };
const credited = d => { if (shipped[d.id]) d.faces.forEach((f, n) => { f.by ??= shipped[d.id].faces[n]?.by; }); return d; }; // cards kept from before artists were
const fresh = id => (cache.id[id] && Date.now() - cache.t[id] < WEEK ? credited(cache.id[id]) : stock(id));

// lines: [{name, set, cn, id}] -> { defs: (def|null)[], tokens }
export async function resolveCards(lines) {
  const out = new Array(lines.length).fill(null), want = [];
  lines.forEach((l, i) => {
    const hit = l.id ? fresh(l.id) : !l.set ? fresh(cache.name[norm(l.name)]) : null;
    if (hit) out[i] = hit; else want.push(i);
  });
  const ask = async (idx, ident) => {
    for (let k = 0; k < idx.length; k += 75) {
      const part = idx.slice(k, k + 75), ids = part.map(i => ident(lines[i]));
      const r = await sf('/cards/collection', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifiers: ids }) });
      if (!r.ok) throw new Error('The card database didn’t answer. Try again in a moment.');
      const found = r.j.data.map(c => ({ c, d: toDef(c) }));
      for (const i of part) {
        const l = lines[i], q = norm(l.name), id = ident(l);
        const m = found.find(({ c }) => (id.id ? c.id === id.id : id.set ? c.set === id.set && c.collector_number === id.collector_number : norm(c.name) === q || (c.card_faces || []).some(f => norm(f.name) === q) || norm(c.flavor_name) === q || norm(c.name).split(' // ')[0] === q.split(' // ')[0]));
        if (m && (!id.set || !q || norm(m.c.name).startsWith(q.split(' /')[0]) || (m.c.card_faces || []).some(f => norm(f.name) === q))) out[i] = keep(m.d, l.set || l.id ? null : l.name);
      }
    }
  };
  await ask(want.filter(i => lines[i].id), l => ({ id: l.id }));
  await ask(want.filter(i => !out[i] && lines[i].set && lines[i].cn), l => ({ set: l.set.toLowerCase(), collector_number: String(l.cn) }));
  await ask(want.filter(i => !out[i] && lines[i].name), l => ({ name: l.name.split(/\s*\/\/?\s*/)[0].trim() }));
  for (const i of want.filter(i => !out[i] && lines[i].name).slice(0, 12)) { const r = await sf('/cards/named?fuzzy=' + encodeURIComponent(lines[i].name)); if (r.ok) out[i] = keep(toDef(r.j), lines[i].name); }
  return out;
}
export async function tokensFor(defs) {
  const ids = [...new Set(defs.flatMap(d => d?.tokens || []))].slice(0, 90);
  return (await resolveCards(ids.map(id => ({ id })))).filter(Boolean).map(d => ({ ...d, token: true }));
}
// `name` is what somebody typed. If it's the whole name of a card, that card comes along as `exact`, whatever the filters in `q` say, so a card that exists is never reported missing.
export async function search(q, page = 1, order = 'edhrec', name = '') {
  const exact = page === 1 ? await named(name) : null, r = await sf(`/cards/search?q=${encodeURIComponent(q)}&page=${page}&order=${order}&unique=cards`).catch(() => ({ ok: false })), none = r.status === 404 && (!r.j || r.j.object === 'error' && r.j.code === 'not_found');
  if (none) return { total: 0, more: false, cards: [], ...(exact && { exact }) };
  if (!r.ok && exact) return { total: 0, more: false, cards: [], exact, part: true };
  if (!r.ok) throw new Error(r.status === 400 && r.j?.details || 'The card search isn’t answering right now.');
  return { total: r.j.total_cards, more: r.j.has_more, cards: r.j.data.map(c => keep(toDef(c), c.name)), ...(exact && { exact }) };
}
// The card with exactly this name, or with a side that's called that.
let whole = null, wholeOf = null;
async function named(text) {
  const q = norm(text); if (q.length < 2 || /[:<>=]/.test(text)) return null; const l = await allNames().catch(() => null); if (!l) return fresh(cache.name[q]) || null;
  if (wholeOf !== l) { wholeOf = l; whole = new Map(); for (const n of l) for (const s of n.split(' // ')) if (!whole.has(norm(s))) whole.set(norm(s), n); for (const n of l) whole.set(norm(n), n); } const n = whole.get(q); return n ? (await resolveCards([{ name: n }]).catch(() => []))[0] || null : null;
}
// Card art with its artist, for playmats and sleeves.
export async function art(q) {
  const r = await sf(`/cards/search?q=${encodeURIComponent(`${q} game:paper -is:textless`)}&unique=art&order=edhrec`); if (r.status === 404) return []; if (!r.ok) throw new Error(r.j?.details || 'Card search didn’t answer. Try again in a moment.');
  return r.j.data.flatMap(c => (c.image_uris ? [c] : c.card_faces || []).filter(f => f.image_uris?.art_crop).map(f => ({ name: f.name || c.name, by: f.artist || c.artist || 'Unknown artist', url: f.image_uris.art_crop }))).slice(0, 60);
}
export async function prints(oid) {
  const r = await sf(`/cards/search?q=${encodeURIComponent(`oracleid:${oid} game:paper`)}&unique=prints&order=released`);
  return r.ok ? r.j.data.slice(0, 80).map(c => ({ ...keep(toDef(c)), setName: c.set_name })) : [];
}
// Every Magic card name, refreshed daily. The scanner and search box match against this locally.
let names = null, namesAt = 0;
export async function allNames() {
  if (names && Date.now() - namesAt < 864e5) return names;
  const file = join(dir, 'names.json');
  if (!names) try { const j = JSON.parse(await readFile(file, 'utf8')); names = j.names; namesAt = j.t; if (Date.now() - namesAt < 864e5) return names; } catch { /* not cached yet */ }
  const r = await sf('/catalog/card-names', {}, 120).catch(() => null);
  if (r?.ok) { names = r.j.data; namesAt = Date.now(); writeFile(file, JSON.stringify({ t: namesAt, names })).catch(() => {}); }
  if (!names) throw new Error('Couldn’t download the card list. Check the internet connection.');
  return names;
}
