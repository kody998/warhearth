# Slagline

A first-person military shooter that runs in a desktop browser. Two sides of six fight over Brennick Yard, a dead steelworks. Bots fill every other slot, so you can play alone.

## Play

```sh
cd game
npm install
npm run dev      # then open the address it prints
```

Use a desktop version of Chrome or Edge. WebGPU is used where it works and WebGL2 everywhere else. `npm run build` writes a static site to `dist/`; `npm run preview` serves it.

| | Keyboard and mouse | DualSense |
|---|---|---|
| Move, look | WASD, mouse | Left stick, right stick |
| Fire, aim | Left click, right click | R2, L2 |
| Sprint, slide | Left Shift, then C | L3, then ○ |
| Jump, climb | Space | ✕ |
| Reload | R | □ |
| Switch weapon | Q, wheel, 1, 2 | △ |
| Strike | V | R3 or R1 |
| Hold breath (scoped) | Left Shift | L3 or L1 |
| Scoreboard | Tab | Touchpad |

Everything can be rebound in Settings.

### Controller

Plug in or pair a DualSense and press any button. Vibration works in Chrome and Edge without setup. For adaptive triggers, open Settings, Controller, and choose **Connect DualSense**; the browser asks once for permission.

## Weapons

- **Harrow KR-6**: full-auto carbine, 1.6x prism sight, kills in four body hits up close.
- **Longcoat 762**: bolt-action sniper rifle, 5.5x scope. One hit to the chest or head. Bullets drop and take time to arrive.
- **Stave P-9**: sidearm, faster to draw than either rifle is to reload.

## How it is put together

- `src/sim`: the whole game as plain TypeScript with no rendering. It advances in fixed 120 Hz steps, takes one command per player per step and is deterministic for a given seed, so a server can run the same code.
- `src/client`: input, picture, sound, haptics and menus. It only reads the simulation and reacts to its events.
- `tools`: asset build (glTF with Meshopt and KTX2), the path-traced light bake, the sound and music builders.

```sh
npm test                 # simulation, bots, controller output, settings
npm run bake -- 144      # re-bake light after changing the map (samples per texel, about 13 minutes on 4 cores)
```

`tools/clip.cjs` records footage offline, one exact frame at a time, with its sound mixed separately. `tools/scout.ts` searches seeded matches for stretches worth recording.

`public/assets` holds everything the game needs. The raw downloads are not in the repository; `npm run assets:fetch` gets the ones that need no login.

## Credits

See [CREDITS.md](CREDITS.md) for the author, source and license of every third-party file.
