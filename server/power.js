// How strong decks are, on the server's side: the combo list, the newest official Game Changers, and grades for decks nobody here has opened yet.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setCombos, setGameChangers, gameChangers, grade, brief, markOfficial } from '../shared/power.js';
import { search, resolveCards } from './cards.js';
import { preconList, precon } from './precons.js';
import { total } from './prices.js';
import { typesOf } from '../shared/types.js';
const WEEK = 7 * 864e5; let file, at = 0, asking = null;
export async function initPower(dir) {
  setCombos(JSON.parse(await readFile(new URL('../shared/combos.json', import.meta.url), 'utf8')));
  file = join(dir, 'changers.json'); try { const j = JSON.parse(await readFile(file, 'utf8')); setGameChangers(j.names); at = j.at; } catch { /* the list that ships with the game will do */ }
}
// Wizards changes the list a few times a year. It's looked up once a week, and until an answer comes the last one counts.
export async function changers() {
  if (Date.now() - at > WEEK) { at = Date.now() - WEEK + 36e5; asking ||= search('is:gamechanger').then(r => { const names = r.cards.map(c => c.name); if (r.more || names.length < 30 || names.length > 150) return; setGameChangers(names); at = Date.now(); graded.clear(); writeFile(file, JSON.stringify({ at, names })).catch(() => {}); }).catch(() => {}).finally(() => { asking = null; }); }
  return gameChangers();
}
// Every official deck's grade, worked out once. A breath between decks lets everything else on the server carry on.
const graded = new Map(), lists = new Map(), kinds = new Map(); let run = null;
const all = async list => { for (const { id } of list) { if (graded.has(id)) continue; try { const { cards } = await precon(id), defs = await resolveCards(cards), l = cards.map((c, i) => ({ ...c, def: defs[i] })).filter(c => c.def); markOfficial(l); lists.set(id, l.map(({ q, def }) => ({ q, def: { id: def.id, oid: def.oid, faces: [{ type: def.faces[0].type }] } }))); graded.set(id, brief(grade(l))); if (!kinds.has(id)) kinds.set(id, typesOf(l)); } catch { graded.set(id, null); } await new Promise(r => setImmediate(r)); } };
export async function officialPower() { const list = await preconList(); while (run) await run; if (list.some(d => !graded.has(d.id))) await (run = all(list).finally(() => { run = null; })); return id => graded.get(id) || undefined; }
// What an official deck's cards cost today, bought one by one.
export const officialCost = id => (lists.has(id) ? total(lists.get(id)) : undefined);
// What kinds of deck it is, worked out from its cards.
export const officialTypes = id => kinds.get(id) || [];
