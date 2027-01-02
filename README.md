# Mana Mob

A 3D Commander table for up to six people, in the browser on any phone or Mac. Bring decks from the web, scan your own cards, pick a playmat, and play.

## Play from your Mac

1. Install Node.js once from https://nodejs.org (the LTS version, 22.13 or newer).
2. Double-click **Play Online**. After a moment it prints a link that friends anywhere can open. Keep that window open while you play.
3. Press **Start a table**, then **Invite** to show the QR code or copy the link.

The first time, macOS may refuse to open the file because it came from the internet. Open System Settings, then Privacy & Security, scroll down and choose **Open Anyway**. Or open Terminal, type `bash ` with a space, drag **Play Online** in, and press Return.

The first start also downloads a private copy of Java (about 45 MB) for the rules engine. It stays inside this folder.

**Play at Home** is the same without the public link: phones on your Wi-Fi join with the address it prints. Live camera scanning needs the secure link from Play Online; at home, use "Use a photo" in the scanner instead.

On an iPhone, open the link in Safari and choose Share, then Add to Home Screen, for a full-screen app.

Play Online uses Cloudflare's free quick tunnel, and downloads that tool the first time. The link is different each time you start it.

## A permanent link

The game can live on the internet, so nobody's Mac has to stay on. Railway is the simplest host for it:

1. Sign up at https://railway.com with your GitHub account.
2. Choose New Project, then Deploy from GitHub repo, and pick this repository. `railway.json` and the `Dockerfile` fill in every setting.
3. When it says the deploy succeeded, open the service's Settings, find Networking, and press **Generate Domain**. That address is your permanent link.

A new Railway account starts with a 30-day trial. After that, choose the Free plan on its Plans page, then press Redeploy. Free costs nothing, needs no card, and includes $5 of usage a month. It gives the game 512 MB of memory and one processor, which is enough for one enforced table at a time, up to six players, with little to spare. The Hobby plan, $5 a month, has room for seven enforced tables at once, and for bigger, longer games. After changing plans, press Redeploy (or push a commit) so the game sees the new memory. `/api/health` shows how many tables fit.

**Keep the rankings safe.** Accounts, ranks, wins and friends are saved in one database file on the server (`game.db`, with a copy made every day), and Railway starts every update with an empty disk unless you give it storage. In the project, right-click the empty background (or press ⌘K), choose **Volume**, pick the game's service, and type `/data` as the mount path. It costs a few cents a month. Without it, each player's device keeps a sealed copy of the rankings and hands it back after an update, which works as long as somebody who played recently comes back.

The server sleeps 5 to 10 minutes after everyone leaves and wakes on the next visit, which may show an error page for a few seconds first. An open table keeps it awake.

Tables are lost if the host restarts the server. Decks are safe, because they live on each player's device. Anyone with the link can open the game and start a table. `render.yaml` is included for Render, where the rules engine needs the paid Standard plan.

## Decks and cards

Real cards load from the internet as you play, with their full official artwork and text. Nothing is made up unless you make it.

- **Official decks** has every preconstructed Commander deck Wizards has released, about 180 of them, card for card. Six are on your deck page from the start.
- **Find a deck online** searches public Commander decks on Archidekt by commander or name. Every result shows its commander’s card; rest the mouse on it, or press and hold on a phone, to see it large.
- **Filter by type and power.** Pick a type, such as Tokens, Combo or Dragons, and one or more power levels. Online decks carry the types their owners gave them. Official decks get theirs from their cards (`shared/types.js`). Archidekt doesn't know this game's power grades, so the server grades decks as you search, a few dozen at a time, and remembers each grade for ten days or until the deck changes.
- **Paste or import** takes an Archidekt or Deckstats link, or a pasted list or exported file from Moxfield, MTGGoldfish, MTG Arena, MTGO, ManaBox and others. Moxfield and MTGGoldfish don't allow apps to read their links, so export from there and paste.
- **Every card** in the deck builder searches all of Scryfall.
- **Scan cards** reads the card's name with your camera and asks before adding it.
- **Make a custom card** lets you design your own, with your own picture.

**Two commanders.** When your commander can share the lead, **Add a partner** stands under it (or **Add a Background**, **Add a Doctor**, **Add a companion**, or the one card it's named for). It only offers cards that can really lead beside it, because the kinds of partner don't mix, and shows the colors your deck would have with both. A full deck then asks which card comes out.

**See the whole deck as cards.** A deck opens laid out in overlapping piles, sorted by type, cost, color or what each card does. Point at a card and it grows; on a phone, tap one and it slides out with buttons to read or swap it. **List** shows the same deck as plain rows. The buttons beside them make the cards bigger or smaller.

**Test it alone** opens a deck on the real table with only a practice dummy across from you. Draw a hand, mulligan, play your turns, attack the dummy, and press **Start over** for a new shuffle and hand as often as you like. A panel shows the chance that your next card is a land, a creature and so on. Beating the dummy tells you which turn you would have won. Nothing you do there counts toward rankings.

With an account your decks follow you to every device. Without one they live on the device you made them on, and **Send to another device** on the Decks page copies them across.

### What a deck costs

Every deck wears its price: yours, the official ones and the ones you find online. **Any price** keeps to the decks that fit your budget, and works together with the filters for type and power. Every list of decks can also be put in order, cheapest or most expensive first. Prices are optional: the **Prices** button switches them off everywhere, and so does *Settings → Game*.

Tap a deck's price to see it card by card. Choose the cheapest versions or the ones shown, only the cards you don't own yet, with or without basic lands, and leave out any card you like. **Buy on TCGplayer** opens a cart with exactly those cards, or copy the list for another shop. Press **Optimize** in TCGplayer's cart before paying, because every seller there charges their own shipping.

**Every card** shows what it sells for on its own page, in normal and in foil, with a line for the last month or three. So does every card you scan, and there you can also say which version you have, because the same card can be worth 30 dollars or 2,000. *My Cards* adds up what your collection is worth.

The past prices are read once from MTGJSON's price file (© 2018 – Present, Zach Halpern, MIT license; `server/history.js`), three months of them. After that each day's prices are added, up to 400 days, in `history.db` in the data folder.

Prices are TCGplayer's, taken once a day from Scryfall's open data (`server/prices.js`), without shipping or tax. They aren't shown when they are more than five days old. Buying happens on TCGplayer's own site. TCGplayer has not approved or endorsed this game.

### How strong is a deck?

Every deck shows a power grade from 1 to 10 and its official Commander bracket. Tap the grade in the deck builder to see why: which cards count, what makes the deck strong, what holds it back, and what to take out for a lower bracket. Swapping a card shows what it does to the grade first. When people sit down together, the table says how evenly their decks are matched.

### How the swap advice works

`shared/advice.js` ranks the cards in a deck from easiest to spare to hardest, using:

- **What others play.** The server counts the cards in up to 24 public Archidekt decks with the same commander, one per person, leaving out official decks nobody changed (`server/company.js`). It keeps the count for 45 days. The six featured commanders come with theirs.
- **How popular a card is in all of Commander**, from the rank in Scryfall’s open data (`shared/popular.json`, made by `server/data/popular.py`).
- **What the deck is about** (its creature type and themes), and which jobs are crowded or thin: lands, mana, card draw, removal, board wipes.
- **Cards to leave alone:** combo pieces, Game Changers and cards you added yourself.

Checked against 193 people who changed one of 21 official decks, without looking at the deck being checked: the first card it says to take out was really taken out 93% of the time, against 40% for a card picked at random. For commanders few people play it goes by the last three alone, and the first pick is right 81% of the time.

- **The bracket** follows the Commander Format Panel's rules from December 2026: Game Changers, fast mana, two-card combos, extra turns and cards that shut off lands. The list of Game Changers is looked up once a week. Bracket 1 is a choice about theme, so the game never gives it by itself.
- **The power** reads what every card does, checks more than 25,000 known combos, and deals the deck out 400 times to see how fast it starts. The weights were fitted to 449 public decks whose owners said which bracket they play in, plus the official decks. The bracket the game gives is the owner's own for about 7 in 10 of those decks, and within one of it for more than 9 in 10. That's agreement with what players say, not proof.
- **Computer players** can't get the most out of strong decks. When the rules engine played graded decks against each other, the higher grade won only about half of the games, and so did the higher bracket its owner had given it. So a grade says how strong a deck is in a person's hands, not how hard a computer player will be to beat.

The grading is in `shared/power.js`. `python3 server/data/combos.py` rebuilds the combo list from Commander Spellbook's open data.

## New to Magic?

**Learn by playing** on the first screen is a short game against one rival, with a guide who explains each step and points to what comes next. It covers lands and mana, casting, your commander, combat, triggers, counters and the stack, takes about ten minutes, and can be started from any part. **How to play**, there and in every game's menu, also has the rules in short, a searchable list of Magic words, and the controls.

## At the table

Mana Mob plays by the full Commander rules. The Forge rules engine runs every game: turns and steps, priority and the stack, combat, triggers, replacement effects, commander tax, the 21 commander damage rule, color identity and the free first mulligan. A deck that isn't legal is turned away with the reason.

- Cards you can play right now glow green. Tap one to read it, then press **Play** or **Cast**, or flick it up onto the table. On a Mac you can also drag it or double-click it.
- Press and hold your hand, then slide across: each card under your finger opens big enough to read.
- **End turn** goes green when you have nothing left to play and nobody left to send. The crystals by your life are your lands, lit while they can still make mana.
- **Pay** picks lands for you. Tap lands yourself first if you want to choose.
- When a card needs a target or a choice, a bar above your hand says so, and everything you can pick glows.
- The game stops to ask you whenever you could respond to something. The menu sets when it stops, and can make it stop every time.
- The strip along the top shows the step you are in: untap, upkeep, draw, main, combat, second main and end.
- Every spell, ability and trigger waits on **the stack**, listed with its text, and the top one resolves first.
- If a play isn't allowed, the game says why.
- **Tidy your screen**, in the menu, puts a frame around every part of the screen. Tap one to hide it or bring it back, pick one of three ready-made layouts, and choose how big the cards in your hand are. Phones start on the clean layout. Buttons you hide move into the menu.
- Before the first turn every deck is split, riffled, bridged and cut in front of its player. Tap to hurry it along. Whenever a card makes someone shuffle, the same thing happens over their mat, and the table waits for it.
- Everyone throws a twenty-sided die for the first turn, and the highest starts. Drag yours to shake it, flick to throw, or press **Roll it for me**. Cards that roll a d20 bring the tray back, and **Throw your d20** in the menu rolls one any time.
- Change any deck, official ones too: add a card and the game shows which card to take out, or tap the arrows on a card and it shows what to put in. The best pick is already chosen, with the reasons, and one button swaps them. An official deck stays as it is; the change is saved as your own copy. Undo, “what you’ve changed”, and basic lands to fill up are built in.
- **Voice chat** at any online table: tap the microphone to join, tap again to mute, hold it for each person’s volume. It works with a phone’s own mic and speaker or with a headset, over the same connection as the game, so there’s nothing to install or set up. Whoever is talking glows, and the music steps back. Only people at the table can hear, and nothing is recorded (`server/voice.js`, `public/js/voice.js`).
- A main menu you can play with while you wait: flip, stack and throw the gold coins, roll the dice, blow out the candles, ask the crystal ball, draw a card, tap the seal. The seal shows your commander, with the stones of your deck’s colours lit.
- **Six arenas.** The Vault, the Ember Forge, the Drowned Dome, the Bone Crypt, the Lantern Grove and the Dawn Court. The host picks one before the game, or **Somewhere new** for a different one every time, and can move the table in the middle of a game under **Settings**. The table itself is a second choice, so any of the six tables can stand in any of the six rooms. Each room has its own light, weather, background sound and three things on the table to play with: strike the anvil, spin the star globe, open the coffin, play a tune on the mushrooms, turn the hourglass and eleven more. When you touch one, everybody at the table sees it, and anyone can turn that off (`shared/arenas.js`, `public/js/arena.js`).
- **A big army is quick to send.** Creatures that are exactly alike are one group. Tap a group, choose how many, tap who they attack. **Split evenly** shares everybody out, a small number on each player's name shows what is coming at them, and nothing attacks until you press the one red button (`shared/army.js`).
- **Going infinite.** Do your combo once by hand, press **Repeat this** and say how many times. The game shows you the round it is about to repeat, and every round really happens, with the same rules as if you had played it: the others may let it run or look at each round, anyone can respond, and you can stop whenever you like. A combo that runs by itself can be sped up the same way. For a question that keeps coming back, there's **Always**. Huge numbers are written short, like 1.2M, and you can type a life total or counters (`server/rules/loops.js`, `server/rules/same.js`).
- When a card asks for a creature type or a card's name, there's a search and the likely answers come first, a page at a time.
- **Your Setup**, on the menu and beside Decks, Cards and Gallery: your playmat, sleeves, dice, photo and favorite arena in one place, next to a picture of your side of the table that changes as you pick.
- Forty dice to choose from, from Obsidian and Old Bone to Cathedral Glass and Void Rift, each with a tray to try it in: **Die** before the game, or **Settings**.
- Make your own dice. Pick one of fourteen materials and your own colors, a finish, one of five number styles, three number sizes, glowing or metal numbers and a trim, or start from any die in the list.
- Put pictures on a die: one across the whole die, the same one on every side, or a different one on each side you choose. Use your own pictures or any card's art. The whole table sees your die, and anyone can hide another player's pictures.
- On someone else's turn the camera goes round to their side, and every card they play is held up big, with what it's aimed at. The eye beside their name keeps you in your own seat instead. When something needs you, you're back at once.
- **Find a match.** Pick a deck and how many players you want, and the game finds people whose decks are about as strong as yours (`server/match.js`). Everyone says yes before it starts, you can play the computer while you wait, and that game ends without counting if a match turns up. In a match the table's settings are fixed, a burning rope keeps slow turns moving, chat is a list of ready-made phrases, and strangers' own pictures stay hidden. You can block anyone from their player card.
- **Leagues.** One for each power level: Emerald (1 to 4), Sapphire (5 and 6), Amethyst (7 and 8) and Sunstone (9 and 10). A game between real people counts for a league when every deck belongs to it. A season lasts a calendar month, the best three in each league win a trophy, and everyone starts the next one with half their points (`shared/seasons.js`).
- **Ranks.** Seven tiers, from Apprentice to Shadow Wizard, with two ranks each: one for games with at least two real people, one for games against the computer. Your rank against people moves only in games found under **Ranked**, or at a friends' table whose host turned ranking on, which asks first and is shown to everybody before they sit down. All other games with friends, and **Casual**, count for prizes and your record and leave every rank alone. Finished games against the computer move the computer rank, unless the host turns that off. Without an account your player is a key on your device, and **My record** shows how to take it along.
- **Accounts.** A nickname and a password, no email. Sign in on any phone or computer and your decks, cards, pictures, looks, rank and friends are there. Every nickname belongs to one person. A recovery code is the way back in if you forget your password. You can sign out other devices, or delete the account and everything in it. Playing without one works too; a guest's name is held for 30 days after the last visit.
- **Friends.** Find people by name or friend code, or send them your link. Or text them: type a phone number, or pick people from your contacts, and Messages opens with the invite written. The invite works for 30 days, and one tap on it makes you friends. Phone numbers never reach the server (`shared/phone.js`). You see who's around, join their table with one tap, or invite them to yours.
- **Two boards**, Real players and Computer, for everyone or just your friends, by points, wins or win rate. **My record** has your streaks, favorite commanders, last games, and how you do against each person.
- To attack, drag a creature onto the player it should hit, or press **Combat** or **Attack** and tap. In the free-form game you can also drag a creature onto an attacker to block it.
- **End turn** glows green when you have nothing left to play.
- When someone falls, their portrait shatters, their mat burns and a gravestone comes up. The last wizard standing has their commander crowned.
- **Take back** undoes your last move and tells the whole table. With the rules on it reaches back to the last time something was revealed, drawn or rolled, or an opponent acted.
- You sit at your own side of the table. Swipe across the table to go from seat to seat, or tap a playmat or a player, then **Back to my seat**. A panel sums up each board: cards in hand, lands untapped, creatures and power.
- The view button, or V on a keyboard, switches between **Seated** (low, with your cards in front of you), **Normal** and **Overhead**.
- The life counter in the middle opens life totals and commander damage.
- Hold a card on the table to read it. Drag to move around and pinch to zoom.
- Tap a computer player before the game to rename it and choose its deck: any official one, any of yours, or **Surprise me** for a different official deck every game. Names and decks are remembered on your device.
- Empty seats can be filled with computer opponents. The menu sets their speed: **Step by step** waits for you to press **Next** after each thing they do, then **Slow**, **Normal** and **Fast**. In a game with the rules on, each person has their own speed. Otherwise the host's counts for the table.
- **Hundreds of tokens** sit in one pile with a counter, such as ×250. Attack, block, tap or sacrifice as many of them as you like. A hundred identical triggers wait as one and can resolve together. A table without enforced rules holds up to 3,000 tokens.
- The table says what happens as it happens: who proliferates, which creature got counters, tokens, poison, extra turns, countered spells and more. An announcer calls out the main ones. Both can be turned off in the menu.
- **What happened so far** in the menu lists everything by turn, with the cards. After a busy round, **What did I miss?** offers the same thing.
- A card you've opened lists its Magic words. Tap one to see what it means.
- Before the game, pick a playmat: four of our own, 24 paintings, the art of any Magic card, or your own picture. Cards wear the original Magic back until you choose to sleeve them. **Each deck can have its own playmat, card back and dice**: choose **Just this deck** when you pick one, or open the deck and use **More**.
- **Your own pictures** work for playmats, card sleeves and your player photo. Tap your name on the first screen, or **Your look** in the game menu, then crop the picture by dragging and zooming. Everyone at the table sees them. Tap a player to hide theirs on your screen.
- **Gallery.** Share a playmat or card back you made, and use the ones other players shared, sorted by newest or most used. New pictures wait until the person who runs the game approves them. Anyone can report one, and three reports hide it until it has been looked at. You can take yours back at any time.
- **New sleeves go on in front of you.** Change your card back and the deck is sleeved on your own playmat, card by card, then held up. A tap skips it. Going back to the original peels them off again. If somebody lives on the sleeves, they wake up.
- **Eight sleeves have somebody living on them**, sculpted in Blender, on cards as thin as any other: a whale that leaps through a porthole, a dragon, a kraken, a skeleton king, a hydra, an angel’s wings, a treasure chest with teeth and a spellbook that reads you. They come out past the edges of the card, look at you, and do something when they’re tapped and when you attack, are hit, cast your commander or win. The whale is everybody’s from the first game, and its moon fills up as you play: half after three finished games and full after ten, won or lost. The others are earned by finishing games or by rank, and nothing is for sale. **Living sleeves** in the display settings decides whose you see move.
- **Tap a deck and its sleeves wake up.** Tap again for the next thing they do. Drawing, searching and the rest stand beside the deck, and **Sleeves** puts one in your hand: turn it, tilt it, wake it up.
- **Made to run smoothly on phones.** Effects and pictures are made ready before they're needed, and if a phone falls behind, the table gets slightly coarser instead of slower. Choose the graphics yourself under **Look** in the game menu.
- The menu has separate volume for music and effects, and can play your own music instead.

The host can turn off **Enforce the rules** in the lobby for a free-form table, where players move cards themselves, as with real cards. A referee still checks timing and mana and lists triggers, but you can overrule it. Use that for custom cards, and for the few cards the engine doesn't know, which are mostly joke cards. Every card in all 179 official decks is covered.

## Prizes

Winning gets you things: eight paintings that come alive and six worlds in 3D, each as a playmat, a card back and a die, 42 prizes in all. They move on the table, and everyone you play with sees them. Nothing is for sale and nothing is left to luck.

- **Most come with points.** A win against the computer is one point, a win against people is three, and your very first win already earns something.
- **Some are for something special:** three or five wins in a row, winning with five or twelve different commanders, wins against people, a high rank, or a top-three finish in a league month.
- **The worlds in 3D** come with your rank, whole, or piece by piece for the games you finish, won or lost. A clock that shows the real time, an old oak, a kraken, graves, the open sky and a dragon's hoard lie under the glass of the playmat. They wake on your turn and react to attacks, hits and your commander. The card backs are windows that look deeper as the card turns, and somebody lives in each die.
- **You can see them all**, and how far you are, behind the gift button on the first screen. A prize you've won is yours for good, on every device you sign in on.

## If you run the game

**Report a problem** is in the game menu, in the game's history and on every card's page. A report says what went wrong in the player's own words and adds the public side of the table: turn, life, what's on the battlefield and the last lines everybody could see. It never holds names, chat or hidden cards. The sender gets a number such as MM-7K2QF, and the report lands on the owner's desk.

**Owner's desk**, at the bottom of **Settings**, then **About**, opens with the owner's code. It shows shared pictures waiting for approval and pictures people reported, and it holds the TCGplayer affiliate link. While a link is saved there, every buy link in the game goes through it and says **Affiliate link** beside the button.

The code itself isn't in this repository, only a fingerprint of the one used on the original server. For your own server, choose a long random code of letters and numbers and set `OWNER_CODE_HASH` to its fingerprint:

```
node -e "console.log(require('crypto').createHash('sha256').update('owner:' + 'YOURCODE').digest('hex'))"
```

Write the code in capitals without spaces or dashes in that command. Two more settings are optional: `TCGPLAYER_AFFILIATE` (an affiliate link to start with) and `GALLERY_MB` (how much disk the gallery may use, 1,500 by default).

## For developers

`npm install`, `npm start` (port 3000), `npm test`, and `npm run test:rules`, which plays out exact situations with the real rules engine (put it in `rules/`, or point `RULES_HOME` at it; `PART=2/8` runs every eighth one, from the second). `npm run test:screen` plays the real page in a browser, at the size of a Mac and of three phones, and needs Playwright. The rules-free game engine in `shared/` runs both on the server and in the browser. `blender/` holds the Python scripts that build the table and props with Blender. `voice/` lists every spoken line. The recordings are already in `public/assets`, so the game itself needs no key. To record new lines, put `ELEVENLABS_API_KEY=...` in a file named `.env` (never committed) and run `npm run voices`; `npm run voices -- name` records one line again. A test fails if a line in the lesson has no recording. Settings: `PORT`, `DATA_DIR`, `PUBLIC_URL`, `RULES_MEMORY` (MB per game) and `RULES_TABLES` (enforced games at once).

Each enforced game is a separate Forge process that the server starts and talks to over a local socket (`server/rules/`). `rules/README.md` says where the engine comes from and how to rebuild it.

## Credits

Unofficial fan-made software, not approved or endorsed by Wizards of the Coast, who own Magic: The Gathering and its cards. Dragon Shield is a trademark of Arcane Tinmen, who have nothing to do with this game: the sleeves are drawn here to match their colors (`shared/shades.js`), and none of their pictures are used. Card data and pictures come from Scryfall, official deck lists from MTGJSON, combos from Commander Spellbook (MIT licence), and public deck search from Archidekt. The arenas, the table and everything on it were made for this project in Blender, along with a few stand-in cards used only when there is no internet connection.

The emblem, the lettering of the name, the wizards, four of the playmats and the printed sleeve were made for this game. The other playmats are museum paintings, cropped to shape, in the public domain or open access: The Cleveland Museum of Art, the National Gallery of Art in Washington, and The Met. The Wild Hunt of Odin by Peter Nicolai Arbo was photographed by Nasjonalmuseet and is shared under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The living prizes are the same kind of paintings, set in motion by a small program made for this game (`blender/living.py`, `public/js/living.js`). The credits in the game list every painting and painter.

The music was written for this game and is played by recorded instruments from the VSCO 2 Community Edition orchestra (CC0). Sound effects are mixed from CC0 recordings, including Kenney's casino and RPG sets. The dice and coins on the menu are real ones, cut knock by knock from CC0 recordings by wardoctor17, aunrea, SeanMPorio, vartian, nicoproson, Breviceps, florianreichelt, BeeProductive, janbezouska, seanhealey, The_Frisbee_of_Peace, Vrymaa, Gerent and kermite607 on Freesound, and Vehicle, syncopika and StarNinjas on OpenGameArt. The sounds of the arenas and of the things on their tables are CC0 recordings from Freesound by andrescompovigo, draftcraft, kgeshev, florianreichelt, Qvantor, Gammelsmurfen778, pillonoise, NahuelMartinez, qubodup, PanPiper5, oggraphics, danlucaz, bevibeldesign, Antimsounds, Anthousai, Wagna, loganzsound, Fission9, Nox_Sound, NickTayloe and dhallcomposer.

Rules by [Forge](https://github.com/Card-Forge/forge), a free rules engine made by its community (GPL-3, included in `rules/`: the engine itself unmodified, with a small add-on of ours in `rules/steady/` that keeps its threads out of each other's way and makes taking a move back cheaper). Uses three.js (MIT), Tesseract.js (Apache 2.0), and the Almendra, Eczar, Figtree, Gelasio and Grenze typefaces (OFL). The dungeon master who announces the game and teaches the lesson is a computer voice designed for this game with ElevenLabs.
