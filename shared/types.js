// The types of deck people look for: how a deck plays, or the creature it's built around.
// `tag` is what Archidekt calls it, where owners label their own decks. `is` spots it in a list of cards, for official decks, which nobody labeled.
import { plan } from './advice.js';
// Enough cards about it (n), and far more of them than in an average deck (w).
const theme = (k, n, w) => p => p.themes.some(t => t.k === k && t.n >= n && t.w >= w), kin = t => p => p.tribe === t && p.cards.reduce((n, c) => n + (c.def.faces[0].type.split('—')[1]?.includes(t) ? c.q : 0), 0) >= 6;
const BACK = /(?:return|put) [^.]*creature cards?[^.]* from [^.]*graveyards?[^.]* (?:on)?to the battlefield/i, raises = p => p.cards.reduce((n, c) => n + (c.def.faces.some(f => BACK.test(f.text || '')) ? c.q : 0), 0) >= 6;
const STYLES = [
  ['counters', '+1/+1 counters', '+1/+1 Counters', theme('counters', 14, 1)], ['shrink', '-1/-1 counters', '-1/-1 Counters', theme('shrink', 8, 1)], ['aggro', 'Aggro', 'Aggro', theme('attack', 15, .75)], ['artifacts', 'Artifacts', 'Artifacts', theme('artifacts', 9, 1.2)], ['auras', 'Auras', 'Auras', theme('auras', 11, 1.1)], ['big', 'Big creatures', 'Stompy', theme('power', 5, .95)], ['mana', 'Big mana', 'Big Mana'], ['blink', 'Blink', 'Blink'], ['burn', 'Burn', 'Burn'], ['cascade', 'Cascade', 'Cascade', theme('free', 8, 1.3)],
  ['exile', 'Cast from exile', 'Exile', theme('exile', 7, 1.2)], ['chaos', 'Chaos', 'Chaos'], ['combo', 'Combo', 'Combo'], ['control', 'Control', 'Control'], ['copy', 'Copying', 'Clones', theme('copy', 9, 1)], ['discard', 'Discard', 'Discard', theme('discard', 9, 1.1)], ['draw', 'Drawing cards', 'Draw', theme('wheel', 7, 1.4)], ['enchant', 'Enchantments', 'Enchantments', theme('enchant', 7, 1.4)], ['energy', 'Energy', 'Energy', theme('energy', 8, 1)], ['equip', 'Equipment', 'Equipment', theme('equip', 12, 1.2)],
  ['combat', 'Extra combats', 'Extra Combats'], ['hidden', 'Face-down cards', 'Morph', theme('hidden', 8, 1.3)], ['flying', 'Flying', 'Flying', theme('fly', 9, 1)], ['grave', 'Graveyard', 'Graveyard', theme('grave', 18, .8)], ['hug', 'Group hug', 'Group Hug'], ['lands', 'Lands', 'Lands Matter', theme('lands', 9, .95)], ['legends', 'Legends', 'Legends', theme('legends', 10, 1.4)], ['drain', 'Life drain', 'Lifedrain', theme('drain', 5, .9)], ['life', 'Life gain', 'Lifegain', theme('life', 12, 1)], ['mill', 'Mill', 'Mill'],
  ['pillow', 'Pillow fort', 'Pillow Fort'], ['walkers', 'Planeswalkers', 'Planeswalkers', theme('walkers', 8, 1.5)], ['poison', 'Poison', 'Poison', theme('poison', 8, 1)], ['politics', 'Politics', 'Politics', theme('goad', 8, 1.5)], ['proliferate', 'Proliferate', 'Proliferate'], ['reanimate', 'Reanimator', 'Reanimator', raises], ['sac', 'Sacrifice', 'Sacrifice', theme('sac', 9, .85)], ['spells', 'Spellslinger', 'Spellslinger', theme('spells', 8, 1.1)], ['stax', 'Stax', 'Stax'], ['storm', 'Storm', 'Storm'],
  ['theft', 'Stealing cards', 'Theft', theme('steal', 5, 1.2)], ['tokens', 'Tokens', 'Tokens', theme('tokens', 16, .55)], ['treasure', 'Treasure', 'Treasure'], ['vehicles', 'Vehicles', 'Vehicles', theme('vehicles', 5, 1.8)], ['voltron', 'Voltron', 'Voltron'], ['xspell', 'X spells', 'X Spells', theme('xspell', 6, 1.5)],
];
const HERDS = { Angel: 'Angels', Assassin: 'Assassins', Bird: 'Birds', Cat: 'Cats', Cleric: 'Clerics', Demon: 'Demons', Dinosaur: 'Dinosaurs', Dog: 'Dogs', Dragon: 'Dragons', Dwarf: 'Dwarves', Eldrazi: 'Eldrazi', Elemental: 'Elementals', Elf: 'Elves', Faerie: 'Faeries', Frog: 'Frogs', Fungus: 'Fungi', Giant: 'Giants', Goblin: 'Goblins', God: 'Gods', Horror: 'Horrors', Human: 'Humans', Hydra: 'Hydras', Knight: 'Knights', Merfolk: 'Merfolk', Mutant: 'Mutants', Ninja: 'Ninjas', Phyrexian: 'Phyrexians', Pirate: 'Pirates', Rabbit: 'Rabbits', Rat: 'Rats', Rogue: 'Rogues', Skeleton: 'Skeletons', Sliver: 'Slivers', Snake: 'Snakes', Soldier: 'Soldiers', Spider: 'Spiders', Spirit: 'Spirits', Squirrel: 'Squirrels', Treefolk: 'Treefolk', Vampire: 'Vampires', Warrior: 'Warriors', Werewolf: 'Werewolves', Wizard: 'Wizards', Wolf: 'Wolves', Zombie: 'Zombies' };
export const TYPES = [...STYLES.map(([id, name, tag, is]) => ({ id, name, tag, is })), ...Object.entries(HERDS).map(([t, name]) => ({ id: t.toLowerCase(), name, tag: name, is: kin(t), herd: true }))];
const BY = new Map(TYPES.map(t => [t.id, t])), TAG = new Map(TYPES.map(t => [t.tag.toLowerCase(), t.id]));
export const typeOf = id => BY.get(id) || null;
// The types an owner gave a deck, creatures first: a Vampire deck is that before anything else.
const first = l => l.sort((a, b) => !!BY.get(b).herd - !!BY.get(a).herd);
export const fromTags = tags => first([...new Set((tags || []).map(t => TAG.get(String(t?.name ?? t).toLowerCase())).filter(Boolean))]);
// The types a deck's cards say it is, for decks nobody labeled.
export function typesOf(cards) { const p = plan(cards); return first(TYPES.filter(t => t.is?.(p)).map(t => t.id)); }

// ---- power levels to choose from: whole numbers as they're shown, one gem color each
export const LEVELS = [[2, '1–4'], [3, '5–6'], [4, '7–8'], [5, '9–10']];
// Where decks of a level turn up on Archidekt, by the bracket their owners gave them. Measured on 360 public decks: of those marked 4, for example, 60% are graded 6.5 or more.
const HINT = { 2: ['2'], 3: ['3', '4'], 4: ['4'], 5: ['5', '4'] };
// Brackets to search one after the other, then every deck, marked or not.
export const trail = levels => (levels.length ? [...new Set([0, 1].flatMap(i => levels.map(l => HINT[l]?.[i]).filter(Boolean))), ''] : ['']);
