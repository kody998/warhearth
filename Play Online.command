#!/bin/bash
# Double-click to play. This gives your friends a link they can open anywhere.
cd "$(dirname "$0")" || exit 1
. server/setup.sh
(sleep 2; open "http://localhost:3000") &
npm run --silent online
