#!/usr/bin/env python3
"""How often each card is played in Commander, boiled down from Scryfall's open card list (its edhrec_rank field).

    python3 server/data/popular.py            fetches the newest list and writes shared/popular.json

Cards are known by the first 8 letters of their oracle id, most played first. A card that isn't in the list is rarer than all of them.
"""
import gzip, json, os, sys, urllib.request
HEAD, OUT, KEEP = {'User-Agent': 'warhearth-tabletop/1.0', 'Accept': 'application/json'}, os.path.join(os.path.dirname(__file__), '..', '..', 'shared', 'popular.json'), 24000
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=HEAD)).read()

def main():
    if len(sys.argv) > 1: raw, made = open(sys.argv[1], 'rb').read(), sys.argv[2] if len(sys.argv) > 2 else ''
    else: b = json.loads(get('https://api.scryfall.com/bulk-data/oracle-cards')); raw, made = get(b['jsonl_download_uri']), b['updated_at'][:10]
    while raw[:2] == b'\x1f\x8b': raw = gzip.decompress(raw)
    rows = []
    for line in raw.decode().splitlines():
        line = line.strip().rstrip(',')
        if not line.startswith('{'): continue
        c = json.loads(line); oid = c.get('oracle_id') or (c.get('card_faces') or [{}])[0].get('oracle_id')
        if c.get('edhrec_rank') and oid and c['legalities']['commander'] != 'not_legal' and not c['type_line'].startswith('Basic'): rows.append((c['edhrec_rank'], oid[:8]))
    rows.sort(); cards = ''.join(o for _, o in rows[:KEEP])
    with open(OUT, 'w') as f: json.dump({'made': made, 'cards': cards}, f, separators=(',', ':'))
    print(len(rows), 'ranked cards, kept', len(cards) // 8, '·', os.path.getsize(OUT) // 1024, 'KB,', len(gzip.compress(open(OUT, 'rb').read())) // 1024, 'KB zipped')
main()
