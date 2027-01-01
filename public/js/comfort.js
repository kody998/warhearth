// Puts the way you like to see the game into effect: movement, sizes, colors and which side your buttons are on. What can be chosen is in shared/comfort.js.
import { prefs, savePrefs, onChange } from './store.js';
import { hue, TEXT, UI, CAM } from '../shared/comfort.js';
const asks = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
// Less movement: what you chose here comes first, then what your device asks for.
export const still = () => (prefs.motion ? prefs.motion === 'calm' : asks());
// The style sheets have quiet versions of every animation for devices that ask for them. These are switched on or off to match your choice.
let quiet; const find = (l, out) => { for (const r of l) { if (r.media && /prefers-reduced-motion/.test(r.media.mediaText)) out.push([r, r.media.mediaText]); if (r.cssRules) find(r.cssRules, out); } return out; };
function motion() { if (!quiet) { quiet = []; for (const s of document.styleSheets) try { find(s.cssRules, quiet); } catch { /* somebody else's sheet */ } } for (const [r, was] of quiet) { const now = !prefs.motion ? was : prefs.motion === 'calm' ? 'all' : 'not all'; if (r.media.mediaText !== now) r.media.mediaText = now; } }
export const big = () => innerWidth >= 1500 && innerHeight >= 700, wide = () => innerWidth > 900 && innerHeight > 480;
export function wear() {
  const d = document.documentElement, z = TEXT[prefs.text] || 1, u = wide() ? (prefs.ui === 'l' && !big() ? 1 : UI[prefs.ui] || 1) : 1; motion(); d.dataset.text = z > 1 ? prefs.text : ''; d.style.setProperty('--rz', z); d.dataset.ui = u === 1 ? '' : prefs.ui; d.style.setProperty('--uz', u); d.classList.toggle('bold', !!prefs.bold); d.classList.toggle('apart', prefs.hues === 'safe'); d.classList.toggle('lefty', prefs.side === 'left');
}
// Every player's color, as you want to see it. Only on this screen.
export function tint(v) { for (const id of v?.order || []) { const p = v.players[id], c = p && hue(p.color, prefs.hues === 'safe'); if (p && c !== p.color) v.players[id] = { ...p, color: c }; } return v; }
export const frame = () => CAM[prefs.cam] || CAM[''];
// Something was changed: show it right away, in the middle of a game too.
export function change(o, g = globalThis.warhearth?.game) {
  const hues = 'hues' in o && o.hues !== prefs.hues; savePrefs(o); wear(); if (!g?.root?.isConnected || !g.board) return; const calm = still(); g.stage.calm = calm; for (const x of [g.big, g.reader, g.arrow, g.watcher?.arrow]) if (x) x.calm = calm;
  if ('quality' in o) g.stage.setQuality(prefs.quality || (matchMedia('(pointer:coarse)').matches ? 'medium' : 'high')); if (hues && g.view) { tint(g.net.view); for (const [id, s] of g.board.seats) s.edge.material.uniforms.uC.value.set(g.net.view.players[id].color); g.net.emit('state', g.net.view, [], []); }
  if (['frames', 'worlds', 'quality'].some(k => k in o)) g.board.reskin(); g.tidied?.(); if ('view' in o || 'cam' in o) { if (g.flat) g.flat.near = false; g.board.home(); } else g.board.relook(); g.drawView(); g.redrawTurn?.(); g.watcher?.look?.();
}
export function dressUp() { wear(); addEventListener('resize', wear); onChange(k => k === 'prefs' && wear()); /* signing in brings your colors and your side along */ }
