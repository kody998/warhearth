// Decks, collection and preferences on this device. IndexedDB for the big things, with an in-memory fallback.
const mem = new Map(); let dbp;
const open = () => dbp ||= new Promise(r => { try { const q = indexedDB.open('warhearth', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => r(q.result); q.onerror = q.onblocked = () => r(null); } catch { r(null); } });
async function kv(mode, f) { const db = await open(); if (!db) return undefined; return new Promise(r => { try { const q = f(db.transaction('kv', mode).objectStore('kv')); q.onsuccess = () => r(q.result); q.onerror = () => r(undefined); } catch { r(undefined); } }); }
export const get = async (k, d) => mem.has(k) ? mem.get(k) : (await kv('readonly', s => s.get(k)).then(v => { if (v !== undefined) mem.set(k, v); return v; })) ?? d;
export const set = async (k, v) => { mem.set(k, v); await kv('readwrite', s => s.put(v, k)); };
let P; try { P = JSON.parse(localStorage.getItem('warhearth') || '{}'); } catch { P = {}; }
export const prefs = P; export const savePrefs = o => { Object.assign(P, o); try { localStorage.setItem('warhearth', JSON.stringify(P)); } catch { /* private mode */ } };
export const newId = () => Math.random().toString(36).slice(2, 11) + Date.now().toString(36);
export const decks = async () => get('decks', []);
export async function saveDeck(d) { const l = [...await decks()], i = l.findIndex(x => x.id === d.id); d.updated = Date.now(); if (i >= 0) l[i] = d; else l.unshift(d); await set('decks', l); return d; }
export async function deleteDeck(id) { await set('decks', (await decks()).filter(d => d.id !== id)); }
export const collection = async () => get('collection', {}); // oracle id -> {q, def}
export async function own(def, d) { const c = { ...await collection() }, k = def.oid || def.id, q = (c[k]?.q || 0) + d; if (q <= 0) delete c[k]; else c[k] = { q, def }; await set('collection', c); return Math.max(0, q); }
export const customCards = async () => get('custom', []);
export async function exportAll() { return { v: 1, key: P.key, decks: await decks(), collection: await collection(), custom: await customCards(), prefs: { name: P.name, mat: P.mat, sleeve: P.sleeve, face: P.face, die: P.die, looks: P.looks } }; }
// A new device takes on the look you bring. One where you've already chosen keeps its own.
const USUAL = { mat: 'gang', sleeve: 'classic', die: 'shadow' };
export async function importAll(j) {
  if (!j || j.v !== 1) throw new Error('That isn’t a backup from this game.'); const have = await decks(), ids = new Set(have.map(d => d.id));
  await set('decks', [...have, ...(j.decks || []).filter(d => d?.cards && !ids.has(d.id))]); const c = { ...await collection() }; for (const [k, v] of Object.entries(j.collection || {})) if (v?.def) c[k] = { q: Math.max(v.q || 1, c[k]?.q || 0), def: v.def }; await set('collection', c);
  const cu = await customCards(), cid = new Set(cu.map(x => x.id)); await set('custom', [...cu, ...(j.custom || []).filter(x => !cid.has(x.id))]); savePrefs({ ...j.prefs, ...Object.fromEntries(Object.entries(P).filter(([k, v]) => v && v !== USUAL[k])), ...(j.prefs?.looks && { looks: { ...j.prefs.looks, ...P.looks } }) }); return (j.decks || []).length;
}
