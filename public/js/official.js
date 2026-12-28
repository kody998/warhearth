// The official Commander decks everyone can play straight away: 100 cards each, commander included. They ship with the game.
import { api, OFFLINE } from './api.js';
import { markOfficial } from './power.js';
let now = null;
export const starters = () => (now ||= (async () => {
  try { const decks = OFFLINE ? await (await fetch('assets/starters.json')).json() : await api.starters(); decks.forEach(d => markOfficial(d.cards)); return { decks }; }
  catch { now = null; return { decks: [], note: 'The decks couldn’t load. Check your connection to the game, then open this page again.' }; }
})());
