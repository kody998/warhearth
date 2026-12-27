# Red Ante

A two-player trading card game with poker betting. Each player brings a deck of twelve. Over four rounds you both play a card, turn over, and bet. Once a match you can play a card veiled, so your rival sees only what it cost. The most power at the end takes the pot, unless somebody folds.

"Red Ante" is a working title. The cards, rules text and art are original and share nothing with the Magic table in the rest of this repository.

**It runs on play chips.** Real payments aren't connected, and chips can never be cashed out. See "Before you charge anyone" and "Before real-money betting" below.

## Run it

On a Mac, double-click **Play Red Ante** in the folder above. Or:

```
cd ante
npm install
npm start
```

Open http://localhost:3100 in two browsers (one of them private) to play yourself, or choose Practice. The books are at `/house`. The server prints the key when it starts, unless you set your own.

Phones on the same Wi-Fi can join at the address it prints. That connection isn't encrypted, so it's fine at home, but the game needs https before you put it online, because people type passwords.

Settings: `PAYMENTS` (see below), `PORT`, `ANTE_DATA` (where the database lives), `HOUSE_KEY` (for the books), and `TRUST_PROXY=1` when a host such as Railway sits in front.

- `npm test` checks the rules, the money, accounts and the server.
- `npm run balance` plays thousands of bot matches and lists any card that wins too often. Run it after changing a card.

## How the house earns

| | Where it's set |
|---|---|
| 5% of every won pot. Nothing on ties or first-round folds. | `TABLE_FEE` in `server/house.js` |
| Packs, 300 chips for five cards | `PACK` in `shared/cards.js` |
| Card backs and tables, 600 to 12,000 chips | `shared/looks.js` |
| 5% of every card sold between players | `MARKET_FEE` in `server/house.js` |

These are all in chips. Money would come from selling chips, which is switched off. `PAYMENTS=test npm start` turns on a pretend checkout, where nobody is charged. Any other setting stops the server, because no payment company is connected. The prices in `server/orders.js` are placeholders.

The house never plays against anyone for chips, so it can't lose. The computer opponent is for practice only.

## How it's built

- `shared/engine.js` is the rules. `shared/cards.js` is every card. Both run on the server and in the browser.
- `server/ledger.js` is a double-entry ledger in SQLite. Every movement takes from one account exactly what it gives another, no purse can go below zero, and no match can be settled twice. If the server stops mid-match, both stakes go back when it restarts.
- `server/accounts.js` is sign-in. Everyone starts as a guest, and a name and password turn that into an account for any device. There's no email, so a recovery code, shown once, is the only way back in after a forgotten password.
- `server/schema.js` brings an older database up to date when the server starts.
- `server/pit.js` seats players, keeps the clock and settles. A player is only ever sent what they're allowed to know.
- `shared/fair.js` is the shuffle. The server commits to a secret, then the player's device adds its own number. After the match the browser repeats the shuffle and compares.
- `contracts/MatchEscrow.sol` holds two players' stakes in a token and pays out on a result the server signs. It isn't connected to the game yet, it hasn't been audited, and it refuses to be created on any network where money is real. Test it with `npm install && npm test` in `contracts/`.

## Before you charge anyone

Selling chips that can't be cashed out isn't treated like a casino in most places, but some US states have gone after games that do it.

1. A gaming lawyer's written advice on selling chips and random packs, and where you may do it.
2. Terms, a privacy notice, a refund rule, and an age check stronger than a tick box.
3. A payment company that accepts this kind of game, connected to `paid()` in `server/orders.js`, with refunds and disputed charges handled.
4. A daily spending limit, next to the loss limit that's already there.
5. A decision on packs. Bought cards make a deck stronger, and paid random packs have rules of their own in some countries. Card backs and tables have neither problem.

## Before real-money betting

Betting real money or crypto on this game is gambling in most places, and running it without a licence is a crime in many of them. On top of the list above:

1. The licence, and a lawyer's opinion on where it lets you operate.
2. A provider that checks every player's age and identity, and one that checks where they are.
3. Checks against sanctions lists and for money laundering, with records kept.
4. An outside audit of the contract, the shuffle and the ledger.
5. Something that catches two accounts working together, and one person playing both sides.
