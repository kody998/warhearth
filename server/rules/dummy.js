// The dummy's deck, for trying out a deck alone under the full rules: a red commander, and ninety-nine red cards with no land to cast them. It has
// something to aim at and a turn that passes, and its side of the table stays empty.
const bare = (name, type, cost, text, pt) => ({ id: 'dummy-' + name.toLowerCase().replace(/[^a-z]+/g, '-'), name, layout: 'normal', ci: ['R'], colors: ['R'], kw: [], faces: [{ name, type, cost, text, ...pt, colors: ['R'] }] });
const LEAD = bare('Lathliss, Dragon Queen', 'Legendary Creature — Dragon', '{4}{R}{R}', 'Flying', { p: '6', t: '6' }), CARD = bare('Dragon\'s Approach', 'Sorcery', '{2}{R}', '');
export async function idle(find) {
  const got = await Promise.race([Promise.resolve().then(() => find([{ name: LEAD.name }, { name: CARD.name }])).catch(() => null), new Promise(r => setTimeout(r, 1500, null).unref?.())]), [a, b] = Array.isArray(got) ? got : [], def = (x, y) => (x?.name === y.name && x.faces?.length ? x : y);
  return { name: 'Dummy', size: 100, cards: [{ q: 1, commander: true, def: def(a, LEAD) }, { q: 99, def: def(b, CARD) }], tokens: [] };
}
