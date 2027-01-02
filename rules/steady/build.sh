#!/bin/sh
# Builds ../steady.jar from the sources beside this script. Needs a Java 21 JDK; the players' computers and the server don't.
set -e; cd "$(dirname "$0")"; out=$(mktemp -d)
javac --release 17 -nowarn -cp ../engine.jar -d "$out" $(find src -name '*.java')
cp README.md ../LICENSE "$out"; (cd "$out" && find . -exec touch -d '2027-01-01 00:00 UTC' {} + && jar --create --file steady.jar --no-manifest --date=2027-01-01T00:00:00Z README.md LICENSE forge)
mv "$out/steady.jar" ../steady.jar; rm -r "$out"; ls -l ../steady.jar
