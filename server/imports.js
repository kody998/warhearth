// Online deck sources. Only known deck sites are contacted, always by deck id, never by arbitrary URL.
import { parseDecklist } from '../shared/decklist.js';
import { grade, brief } from '../shared/power.js';
import { total } from './prices.js';
const HEAD = { 'User-Agent': 'warhearth-tabletop/1.0', Accept: 'application/json' };
const get = async (u, as = 'json') => { const r = await fetch(u, { headers: HEAD, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw Object.assign(new Error(String(r.status)), { status: r.status }); return r[as](); };
const paste = site => `${site} doesn’t let other apps read its decks. Open the deck there, choose Export or Copy as text, and paste it in the box below.`;

export async function importUrl(url) {
  let u; try { u = new URL(/^https?:/i.test(url) ? url : 'https://' + url); } catch { throw new Error('That doesn’t look like a link.'); }
  const host = u.hostname.replace(/^www\./, ''); let m;
  if (host === 'archidekt.com' && (m = u.pathname.match(/decks\/(\d+)/))) return archidekt(m[1]);
  if (host === 'deckstats.net' && (m = u.pathname.match(/decks\/(\d+)\/(\d+)/))) {
    const j = await get(`https://deckstats.net/api.php?action=get_deck&id_type=saved&owner_id=${m[1]}&id=${m[2]}&response_type=list`).catch(() => { throw new Error('Deckstats couldn’t find that deck. Is it public?'); });
    const p = parseDecklist(j.list || ''); return { name: j.name || 'Deckstats deck', source: url, cards: p.cards };
  }
  if (host === 'moxfield.com') throw new Error(paste('Moxfield'));
  if (/tappedout\.net|mtggoldfish\.com|aetherhub\.com|manabox\.app|edhrec\.com/.test(host)) throw new Error(paste(host));
  throw new Error('I can open links from Archidekt and Deckstats. For any other site, paste the decklist text instead.');
}
// The words on a card as Archidekt has them. That's enough to grade a deck without looking up a hundred cards.
const HUE = { White: 'W', Blue: 'U', Black: 'B', Red: 'R', Green: 'G' }, typed = o => [...(o.superTypes || []), ...(o.types || [])].join(' ') + (o.subTypes?.length ? ' — ' + o.subTypes.join(' ') : ''), side = o => ({ name: o.name, text: o.text || '', cost: o.manaCost || '', type: typed(o) });
const worded = ({ uid, oracleCard: o }) => ({ id: uid, oid: o.uid, name: o.name, cmc: o.cmc || 0, ci: (o.colorIdentity || []).map(x => HUE[x] || x), faces: o.faces?.length ? o.faces.map(side) : [side(o)] });
export async function archidekt(id, text) {
  let d; try { d = await get(`https://archidekt.com/api/decks/${id}/`); } catch (e) { throw new Error(e.status === 404 || e.status === 400 ? 'That Archidekt deck is private or doesn’t exist.' : 'Archidekt didn’t answer. Try again in a moment.'); }
  const skip = new Set((d.categories || []).filter(c => !c.includedInDeck).map(c => c.name)), lead = new Set(['Commander', ...(d.categories || []).filter(c => c.isPremier).map(c => c.name)]), cards = [];
  for (const c of d.cards || []) { const cat = c.categories || []; if (c.deletedAt || skip.has(cat[0]) || /^(maybe|side)board$/i.test(cat[0] || '')) continue; cards.push({ q: c.quantity, name: c.card.oracleCard.name, id: c.card.uid, commander: cat.some(x => lead.has(x)) || undefined, def: text && worded(c.card) }); }
  return { name: d.name, by: d.owner?.username, source: `https://archidekt.com/decks/${id}`, cards };
}
// Public decks for a commander, just their numbers.
export const search = async ({ commander, order, size }) => ((await get('https://archidekt.com/api/decks/v3/?' + new URLSearchParams({ deckFormat: '3', commanderName: commander, orderBy: order, pageSize: String(size), page: '1' }))).results || []).filter(d => !d.theorycrafted).map(d => ({ id: d.id, size: d.size }));
export async function discover({ commander, name, page = 1 }) {
  const q = new URLSearchParams({ deckFormat: '3', orderBy: '-viewCount', pageSize: '24', page: String(page) });
  if (commander) q.set('commanderName', commander); if (name) q.set('name', name);
  const j = await get('https://archidekt.com/api/decks/v3/?' + q).catch(() => { throw new Error('Archidekt didn’t answer. Try again in a moment.'); });
  return { decks: (j.results || []).filter(d => d.size >= 60 && d.size <= 130).map(d => ({ id: d.id, name: d.name, by: d.owner?.username, size: d.size, views: d.viewCount, colors: Object.entries(d.colors || {}).filter(([, v]) => v).map(([k]) => k), updated: d.updatedAt, bracket: d.edhBracket, pic: String(d.featured || '').match(/\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})[._]/)?.[1] })), more: !!j.next, message: j.message };
}
// Who leads each of these decks, and how strong it is. The list of search results doesn't say, so the decks themselves are asked, a few at a time, and the answers kept.
const led = new Map(); let busy = 0; const line = [], turn = () => (busy < 4 ? (busy++, Promise.resolve()) : new Promise(r => line.push(r))), done = () => (line.length ? line.shift()() : busy--);
export function leaders(ids) {
  return Promise.all(ids.map(id => { const had = led.get(id); if (had && Date.now() - had.at < 864e5) return had.who; if (led.size > 4000) led.clear();
    const who = turn().then(() => archidekt(id, true)).then(d => ({ who: d.cards.filter(c => c.commander).slice(0, 2).map(({ id, name }) => ({ id, name })), power: brief(grade(d.cards)), usd: total(d.cards) })).finally(done); led.set(id, { at: Date.now(), who }); return who.catch(() => { led.delete(id); return null; }); }));
}
