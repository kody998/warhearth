#!/bin/bash
# Double-click to play. Phones on the same Wi-Fi can join.
cd "$(dirname "$0")" || exit 1
. server/setup.sh
(sleep 2; open "http://localhost:3000") &
npm run --silent start
