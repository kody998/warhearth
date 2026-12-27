# Red Ante

A two-player trading card game with poker betting. Each player brings a deck of twelve. Over four rounds you both play a card, turn over, and bet. Once a match you can play a card veiled, so your rival sees only what it cost. The most power at the end takes the pot, unless somebody folds.

"Red Ante" is a working title. The cards, rules text and art are original and share nothing with the Magic table in the rest of this repository.

**It runs on play chips.** There is no way to pay in or cash out, and there shouldn't be until the list under "Before real money" is done.

## Run it

```
cd ante
npm install
npm start
```

Open http://localhost:3100 in two browsers (one of them private) to play yourself, or choose Practice. The books are at `/house`. The server prints the key when it starts, unless you set your own.

Settings: `PORT`, `ANTE_DATA` (where the database lives), `HOUSE_KEY` (for the books), and `TRUST_PROXY=1` when a host such as Railway sits in front.

- `npm test` checks the rules, the money and the server.
- `npm run balance` plays thousands of bot matches and lists any card that wins too often. Run it after changing a card.

## How the house earns

| | Where it's set |
|---|---|
| 5% of every won pot. Nothing on ties or first-round folds. | `TABLE_FEE` in `server/house.js` |
| Packs, 300 chips for five cards | `PACK` in `shared/cards.js` |
| 5% of every card sold between players | `MARKET_FEE` in `server/house.js` |

The house never plays against anyone for chips, so it can't lose. The computer opponent is for practice only.

## How it's built

- `shared/engine.js` is the rules. `shared/cards.js` is every card. Both run on the server and in the browser.
- `server/ledger.js` is a double-entry ledger in SQLite. Every movement takes from one account exactly what it gives another, no purse can go below zero, and no match can be settled twice. If the server stops mid-match, both stakes go back when it restarts.
- `server/pit.js` seats players, keeps the clock and settles. A player is only ever sent what they're allowed to know.
- `shared/fair.js` is the shuffle. The server commits to a secret, then the player's device adds its own number. After the match the browser repeats the shuffle and compares.
- `contracts/MatchEscrow.sol` holds two players' stakes in a token and pays out on a result the server signs. It isn't connected to the game yet, it hasn't been audited, and it refuses to be created on any network where money is real. Test it with `npm install && npm test` in `contracts/`.

## Before real money

Betting real money or crypto on this game is gambling in most places, and running it without a licence is a crime in many of them. Before chips can be bought with, or turned into, anything of value:

1. A gaming lawyer's written opinion on where it may run, and the licence that needs.
2. A provider that checks every player's age and identity, and one that checks where they are.
3. Checks against sanctions lists and for money laundering, with records kept.
4. An outside audit of the contract, the shuffle and the ledger.
5. Proper accounts. Today an account is a key kept in one browser: lose it and it's gone.
6. Something that catches two accounts working together, and one person playing both sides.
7. A decision on packs. Bought cards make a deck stronger, and paid random packs have rules of their own in some countries.
