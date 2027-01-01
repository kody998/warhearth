// What a sleeve is made of: a frame that goes all the way round the card, with real thickness. They're modelled in Blender (blender/frames.py) and drawn by public/js/frame3d.js.
// Anyone may use any of them, with any sleeve. Shared by the page, the server and the tests.
export const FRAMES = [
  { id: 'brass', name: 'Clockwork brass', say: 'Cogs turn in every corner', glow: '#ff5a4a', ring: '#e8a04a' },
  { id: 'oak', name: 'Living oak', say: 'Bark, ivy and mushrooms that glow', glow: '#59ffd0', ring: '#7fbf4a' },
  { id: 'tide', name: 'Sea rope', say: 'Wet rope, with arms round the corners', glow: '#8fe6ff', ring: '#39c6b4' },
  { id: 'bone', name: 'Old bones', say: 'Four skulls that look back', glow: '#5cffb0', ring: '#6dffb8' },
  { id: 'night', name: 'Night glass', say: 'Black glass, silver and the moon', glow: '#a9c4ff', ring: '#8f9dff' },
  { id: 'hoard', name: 'Dragon gold', say: 'Scales, gems and four claws', glow: '#ffb25a', ring: '#ff8a34' },
  { id: 'gilt', name: 'Museum gilt', say: 'A carved and gilded picture frame', glow: '#ffe6a8', ring: '#ffd36f' },
  { id: 'iron', name: 'Forged iron', say: 'Hammered by hand, riveted in steel', glow: '#ff9a5a', ring: '#c9ccd8' },
  { id: 'stone', name: 'Rune stone', say: 'Carved runes that light up', glow: '#7ecbff', ring: '#6ab8ff' },
  { id: 'hide', name: 'Saddle leather', say: 'Padded, stitched, with brass corners', glow: '#ffcf8a', ring: '#d89a5a' },
  { id: 'glass', name: 'Clear case', say: 'Hard and clear, with four screws', glow: '#e6f4ff', ring: '#cfe8ff' },
];
export const THICK = [[1, 'Thin'], [2, 'Thick'], [3, 'Extra thick']];
// The card back they're made for. A living painting gets a gilded frame.
const WITH = { clockwork: 'brass', grove: 'oak', kraken: 'tide', boneyard: 'bone', stars: 'night', dragon: 'hoard' };
const IDS = new Set(FRAMES.map(f => f.id)), SHAPE = /^(own|none|[a-z]{3,8})\.([123])$/;
export const frameNamed = id => FRAMES.find(f => f.id === id) || null;
// A choice is a frame and a thickness: 'brass.2'. 'own' is the one that goes with the sleeve, 'none' is just the sleeve. Nothing chosen is 'own.2'.
export const shellOk = v => { if (v === '') return true; const m = typeof v === 'string' && SHAPE.exec(v); return !!m && (m[1] === 'own' || m[1] === 'none' || IDS.has(m[1])); };
export const ownFrame = sleeve => { const m = /^(live|deep):([a-z]+)$/.exec(sleeve || ''); return !m ? '' : m[1] === 'live' ? 'gilt' : WITH[m[2]] || ''; };
// What's really round the card: { id, t }, or nothing for an ordinary thin sleeve.
export function frameOf(shell, sleeve) { const [k, t] = shellOk(shell) && shell ? shell.split('.') : ['own', 2], id = k === 'own' ? ownFrame(sleeve) : k === 'none' ? '' : k; return id ? { id, t: +t } : null; }
export const splitShell = v => { const [k, t] = (shellOk(v) && v || 'own.2').split('.'); return { k, t: +t }; };
