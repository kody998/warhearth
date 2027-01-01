// Your own pictures: playmats, card backs, photos and dice. They live on this device. A copy goes to the table you sit down at, so the others can see it.
import { get, set, newId, prefs as P, savePrefs, saveDeck, threwOut } from './store.js';
import { api, OFFLINE } from './api.js';
import { readDie, writeDie } from '../shared/dice.js';
import { shellOk } from '../shared/frames.js';
export const KINDS = { mat: { list: 'mats', w: 1600, h: 933, most: 520 }, sleeve: { list: 'sleeves', w: 549, h: 765, most: 260 }, face: { list: 'faces', w: 384, h: 384, most: 110 } }, MOST = 24;
const all = new Map(), sent = new Map(), have = { mat: [], sleeve: [], face: [], die: [] }, LIST = k => KINDS[k]?.list || 'dice';
export const isMine = v => typeof v === 'string' && v.startsWith('my-');
const PIC = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, goodDie = x => isMine(x?.id) && !!readDie(writeDie({ ...x.d, url: '' })) && typeof x.name === 'string' && PIC.test(x.thumb) && (!x.sheet || PIC.test(x.sheet)) && [x.big, ...Object.values(x.sides || {})].every(p => !p || PIC.test(p));
// Read once as the game starts, so a card back or a mat can be drawn without waiting.
export const ready = Promise.race([new Promise(r => setTimeout(r, 2500)), (async () => { for (const [k, o] of Object.entries(KINDS)) { have[k] = await get(o.list, []); for (const x of have[k]) all.set(x.id, x.data); } have.die = (await get('dice', [])).filter(goodDie); })().catch(() => { /* private mode: they last until the page closes */ })]);
export const mine = k => have[k];
export const picture = id => all.get(id);
export async function keep(kind, data) { await ready; if (have[kind].length >= MOST) throw new Error(`You have ${MOST} of your own already. Remove one first.`); const x = { id: 'my-' + newId(), data }; have[kind] = [x, ...have[kind]]; all.set(x.id, data); await set(KINDS[kind].list, have[kind]); return x.id; }
// A die of your own: how it's painted, the pictures it was made with, the sheet the others load, and a small picture for the lists.
export const myDie = id => have.die.find(x => x.id === id);
export async function keepDie(x) { await ready; const i = have.die.findIndex(o => o.id === x.id); if (i < 0 && have.die.length >= MOST) throw new Error(`You have ${MOST} dice of your own already. Remove one first.`); x.id ||= 'my-' + newId(); if (i < 0) have.die = [x, ...have.die]; else have.die = have.die.map(o => (o.id === x.id ? x : o)); sent.delete(x.id); await set('dice', have.die); return x.id; }
// The die as it can be painted here. One that's gone from this device turns back into the usual one.
export const solid = v => { if (!isMine(v)) return v; const x = myDie(v); return x ? writeDie(x.d, x.sheet || '') : 'shadow'; };
export async function drop(kind, id) { threwOut(`p:${kind}:${id}`); have[kind] = have[kind].filter(x => x.id !== id); all.delete(id); sent.delete(id); if (P[kind] === id) savePrefs({ [kind]: { mat: 'gang', sleeve: 'classic', face: '', die: 'shadow' }[kind] }); await set(LIST(kind), have[kind]); }
// The picture as the others can load it: an address at an online table, the picture itself when you play in this browser.
async function share(id, online, data) {
  await ready; data ||= all.get(id); if (!data || !online) return data; const s = sent.get(id); if (s && Date.now() - s.at < 12e4) return s.url; const url = (async () => { const bin = atob(data.slice(data.indexOf(',') + 1)), b = new Uint8Array(bin.length); for (let i = 0; i < b.length; i++) b[i] = bin.charCodeAt(i); return api.upload(new Blob([b])); })(); sent.set(id, { url, at: Date.now() }); url.catch(() => sent.delete(id)); return url;
}
// A picture from the community can be taken back by whoever shared it. Then the usual one goes on the table instead.
const there = new Set(); async function alive(u) { if (OFFLINE || !u?.startsWith('/uploads/') || there.has(u)) return true; try { const r = await fetch(u, { method: 'HEAD', cache: 'no-store' }); if (r.status === 404) return false; if (r.ok) there.add(u); } catch { /* can't tell, so it stays */ } return true; }
// What a choice looks like to the table. A picture that isn't here (or can't be sent) falls back to the usual one.
export async function wire(kind, v, online) {
  if (kind === 'shell') return shellOk(v) ? v : '';
  if (kind === 'die') { await ready; const x = myDie(v); if (!x?.sheet) return x ? solid(v) : isMine(v) || !v ? 'shadow' : v; try { return writeDie(x.d, await share(v, online, x.sheet)); } catch (e) { return { failed: e, plain: writeDie(x.d, '') }; } }
  if (!isMine(v) && !await alive(kind === 'mat' ? v?.url : typeof v === 'string' && v.startsWith('pic:') ? v.slice(4) : '')) { if (JSON.stringify(P[kind]) === JSON.stringify(v)) savePrefs({ [kind]: kind === 'mat' ? 'gang' : 'classic' }); return PLAIN[kind]; }
  if (!isMine(v)) return kind === 'mat' ? (v?.url ? v : { id: v || 'gang' }) : kind === 'sleeve' ? v || 'classic' : v || ''; let u; try { u = await share(v, online); } catch (e) { return { failed: e }; }
  return u ? (kind === 'mat' ? { url: u } : kind === 'sleeve' ? 'pic:' + u : u) : kind === 'mat' ? { id: 'gang' } : kind === 'sleeve' ? 'classic' : '';
}
const PLAIN = { mat: { id: 'gang' }, sleeve: 'classic', face: '', die: 'shadow', shell: '' };
// Everything about you that a table needs, with your pictures sent ahead.
// A deck can have a playmat, a card back and a die of its own. One of your decks keeps them itself, an official deck's are kept beside your settings.
// Without its own, or when its picture is gone from this device, it gets the ones you usually use.
export const dressed = (d, kind) => { const v = d && (d[kind] || P.looks?.[d.id]?.[kind]); return v && !(isMine(v) && !(kind === 'die' ? myDie(v) : picture(v))) ? v : null; };
export const lookOf = (d, kind) => dressed(d, kind) || P[kind];
export async function dress(d, kind, v) { if (d.cards && !d.starter) { if (v) d[kind] = v; else delete d[kind]; await saveDeck(d); } else savePrefs({ looks: { ...P.looks, [d.id]: { ...P.looks?.[d.id], [kind]: v || undefined } } }); }
// The deck you last picked, as far as this device knows it.
export const chosen = async () => (P.deck ? (await get('decks', [])).find(d => d.id === P.deck) || { id: P.deck } : null);
// `plain`: as you usually look, whatever deck you last picked.
export async function outfit(online, onfail, plain, deck) { await ready; const d = plain ? null : deck || await chosen(); const slow = new Promise(r => setTimeout(() => r({ failed: true }), 9000)), [mat, sleeve, face, die, shell] = await Promise.all([...Object.keys(KINDS), 'die', 'shell'].map(k => Promise.race([wire(k, lookOf(d, k), online), slow]).then(v => { if (!v?.failed) return v; onfail?.(); return v.plain || PLAIN[k]; }))); return { name: P.name?.trim() || 'You', mat, sleeve, shell, face, die }; }
// What your account brings from another device: pictures and dice made there, and ones thrown out there.
export async function adopt(kind, add, gone = []) {
  await ready; const fits = x => { try { return kind === 'die' ? goodDie(x) : isMine(x?.id) && PIC.test(x.data); } catch { return false; } }, l = add.filter(fits), out = new Set([...gone, ...l.map(x => x.id)]); if (!out.size) return; have[kind] = [...have[kind].filter(x => !out.has(x.id)), ...l].slice(0, MOST); for (const i of out) { all.delete(i); sent.delete(i); } if (kind !== 'die') for (const x of have[kind]) all.set(x.id, x.data); await set(LIST(kind), have[kind]);
}
// Moving to another device: the pictures in use go first, then as many of the rest as fit.
export function pack(use, room = 5e6) { const out = {}, l = Object.keys(have).flatMap(k => have[k].map(x => ({ k, x, on: use.includes(x.id) }))).sort((a, b) => b.on - a.on); for (const { k, x } of l) { const n = k === 'die' ? JSON.stringify(x).length : x.data.length; if (n > room) continue; room -= n; (out[k] ||= []).push(x); } return out; }
export async function unpack(p) { await ready; const dice = (Array.isArray(p?.die) ? p.die : []).filter(x => { try { return goodDie(x) && !myDie(x.id); } catch { return false; } }); if (dice.length) { have.die = [...have.die, ...dice].slice(0, MOST); await set('dice', have.die); } for (const k of Object.keys(KINDS)) { const l = (Array.isArray(p?.[k]) ? p[k] : []).filter(x => isMine(x?.id) && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x.data) && !all.has(x.id)).slice(0, MOST); if (!l.length) continue; have[k] = [...have[k], ...l].slice(0, MOST); for (const x of l) all.set(x.id, x.data); await set(KINDS[k].list, have[k]); } }
