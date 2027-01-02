# The rules engine

This folder holds [Forge](https://github.com/Card-Forge/forge), an open-source Magic rules engine, licensed under the GNU GPL version 3 (see `LICENSE`). The game runs it as a separate program. `engine.jar` is Forge's own, unchanged. `steady.jar` goes in front of it: eight of its classes, made to take turns when several things happen in the same instant, and to put the game aside for taking a move back only when it's needed. No rule is touched by it, and its source is in `steady/`.

- `engine.jar` is Forge's web interface module (`forge-gui-web`), built from commit `9a6467e9bc2bc3fc3924d0d9d2bef631f8d950a6`. The full source for that exact version is at https://github.com/Card-Forge/forge/tree/9a6467e9bc2bc3fc3924d0d9d2bef631f8d950a6
- `res/` is Forge's own data folder from the same commit, with the parts this game doesn't use left out: pictures, sounds, puzzles and other languages. Its card scripts are packed into `cardsfolder.zip`, a format Forge reads directly.
- `cards.txt` and `aliases.txt` are lists made from those scripts, so the lobby can tell you early about a card the engine doesn't know.
- `java/` appears on a Mac after the first start. It is Eclipse Temurin's Java runtime.

To rebuild `engine.jar`, check out that commit and run `mvn -pl forge-gui-web -am package -DskipTests` with Java 21, then copy the jar with dependencies from `forge-gui-web/target`.
