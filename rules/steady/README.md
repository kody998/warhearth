# Taking turns

Five classes of Forge, from the same commit as `engine.jar` and under the same license (GPL 3), with one thing added: they take turns.

While a game runs, the engine sends every player the news from more than one thread: the one that plays the game, and the one that handles somebody's click. Forge's own notes say this may only happen on the first. When both did it in the same millisecond, they tripped over each other's lists. Mostly that lost a click. Now and then it ended the thread that plays the game, and the table stood still for good. The more players, the more often.

- `GameEventForwarder`, `ProtocolGuiGame`, `DeltaSyncManager`: one thread at a time sends news to a player. Should an update fail all the same, the next one sends everything again instead of ending the game.
- `InputProxy`: a question that trips while it is being put together is asked again, and so is one whose answer trips halfway. Before, a payment that did so stayed locked, and the game with it.
- `Player`: when somebody lets the engine pay, it hands their seat to its own computer player for a moment. The list of who holds the seat can now be read while that happens.

Nothing here knows or changes a rule of Magic. `engine.jar` itself is Forge's, untouched: the game starts it with `steady.jar` in front (`server/rules/engine.js`), and without that file it runs exactly as before.

`build.sh` builds `../steady.jar` from `src/`.
