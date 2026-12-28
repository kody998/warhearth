#!/usr/bin/env python3
"""Boils Commander Spellbook's open combo database (MIT licence, commanderspellbook.com) down to what a deck's power grade needs.

    python3 server/data/combos.py            fetches the newest data and writes shared/combos.json

Cards are known by the first 8 letters of their oracle id. Each combo is one row of numbers: strength * 16 + what it does, then its cards
(a card that has to be the commander is written as -1 - its number).
"""
import gzip, json, os, sys, urllib.request
URL, OUT = 'https://json.commanderspellbook.com/variants.json.gz', os.path.join(os.path.dirname(__file__), '..', '..', 'shared', 'combos.json')
# What a combo does, most decisive first.
DOES = [('wins', ('Win the game', 'loses the game', 'lose the game')), ('turns', ('Infinite turns',)), ('damage', ('nfinite damage', 'nfinite lifeloss', 'nfinite combat damage', 'nfinite poison')), ('lock', ('Lock', 'Exile all of your opponents')),
        ('mill', ('nfinite mill',)), ('attacks', ('Infinite combat', 'nfinite creature tokens with haste')), ('mana', ('mana',)), ('draw', ('nfinite card draw', 'Exile your library', 'raw your library')), ('tokens', ('tokens',)), ('life', ('nfinite lifegain',)), ('triggers', ('',))]
STRONG = {'R': 3, 'S': 3, 'O': 2, 'P': 2, 'C': 1, 'E': 0}  # the database's own labels: ruthless, spicy, oddball, powerful, core, exhibition

def main():
    raw = open(sys.argv[1], 'rb').read() if len(sys.argv) > 1 else urllib.request.urlopen(urllib.request.Request(URL, headers={'User-Agent': 'warhearth-tabletop/1.0'})).read()
    while raw[:2] == b'\x1f\x8b': raw = gzip.decompress(raw)
    data = json.loads(raw); del raw; rows, ids = {}, {}
    for v in data['variants']:
        n, tag, pop = len(v['uses']), v['bracketTag'], v.get('popularity') or 0
        if v['status'] != 'OK' or v['spoiler'] or not v['legalities'].get('commander') or v['requires'] or tag not in STRONG or n > 4: continue
        if n == 3 and tag in 'EC' and pop < 300 or n == 4 and (tag == 'E' or pop < 300): continue
        does = [p['feature']['name'] for p in v['produces']]; k = next(i for i, (_, w) in enumerate(DOES) if any(x in d for d in does for x in w))
        key = tuple(sorted((u['card']['oracleId'][:8], u['mustBeCommander']) for u in v['uses'])); row = STRONG[tag] * 16 + k
        if len(set(key)) == n: rows[key] = max(row, rows.get(key, -1))
    for key in rows:
        for c, _ in key: ids.setdefault(c, None)
    names = sorted(ids); at = {c: i for i, c in enumerate(names)}
    out = sorted([[r] + sorted([(-1 - at[c]) if boss else at[c] for c, boss in key]) for key, r in rows.items()], key=lambda r: (len(r), r[1:], r[0]))
    with open(OUT, 'w') as f: json.dump({'made': data['timestamp'][:10], 'does': [d for d, _ in DOES], 'cards': ''.join(names), 'rows': out}, f, separators=(',', ':'))
    print(len(out), 'combos,', len(names), 'cards,', os.path.getsize(OUT) // 1024, 'KB,', len(gzip.compress(open(OUT, 'rb').read())) // 1024, 'KB zipped')
main()
