# Shared by the two Play files. Gets everything the first game needs, once.
set -o pipefail
clear; echo; echo "  Shadow Wizard Money Gang"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  echo; echo "  Shadow Wizard Money Gang needs Node.js, a free one-time install. Opening the download page."
  echo "  Install it, then double-click this file again."; echo; open "https://nodejs.org/en/download"; exit 1
fi
if [ ! -d node_modules/ws ]; then echo "  Setting up (first time only)…"; npm install --omit=dev --no-fund --no-audit || exit 1; fi
# The rules engine runs on Java. This puts a private copy next to it and leaves the rest of the Mac alone.
if [ -f rules/engine.jar ] && [ ! -x rules/java/Contents/Home/bin/java ]; then
  echo "  Getting the rules engine ready (first time only, about 45 MB)…"
  case "$(uname -m)" in arm64) CHIP=aarch64;; *) CHIP=x64;; esac
  rm -rf rules/java rules/java.part; mkdir -p rules/java.part
  if curl -fL --progress-bar "https://api.adoptium.net/v3/binary/latest/21/ga/mac/$CHIP/jre/hotspot/normal/eclipse" | tar -xz -C rules/java.part --strip-components 1 && [ -x rules/java.part/Contents/Home/bin/java ]; then mv rules/java.part rules/java
  else rm -rf rules/java.part; echo "  That download didn't finish. You can still play, without the rules being enforced."; echo "  To try again, check the internet connection and double-click this file again."; fi
fi
