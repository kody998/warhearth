// Things that change how you look at the table and nothing else. Prices are in chips. The pictures are in public/looks-art.js.
const L = (kind, id, name, price) => ({ kind, id, name, price });
export const LOOKS = [
  L('back', 'house', 'House Back', 0),
  L('back', 'strike', 'Strike Anywhere', 600),
  L('back', 'odds', 'Long Odds', 600),
  L('back', 'viper', 'Pit Viper', 1200),
  L('back', 'moons', 'Second Moon', 1200),
  L('back', 'paper', 'Wallflower', 1200),
  L('back', 'tell', 'The Tell', 2500),
  L('back', 'bones', 'Bone Orchard', 2500),
  L('back', 'money', 'Old Money', 9000),
  L('cloth', 'plain', 'House Table', 0),
  L('cloth', 'baize', 'Back Room', 900),
  L('cloth', 'diner', 'Diner Floor', 900),
  L('cloth', 'tide', 'Low Tide', 1800),
  L('cloth', 'ferry', 'Night Ferry', 1800),
  L('cloth', 'rug', 'Nan’s Rug', 3500),
  L('cloth', 'leaf', 'Gold Leaf', 12000),
];
export const LOOK = Object.fromEntries(LOOKS.map(l => [l.id, l]));
export const PLAIN = { back: 'house', cloth: 'plain' };
