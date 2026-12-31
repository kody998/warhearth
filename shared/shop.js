// The way out of the game to a shop. Every buy link is made here, so an affiliate link set once is on all of them.
const SITE = 'https://www.tcgplayer.com/', TAG = 'manamob';
// The tracking link TCGplayer's affiliate program (Impact) gives you, cut down to the part that says who you are. '' if it isn't one.
export function affiliate(s) { const m = /^https:\/\/((?:partner\.tcgplayer\.com|[a-z0-9-]+\.pxf\.io)(?:\/c\/\d{1,12}\/\d{1,12}\/\d{1,12}|\/[A-Za-z0-9]{4,24}))\/?(?:\?\S*)?$/.exec(String(s || '').trim()); return m ? 'https://' + m[1] : ''; }
export const via = (url, aff) => ((aff = affiliate(aff)) ? `${aff}?subId1=${TAG}&u=${encodeURIComponent(url)}` : url);
const num = t => Number.isInteger(t) && t > 0;
// A cart with all of these in it: [how many, TCGplayer's product number]. Numbers rather than names, because its list turns down some two-part names.
export function cartLink(items, aff) { const n = new Map(); for (const [q, t] of items) if (num(t) && q > 0) n.set(t, (n.get(t) || 0) + q); return n.size ? via(`${SITE}massentry?productline=Magic&c=${[...n].map(([t, q]) => `${Math.min(99, q)}-${t}`).join('||')}`, aff) : ''; }
export const cardLink = (t, aff) => (num(t) ? via(`${SITE}product/${t}`, aff) : '');
// Official decks are sold sealed as well. There's no list of those with numbers, so this is a search.
export const sealedLink = (name, aff) => via(`${SITE}search/magic/product?productLineName=magic&q=${encodeURIComponent(name)}&ProductTypeName=Sealed+Products&view=grid`, aff);
