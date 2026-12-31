// If a phone throws the page away in the middle of a game, the page can't say so itself. So it leaves a short note while a game is on, and takes it away when it's left the normal way.
// A note still there at the next start means the page died. It goes with the next join, so there's something to go by: what was being asked, how long the list was, the size of the screen. No names, hands, chat or keys.
const K = 'mm-run', FRESH = 6e5; let now = null, last = '';
const put = () => { try { localStorage.setItem(K, JSON.stringify(now)); } catch { /* storage is off */ } }, drop = () => { try { localStorage.removeItem(K); } catch { /* storage is off */ } };
let died = null; try { const o = JSON.parse(localStorage.getItem(K) || 'null'); if (o && Date.now() - o.at < FRESH) died = { ...o, ago: Math.round((Date.now() - o.at) / 1000) }; drop(); } catch { /* nothing readable */ }
// What to send with the join, once.
export const lastRun = () => { const d = died; died = null; return d; };
export function mark(view, defs) {
  if (view.status !== 'playing') { if (now) stop(); return; } const q = view.ask?.request, c = q && view.cards[q.card || view.ask.card || q.options?.[0]?.src], sig = `${view.turn.n}|${q ? q.id : ''}`; if (now && sig === last) return; last = sig;
  now = { at: Date.now(), turn: view.turn.n, seats: view.order.length, ask: q?.kind || view.ask?.kind || '', many: q?.options?.length || 0, card: (c && !c.hidden && defs[c.def]?.name) || '', hid: document.visibilityState === 'hidden', w: innerWidth, h: innerHeight, touch: navigator.maxTouchPoints > 0, app: !!navigator.standalone, err: now?.err || '', lost: now?.lost || 0 }; put();
}
export function stop() { now = null; last = ''; drop(); }
export function lostGraphics() { if (now) { now.lost++; put(); } }
if (typeof document !== 'undefined') {
  addEventListener('pagehide', drop); addEventListener('pageshow', e => { if (e.persisted && now) put(); }); document.addEventListener('visibilitychange', () => { if (now) { now.hid = document.visibilityState === 'hidden'; now.at = Date.now(); put(); } });
  addEventListener('error', e => { if (now && e.message) { now.err = String(e.message).slice(0, 140); put(); } }); addEventListener('unhandledrejection', e => { if (now) { now.err = String(e.reason?.message || e.reason).slice(0, 140); put(); } });
}
