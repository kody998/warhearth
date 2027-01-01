// How you like to see the game: what can be set, four ready-made ways, and what each of them changes. Plain data, so it can be tested on its own.
// Nothing here changes the rules or what anybody may see. The pages that draw it are comfort.js and menu.js in public/js.
export const KEYS = ['view', 'cam', 'quality', 'motion', 'text', 'ui', 'side', 'bold', 'hues', 'watch', 'shows', 'follow', 'hud', 'noGlow', 'worlds', 'frames'];
// `off` is the screen layout (see tidy.js): what's put away. Left out means the usual one for this kind of screen.
export const PRESETS = {
  usual: { name: 'Usual', icon: 'table', say: 'The way the game comes', set: () => ({}) },
  clear: { name: 'Easy to read', icon: 'eye', say: 'Big words, strong outlines, everybody’s mat at once', set: () => ({ view: 'full', text: 'l', bold: true, motion: 'calm', hand: 'l' }) },
  show: { name: 'Showpiece', icon: 'star', say: 'Down at the table, with every effect', set: k => ({ view: 'low', cam: k === 'phone' ? undefined : 'close', motion: 'full', quality: k === 'phone' ? undefined : 'high', off: ['view', 'chat', 'life', 'quick'] }) },
  quick: { name: 'Light and fast', icon: 'bolt', say: 'Less movement and simple graphics, kind to older devices', set: () => ({ quality: 'low', motion: 'calm', worlds: 'off', frames: 'deck', watch: false, shows: false, follow: false }) },
};
// Everything a preset stands for, spelled out, so that choosing one never leaves something behind from the last.
export function patch(id, kind, prefs = {}) {
  const { off, hand, ...o } = PRESETS[id].set(kind), all = Object.fromEntries(KEYS.filter(k => k !== 'hud' && k !== 'hues' && k !== 'side').map(k => [k, o[k]])), hud = { ...prefs.hud }; delete hud[kind]; if (off || hand) hud[kind] = { ...(off && { off }), ...(hand && { hand }) }; return { ...all, hud: Object.keys(hud).length ? hud : undefined };
}
const plain = (k, x) => (k === 'view' ? x || 'mid' : ['watch', 'shows', 'follow'].includes(k) ? x !== false : k === 'bold' ? !!x : x || ''), bits = (h, kind, usual) => JSON.stringify([[...(h?.[kind]?.off || usual || [])].sort(), h?.[kind]?.hand || 'm']);
// Which ready-made way is on, or '' for a mix of your own. Colors and the side your buttons are on belong to you, not to a preset, so they don't count.
export const current = (prefs, kind, usual = []) => Object.keys(PRESETS).find(id => { const p = patch(id, kind, {}); return KEYS.every(k => ['hud', 'hues', 'side', 'noGlow'].includes(k) || plain(k, p[k]) === plain(k, prefs[k])) && bits(p.hud, kind, usual) === bits(prefs.hud, kind, usual); }) || '';
// Back to how it came, on this kind of screen.
export const fresh = (prefs, kind) => ({ ...patch('usual', kind, prefs), hues: undefined, side: undefined });

// Six player colors that stay apart for every kind of color vision, in the same order as the usual ones.
const USUAL = ['#8f63cf', '#2f9c88', '#d3a03f', '#c5434f', '#cf7238', '#86a83f'], APART = ['#56b4e9', '#009e73', '#f0e442', '#d55e00', '#cc79a7', '#e8e4da'];
export const hue = (c, apart) => { const [from, to] = apart ? [USUAL, APART] : [APART, USUAL], i = from.indexOf(String(c).toLowerCase()); return i < 0 ? c : to[i]; };
export const swatches = apart => (apart ? APART : USUAL);
// Words this much bigger, buttons this much bigger, and how the camera changes what it has to take in: [the far side of the table, the width].
export const TEXT = { '': 1, l: 1.14, xl: 1.3 }, UI = { s: .88, '': 1, l: 1.2 }, CAM = { close: [.62, .94], '': [1, 1], wide: [1.12, 1.14] };
