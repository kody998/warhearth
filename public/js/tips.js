// A few short pointers for a first game, each shown once, at the moment it's useful. Doing the thing counts as having read it.
import { h, btn, icon } from './ui.js';
import { prefs, savePrefs } from './store.js';
export const HOW = touch => (touch ? [
  ['cards', 'Read your hand', 'Press and hold your hand, then slide across it. Each card comes up big.'], ['bolt', 'Play a card', 'Cards that glow green can be played. Tap one and choose Cast, or flick it up onto the table.'], ['sword', 'Attack', 'Drag one of your creatures onto an opponent’s side. To block, drag yours onto the attacker.'], ['eye', 'See another board', 'Swipe left or right across the table to sit in front of each player. Tapping their name works too.'], ['viewmid', 'Change your view', 'The table button at the top switches between a low seat, the normal view and straight over the table.'], ['search', 'Read any card', 'Press and hold a card on the table. Keep holding and slide to read its neighbors.'], ['full', 'Zoom and move', 'Pinch to zoom, and drag slowly to look around.']
] : [
  ['cards', 'Read a card', 'Point at any card and it grows.'], ['bolt', 'Play a card', 'Cards that glow green can be played. Click one twice, or drag it onto the table.'], ['sword', 'Attack', 'Drag one of your creatures onto an opponent. To block, drag yours onto the attacker.'], ['eye', 'See another board', 'Click a player’s name at the top, or press the left and right arrow keys.'], ['viewmid', 'Change your view', 'The table button at the top, or the V key, switches between a low seat, the normal view and straight over the table.'], ['full', 'Zoom and move', 'Scroll to zoom, drag to look around, and right-drag to turn.']
]);
const TEXT = { play: t => (t ? 'Cards that glow green can be played. Tap one, or flick it up onto the table.' : 'Cards that glow green can be played. Click one twice, or drag it onto the table.'), hold: () => 'Press and hold your hand, then slide across to read each card.', seats: t => (t ? 'Swipe left or right across the table to see each player’s board.' : 'Click a player’s name, or press the arrow keys, to see their board.'), fling: t => (t ? 'Drag one of your creatures onto an opponent’s side to attack them.' : 'Drag one of your creatures onto an opponent to attack them.'), view: () => 'Tap here to sit lower, or to look over the whole table.' };
export class Tips {
  constructor(touch) { this.touch = touch; this.el = h('div.tip', { role: 'status', hidden: true }); this.at = performance.now(); }
  seen(k) { return prefs.tips === 'off' || (prefs.tips || []).includes(k); }
  did(k) { if (!this.seen(k)) savePrefs({ tips: [...(prefs.tips || []), k] }); if (this.now === k) this.shut(); }
  shut() { this.now = null; this.el.hidden = true; this.at = performance.now(); }
  // `wish` lists what would be useful just now, best first.
  offer(wish, quiet) { if (this.now) { if (quiet || !wish.includes(this.now)) { this.now = null; this.el.hidden = true; } return; } const k = !quiet && performance.now() - this.at > 1500 && wish.find(x => !this.seen(x) && (x !== 'hold' || this.touch)); if (!k) return; this.now = k; this.el.dataset.k = k; this.el.replaceChildren(icon({ play: 'bolt', fling: 'sword', hold: 'cards', seats: 'eye', view: 'viewmid' }[k]), h('span', TEXT[k](this.touch)), btn('Got it', null, () => this.did(k), 'sm go')); this.el.hidden = false; }
}
