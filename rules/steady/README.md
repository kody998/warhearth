# Taking turns, and taking back

Eight classes of Forge, from the same commit as `engine.jar` and under the same license (GPL 3), with two things changed.

## Taking turns

While a game runs, the engine sends every player the news from more than one thread: the one that plays the game, and the one that handles somebody's click. Forge's own notes say this may only happen on the first. When both did it in the same millisecond, they tripped over each other's lists. Mostly that lost a click. Now and then it ended the thread that plays the game, and the table stood still for good. The more players, the more often.

- `GameEventForwarder`, `ProtocolGuiGame`, `DeltaSyncManager`: one thread at a time sends news to a player. Should an update fail all the same, the next one sends everything again instead of ending the game.
- `InputProxy`: a question that trips while it is being put together is asked again, and so is one whose answer trips halfway. Before, a payment that did so stayed locked, and the game with it.
- `Player`: when somebody lets the engine pay, it hands their seat to its own computer player for a moment. The list of who holds the seat can now be read while that happens.

## Taking back

To let somebody take a move back, the engine puts the whole game aside: every card and everything that's known about it. It did that before every single question, and with six people and full boards it spent most of its time on it.

- `PlayerControllerHuman`, `UndoManager`: it's done once somebody has answered, not when they're asked, and only if they did something. Letting a question go by costs nothing, unless it lets a spell or ability happen that they could take back.
- `GameMemento`: every spell remembers the battlefield from when it was cast, with the spells before it, and so on back to the first turn. Those pictures never change, so they aren't gone through any more. Before, every copy took longer the longer the game went on.

What can be taken back, and when, is the same as before, with one thing put right: a spell that was called off while paying for it used to leave a step that led nowhere, so taking back appeared to do nothing the first time.

Nothing here knows or changes a rule of Magic. `engine.jar` itself is Forge's, untouched: the game starts it with `steady.jar` in front (`server/rules/engine.js`), and without that file it runs exactly as before.

`build.sh` builds `../steady.jar` from `src/`.
