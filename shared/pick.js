// Long lists to choose from. Some cards ask for one of 383 creature types, or for the name of any card there is, and a phone can't hold that many buttons at once.
// These work out what's worth showing; the window never draws more than one page of it.
export const PAGE = 40, LONG = 60;
const flat = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'");
export const plainList = labels => labels.map(flat);
// The engine puts what's in your own deck first and the rest in order of the alphabet. How many come before the alphabet starts?
export function likely(list, most = 24) { let i = list.length - 1; while (i > 0 && list[i - 1].localeCompare(list[i], 'en') <= 0) i--; return i <= most ? i : 0; }
// The first letters there are, for jumping.
export const letters = list => [...new Set(list.map(x => (/^[a-z]/.test(x) ? x[0].toUpperCase() : '#')))].sort((a, b) => (a === '#') - (b === '#') || (a < b ? -1 : 1));
// Which ones fit what was typed, the closest first: the very word, then what starts with it, then any word that does, then the rest.
export function search(list, q, extra) {
  q = flat(q).trim(); if (!q) return list.map((_, i) => i); const l = [[], [], [], []]; list.forEach((x, i) => { const k = x === q ? 0 : x.startsWith(q) ? 1 : new RegExp(`[^a-z0-9]${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(x) ? 2 : x.includes(q) || extra?.[i]?.includes(q) ? 3 : -1; if (k >= 0) l[k].push(i); }); return l.flat();
}
export const under = (list, c) => list.map((x, i) => [x, i]).filter(([x]) => (c === '#' ? !/^[a-z]/.test(x) : x[0] === c.toLowerCase())).sort((a, b) => a[0].localeCompare(b[0], 'en')).map(x => x[1]);
// A long list of plain words is sent to a phone once. After that the phone is told it still has it.
const words = q => q?.options?.length > 200 && !q.options.some(o => o.iid || o.pid || o.def);
export const lean = (view, had) => { const q = view.ask?.request; return q && had != null && had === q.id && words(q) ? { ...view, ask: { ...view.ask, request: { ...q, options: undefined, kept: true } } } : view; };
export const sent = view => { const q = view.ask?.request; return words(q) ? q.id : null; };
export function refill(view, last) { const q = view.ask?.request; if (q?.kept && last?.ask?.request?.id === q.id) { q.options = last.ask.request.options; delete q.kept; } return view; }
