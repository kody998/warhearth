// The solid colors Dragon Shield makes card sleeves in, by finish (December 2026). The shades are measured from their own shop photos; the sleeves are drawn by this game (art.js).
// { finish: [its name, [[id, name, color, color inside, if it's another one]]] }
export const SHADES = {
  matte: ['Matte', [
    ['black', 'Black', '#090808'], ['jet', 'Jet', '#1b1a18'], ['silver', 'Silver', '#acadaf'], ['white', 'White', '#fdfcf9'], ['blood-red', 'Blood Red', '#922d3b'], ['ruby', 'Ruby', '#c4242a'], ['crimson', 'Crimson', '#c32831'], ['copper', 'Copper', '#a04b0f'], ['orange', 'Orange', '#f38622'], ['amber', 'Amber', '#f37f33'], ['gold', 'Gold', '#9e7917'], ['yellow', 'Yellow', '#fcd75c'], ['ivory', 'Ivory', '#fcf2d2'], ['forest-green', 'Forest Green', '#446d4b'], ['apple-green', 'Apple Green', '#0fa946'], ['emerald', 'Emerald', '#10793e'], ['green', 'Green', '#107a41'], ['aurora', 'Aurora', '#10ab8b'], ['mint', 'Mint', '#5bc5b9'], ['petrol', 'Petrol', '#107178'], ['amazonite', 'Amazonite', '#197896'], ['turquoise', 'Turquoise', '#10a5bd'], ['sapphire', 'Sapphire', '#1193d2'], ['midnight-blue', 'Midnight Blue', '#0b284b'], ['blue', 'Blue', '#11458c'], ['purple', 'Purple', '#583390'], ['amethyst', 'Amethyst', '#754f88'], ['magenta', 'Magenta', '#b80c67'], ['pink-sapphire', 'Pink Sapphire', '#bf2875'], ['pink-diamond', 'Pink Diamond', '#ec518d'], ['pink', 'Pink', '#f9b1ca']
  ]],
  dual: ['Dual matte', [
    ['black-gold', 'Black & Gold', '#2b2b29', '#b99a5c'], ['crypt', 'Crypt', '#a09b91', '#17161a'], ['justice', 'Justice', '#b3b3b3', '#17161a'], ['snow', 'Snow', '#fefefc', '#17161a'], ['crimson-silver', 'Crimson & Silver', '#ca303a', '#c4c6c8'], ['peach', 'Peach', '#f89695', '#17161a'], ['ember', 'Ember', '#e7531b', '#17161a'], ['truth', 'Truth', '#998963', '#17161a'], ['yellow-silver', 'Yellow & Silver', '#fce910', '#c4c6c8'], ['lightning', 'Lightning', '#f3e434', '#17161a'], ['valor', 'Valor', '#fef6d8', '#17161a'], ['gooseberry', 'Gooseberry', '#d1e7b6', '#17161a'], ['apple-green-silver', 'Apple Green & Silver', '#1cb050', '#c4c6c8'], ['might', 'Might', '#10724a', '#17161a'], ['eucalyptus', 'Eucalyptus', '#b6e2c7', '#17161a'], ['power', 'Power', '#16675b', '#17161a'], ['power-copper', 'Power & Copper', '#167e6f', '#a05f3a'], ['glacier', 'Glacier', '#14a7bb', '#17161a'], ['sky-blue-silver', 'Sky Blue & Silver', '#149dcb', '#c4c6c8'], ['cobalt-silver', 'Cobalt & Silver', '#176b9b', '#c4c6c8'], ['wisdom', 'Wisdom', '#135baa', '#17161a'], ['lagoon', 'Lagoon', '#6c9ec9', '#17161a'], ['soul-petrol', 'Soul & Petrol', '#533e76', '#10757b'], ['soul', 'Soul', '#59427a', '#17161a'], ['nebula-silver', 'Nebula & Silver', '#896db7', '#c4c6c8'], ['orchid', 'Orchid', '#dac1e1', '#17161a'], ['wraith', 'Wraith', '#953271', '#17161a'], ['blossom', 'Blossom', '#faddea', '#17161a'], ['pomegranate-gold', 'Pomegranate & Gold', '#9c425b', '#b99a5c'], ['fury', 'Fury', '#dc1649', '#17161a']
  ]],
  glare: ['Non-glare', [
    ['black', 'Black', '#181818'], ['blood-red', 'Blood Red', '#a74351'], ['forest-green', 'Forest Green', '#55815d'], ['blue', 'Blue', '#425b9d']
  ]],
  classic: ['Classic', [
    ['black', 'Black', '#131312'], ['white', 'White', '#fdfcf9'], ['crimson', 'Crimson', '#ca2f37'], ['copper', 'Copper', '#92521a'], ['green', 'Green', '#137d5f'], ['blue', 'Blue', '#144e7b']
  ]],
  clear: ['Clear', [['matte', 'Clear Matte', 'clear'], ['glare', 'Clear Non-glare', 'clear'], ['classic', 'Clear Classic', 'clear'], ['smoke', 'Smoke', 'smoke']]],
};
// 'ds:' and a finish and an id. Gives { id, name, finish, color, inside }, or nothing if there's no such sleeve.
const BY = new Map(Object.entries(SHADES).flatMap(([finish, [, l]]) => l.map(([id, name, color, inside]) => [`ds:${finish}-${id}`, { id: `ds:${finish}-${id}`, name, finish, color, inside }])));
export const shade = v => BY.get(v), shadesOf = finish => [...BY.values()].filter(s => s.finish === finish);
// The Magic cards they make art sleeves of, with official art of the same card: [name, artist, picture].
export const CARDART = [
  ['Commanders', [
    ['Edgar Markov', 'Betty Jiang', 'https://cards.scryfall.io/art_crop/front/0/8/089b6e6f-c178-4612-866f-da9cbc01b442.jpg?1783908040'],
    ['Giada, Font of Hope', 'Kai Carpenter', 'https://cards.scryfall.io/art_crop/front/8/a/8ae6fc26-cfad-4da8-98d9-49c27c24d293.jpg?1783909085'],
    ['Gishath, Sun’s Avatar', 'Zack Stella', 'https://cards.scryfall.io/art_crop/front/b/c/bc4a65de-23b5-48f0-b8b7-94608eaced3e.jpg?1783913733'],
    ['Lathril, Blade of the Elves', 'Ekaterina Burmak', 'https://cards.scryfall.io/art_crop/front/6/1/61f766b8-a92e-4353-b457-ac62fc470713.jpg?1783909017'],
    ['The Ur-Dragon', 'Justine Jones', 'https://cards.scryfall.io/art_crop/front/e/a/ea949741-af94-47ae-a577-2953c69ab71d.jpg?1783931620'],
    ['Wilhelt, the Rotcleaver', 'Chris Rallis', 'https://cards.scryfall.io/art_crop/front/2/1/21eaf326-5586-4ff2-9d86-df49a0a62cca.jpg?1783925369'],
  ]],
  ['Moxen', [
    ['Mox Pearl', 'Dan Frazier', 'https://cards.scryfall.io/art_crop/front/8/e/8ebe4be7-e12a-4596-a899-fbd5b152e879.jpg?1783948663'],
    ['Mox Sapphire', 'Dan Frazier', 'https://cards.scryfall.io/art_crop/front/8/2/82da0972-b17b-4600-9efd-e9430a0db04b.jpg?1783948662'],
    ['Mox Jet', 'Dan Frazier', 'https://cards.scryfall.io/art_crop/front/9/2/92bcd1ce-19b1-4d78-8b09-95242ca08d76.jpg?1783948663'],
    ['Mox Ruby', 'Dan Frazier', 'https://cards.scryfall.io/art_crop/front/8/9/8945585f-4773-493d-a0fe-d707db910b38.jpg?1783948662'],
    ['Mox Emerald', 'Dan Frazier', 'https://cards.scryfall.io/art_crop/front/b/0/b0e1427c-05cd-465b-be59-97ed6e39f7ba.jpg?1783948663'],
  ]],
  ['Fetch lands', [
    ['Arid Mesa', 'John Avon', 'https://cards.scryfall.io/art_crop/front/8/1/81ad48fa-9464-40bf-8bf5-af31a6a38fb3.jpg?1783930769'],
    ['Marsh Flats', 'Alayna Danner', 'https://cards.scryfall.io/art_crop/front/7/2/723a163e-97c1-4177-a067-873bebd9a87d.jpg?1783930771'],
    ['Misty Rainforest', 'Ryan Yee', 'https://cards.scryfall.io/art_crop/front/1/f/1f47bd65-b37c-4b7e-a271-8d67e0c90deb.jpg?1783938156'],
    ['Scalding Tarn', 'Adam Paquette', 'https://cards.scryfall.io/art_crop/front/9/f/9f10f026-eba0-4e33-b465-f3a852402718.jpg?1783930769'],
    ['Verdant Catacombs', 'Sam Burley', 'https://cards.scryfall.io/art_crop/front/3/9/397470c4-7f02-44ee-a18f-00bd950844d4.jpg?1783930769'],
  ]],
  ['Classics', [
    ['Birds of Paradise', 'Edward P. Beard, Jr.', 'https://cards.scryfall.io/art_crop/front/a/2/a2985857-fee5-42a6-9b5d-e157ada52a03.jpg?1783945438'],
    ['Counterspell', 'Mark Poole', 'https://cards.scryfall.io/art_crop/front/0/d/0df55e3f-14de-46ef-b6b1-616618724d9e.jpg?1783948707'],
    ['Lightning Bolt', 'Christopher Rush', 'https://cards.scryfall.io/art_crop/front/d/5/d573ef03-4730-45aa-93dd-e45ac1dbaf4a.jpg?1783948684'],
    ['Reanimate', 'Robert Bliss', 'https://cards.scryfall.io/art_crop/front/a/e/ae1ef31c-8ca5-444c-8f39-e1d1827318f5.jpg?1783946636'],
    ['Soul Warden', 'Randy Gallegos', 'https://cards.scryfall.io/art_crop/front/d/5/d5ee24ee-4d28-4634-bd43-90eff15c16dd.jpg?1783946528'],
  ]],
  ['Guilds', [
    ['Azorius Guildgate', 'Drew Baker', 'https://cards.scryfall.io/art_crop/front/9/8/984e37df-0734-493a-a958-f519a0c98580.jpg?1783940322'],
    ['Dimir Guildgate', 'Cliff Childs', 'https://cards.scryfall.io/art_crop/front/b/7/b7129bdf-de02-4ed2-b5de-f774b8a7d302.jpg?1783934104'],
    ['Rakdos Guildgate', 'Eytan Zana', 'https://cards.scryfall.io/art_crop/front/8/7/87c2b2fd-9cd9-49a9-8158-1c0506198393.jpg?1783936588'],
    ['Gruul Guildgate', 'Alexander Forssberg', 'https://cards.scryfall.io/art_crop/front/3/3/33d10573-1695-4a73-b92d-d478572b85ec.jpg?1783933616'],
    ['Selesnya Guildgate', 'Dimitar Marinski', 'https://cards.scryfall.io/art_crop/front/6/d/6d5ee7a5-937a-4c2b-af8c-6e5734677c53.jpg?1783934099'],
    ['Orzhov Guildgate', 'Cliff Childs', 'https://cards.scryfall.io/art_crop/front/c/b/cba5fb67-e161-4e89-be3e-c8021122ff19.jpg?1783933616'],
    ['Izzet Guildgate', 'Kirsten Zirngibl', 'https://cards.scryfall.io/art_crop/front/2/0/2055a83a-99c8-4808-90b9-1c2fdcda79b4.jpg?1783934101'],
    ['Golgari Guildgate', 'Eytan Zana', 'https://cards.scryfall.io/art_crop/front/8/6/86706d8e-de08-4778-94ba-ae75ed522472.jpg?1783934102'],
    ['Boros Guildgate', 'Titus Lunter', 'https://cards.scryfall.io/art_crop/front/c/5/c52ceefc-90d0-49d1-ae54-9a4eab819849.jpg?1783934105'],
    ['Simic Guildgate', 'Svetlin Velinov', 'https://cards.scryfall.io/art_crop/front/1/c/1ce3f6f2-c52c-4fb8-afa0-b1ea723bb4c6.jpg?1783940087'],
  ]],
];
