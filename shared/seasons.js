// Leagues: one for each power level, in the colors the power gems already have. A season lasts a calendar month.
export const LEAGUES = [
  { b: 2, id: 'emerald', name: 'Emerald', power: '1–4', color: '#8fe08a', about: 'Relaxed decks, most official ones among them' },
  { b: 3, id: 'sapphire', name: 'Sapphire', power: '5–6', color: '#8cc8ff', about: 'Tuned decks with a clear plan' },
  { b: 4, id: 'amethyst', name: 'Amethyst', power: '7–8', color: '#e0a2ff', about: 'Fast and strong, with few weak cards' },
  { b: 5, id: 'sunstone', name: 'Sunstone', power: '9–10', color: '#ffb14a', about: 'The strongest decks there are' },
];
export const leagueOf = b => LEAGUES.find(l => l.b === +b) || null;
export const boardOf = k => leagueOf(/^l([2-5])$/.exec(k || '')?.[1]); // 'l4' is the Amethyst standings
export const seasonOf = t => new Date(t).toISOString().slice(0, 7);
export const seasonName = (s, year) => new Date(s + '-15T12:00:00Z').toLocaleDateString('en-US', { month: 'long', ...(year && { year: 'numeric' }), timeZone: 'UTC' });
export const seasonEnds = s => { const [y, m] = s.split('-').map(Number); return Date.UTC(y, m, 1); };
export const monthsBetween = (a, b) => { const [y, m] = a.split('-').map(Number), [z, n] = b.split('-').map(Number); return (z - y) * 12 + n - m; };
// Everybody starts a new season with half of their points, so there's a lead to defend and one to catch up on.
export const carry = (p, months = 1) => Math.floor(p / 2 ** Math.min(40, Math.max(0, months)));
export const CUPS = 3, ENOUGH = 3; // the first three get a trophy, if they played at least three games

// ---- how many players somebody wants
export const WANTS = { any: [4, 3, 2], pod: [4, 3], duel: [2] };

// Strangers talk with these, like the signs people make across a table. Friends can write whatever they want.
export const SAYINGS = ['Hello!', 'Good luck, have fun', 'Nice play', 'Thanks', 'Give me a moment', 'Sorry about that', 'Want to team up?', 'Watch out for them', 'Oops', 'Wow', 'Good game', 'One more?'];
