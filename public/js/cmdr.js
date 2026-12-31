// Commander damage: 21 or more combat damage from the same commander knocks a player out, whatever their life total.
import { h, icon, ibtn } from './ui.js';
import { cardImg } from './art.js';
export const lethal = v => v.settings?.cmdLethal || 21, worst = p => Math.max(0, ...Object.values(p.cmdDmg || {})), hot = (v, n) => n >= lethal(v) - 7;
export const RULE = v => `${lethal(v)} combat damage from the same commander knocks a player out, whatever their life total.`;
// Every commander that has hurt this player or still could, worst first. Seen commanders are remembered, so a count never
// loses its name when the commander is somewhere hidden or its owner has left.
export function taken(g, pid) {
  const v = g.view, seen = g.cmdrs ||= new Map(), p = v.players[pid]; for (const c of Object.values(v.cards)) if (c.commander && !c.hidden && g.def(c)) seen.set(c.iid, { iid: c.iid, owner: c.owner, name: g.name(c), def: g.def(c), face: c.face || 0 });
  const rows = [...seen.values()].map(c => ({ ...c, n: p.cmdDmg?.[c.iid] || 0 })).filter(c => c.n || (c.owner !== pid && !v.players[c.owner]?.out)); for (const [iid, n] of Object.entries(p.cmdDmg || {})) if (n && !seen.has(iid)) rows.push({ iid, n, name: 'A commander' }); return rows.sort((a, b) => b.n - a.n);
}
export const short = n => n.split(/,| \/\/ /)[0];
// One commander's row: picture, name, a bar that fills toward lethal, and the count.
export function row(v, c, change) {
  const max = lethal(v), who = v.players[c.owner]; return h('div.cdr', { class: c.n >= max ? 'dead' : c.n && hot(v, c.n) ? 'hot' : c.n ? '' : 'none', 'aria-label': `${c.name}: ${c.n} of ${max} commander damage` }, h('i.cdp', { style: { '--pc': who?.color || '#857bdc' } }, c.def ? cardImg(c.def, c.face, { eager: true }) : icon('sword')), h('div.cdm', h('span', short(c.name)), h('i.cdb', h('i', { style: { width: Math.min(100, c.n / max * 100) + '%' } }))), change && ibtn(`Less commander damage from ${c.name}`, 'minus', () => change(-1)), h('b', String(c.n), h('small', `/${max}`)), change && ibtn(`More commander damage from ${c.name}`, 'plus', () => change(1)));
}
export const block = (g, pid, change) => { const all = taken(g, pid); return all.length ? h('div.ctrs.cds', h('h3', 'Commander damage taken'), h('p.dim', RULE(g.view)), ...all.map(c => row(g.view, c, change && (d => change(c.iid, d))))) : null; };
// The tag on your own life box: the commander closest to finishing you.
export function tag(g) { const v = g.view, hurt = taken(g, v.me).filter(c => c.n); if (!hurt.length || v.players[v.me].out) return null; const c = hurt[0]; return h('button.cdt', { type: 'button', class: hot(v, c.n) ? 'hot' : '', 'aria-label': `${c.n} of ${lethal(v)} commander damage from ${c.name}. Open details`, onclick: () => g.playerSheet(v.me) }, icon('sword'), h('span', short(c.name)), h('b', `${c.n}/${lethal(v)}`), hurt.length > 1 && h('em', `+${hurt.length - 1}`)); }
// What a fight did to each player it reached: how much, how much life is left, and which commanders are getting close.
export function hits(g, events) {
  const v = g.view, max = lethal(v), by = new Map(); for (const e of events) if (e.e === 'combat') for (const x of e.hits) { if (!x.d || !v.players[x.target]) continue; const t = by.get(x.target) || by.set(x.target, { pid: x.target, d: 0, boss: new Map() }).get(x.target); t.d += x.d; if (x.cmd) t.boss.set(x.iid, (t.boss.get(x.iid) || 0) + x.d); }
  return [...by.values()].map(t => ({ ...t, left: v.players[t.pid].life, boss: [...t.boss].map(([iid, d]) => ({ iid, d, n: v.players[t.pid].cmdDmg?.[iid] || d, max, name: short(taken(g, t.pid).find(c => c.iid === iid)?.name || 'A commander') })).sort((a, b) => b.n - a.n) }));
}
// Said right where it happened, beside the player it happened to, so nothing covers the fight.
export const plate = t => h('div.hitat', { class: t.boss.some(b => b.n >= b.max - 7) ? 'hot' : '', role: 'status' }, h('b', icon('heart'), `${t.left} left`), ...t.boss.slice(0, 2).map(b => h('span', icon('crown'), `${b.name} +${b.d}`, h('em', `${b.n}/${b.max}`))));
