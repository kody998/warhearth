import { markOfficial } from '../shared/power.js';
export const OFFLINE = !!globalThis.WARHEARTH_PREVIEW; // the hosted preview has no server behind it
async function call(path, init) {
  if (OFFLINE) throw new Error('This preview can’t reach the card database. Run the full game to use this.');
  let r; try { r = await fetch('/api/' + path, init); } catch { throw new Error('Can’t reach the game server. Check your connection.'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Something went wrong. Try again.'); return j;
}
const q = o => new URLSearchParams(Object.entries(o).filter(([, v]) => v != null && v !== ''));
const post = (p, b) => call(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
export const api = {
  info: () => call('info'), names: () => call('names').then(j => j.names), search: (text, page, order, name) => call('search?' + q({ q: text, page, order, name })), prints: oid => call('prints?' + q({ oid })).then(j => j.prints),
  health: () => call('health'), resolve: (lines, name) => post('resolve', { lines, name }), defs: lines => post('resolve', { lines, tokens: false }).then(j => j.defs), importUrl: url => call('import?' + q({ url })), importDeck: id => call('import?' + q({ archidekt: id })), starters: () => call('starters').then(j => j.decks), precons: () => call('precons').then(j => j.decks), precon: id => call('precon?' + q({ id })).then(d => { markOfficial(d.cards); return d; }), company: names => call('company?' + q({ names: names.join('|') })), changers: () => call('changers').then(j => j.names), art: t => call('art?' + q({ q: t })).then(j => j.art), discover: o => call('discover?' + q(o)), leaders: ids => call('leaders?' + q({ ids: ids.join(',') })),
  worth: (id, oid) => call('worth?' + q({ id, oid })), prices: cards => post('prices', { cards }), report: o => post('report', o),
  table: (code, seat) => post('table', { code, seat }), createRoom: open => post('rooms', { open: !!open }), soloRoom: () => post('rooms', { solo: true }), room: code => call('room?' + q({ code })), upload: blob => call('upload', { method: 'POST', body: blob }).then(j => j.url), syncPut: d => post('sync', d), syncGet: code => call('sync?' + q({ code })),
};
