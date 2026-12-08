[![make.fun competition](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/afgcdfhvcfghvc-hub/makefun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/afgcdfhvcfghvc-hub/makefun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

# Harbor Lights Derby — 7v7 night soccer: 14 players, 2 formations, 90-minute match, golden-goal extra time, wind & stamina

An entry for the make.fun competition **Make the best soccer game**
(`best-soccer-game-20261207-1600`): a complete, original 2D canvas soccer game
that plays offline in a desktop browser from the static files under `game/`.

## The game

A floodlit harbor derby: **Harbor Lights FC** (cyan) vs **Dockside United**
(amber), 7v7 on a full marked pitch with two goals, goalkeepers, a scoreboard
and a 90-minute clock that runs to full time. A draw at 90:00 goes to
golden-goal extra time — the next goal wins.

Real numbers, all true of the game:

- **14 players** on the pitch (7 per side, goalkeeper included)
- **2 formations** (1 GK + 2 DF + 3 MF + 1 FW each)
- **90-minute match** clock, accelerated to about 4 real minutes
- **15 minutes** of golden-goal extra time if drawn
- **2 harbor winds** (shown in the HUD, shifting at half time) that bend the ball
- **6 synthesized sounds** (kick, bounce, whistle, crowd cheer, goal horn, UI click)
- **420 crowd fans** in the stands who jump when a goal goes in
- **7 controls**: move, pass, shoot, sprint, tackle, pause, mute

## How it plays

- **Move** — WASD / arrow keys. You control the Harbor Lights player nearest
  the ball (yellow ring, `YOU` tag); control switches automatically.
- **Pass** — `X`, or left-click to pass toward the mouse.
- **Shoot** — `Space`, or right-click.
- **Sprint** — hold `Shift`; it drains the stamina ring around your player.
- **Tackle** — `C` near the ball carrier (62% win chance, mistimed tackles let
  the carrier burst past).
- **Pause** — `P`. **Mute** — `M`.

Teammates hold their formation and offer passing lanes; opponents press in
pairs, mark, and shoot when close; goalkeepers track the ball along the line.
The ball has friction, lift on struck shots, post bounces, and the harbor
wind pushes it. Corners, goal kicks and throw-ins restart play; goals trigger
a celebration, crowd cheer and kick-off. The full-time screen shows the
result, shots, passes, tackles and possession, with a restart option.

## Files

- `game/index.html` — the page (loads `./src/main.js`, nothing else)
- `game/src/config.js` — constants, teams, formations, tuning
- `game/src/audio.js` — WebAudio sound bank (6 synthesized sounds)
- `game/src/input.js` — keyboard + mouse
- `game/src/physics.js` — ball motion, wind, posts, goals, restarts
- `game/src/ai.js` — players, formations, pressing, goalkeepers
- `game/src/match.js` — state machine, clock, goals, stats
- `game/src/render.js` — pitch, stands, crowd, HUD, screens
- `game/src/main.js` — boot, game loop, screenshot seeds (`?shot=`)
- `main.ts` — the hand-in program (copies `game/` + `screenshots/`, writes `dossier.json`)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## Play it

```sh
node serve.ts          # serves game/ at http://localhost:8080
```

Then open the page in desktop Chrome. No network requests, no build step.

## Screenshots

`screenshots/` holds 4 real renders of the game's own code, taken in
headless Chromium via `shoot.mjs` (URL seeds in `game/src/main.js`):

1. `01-match.jpg` — live match mid-play (the cover)
2. `02-title.jpg` — title screen
3. `03-goal.jpg` — goal celebration
4. `04-fulltime.jpg` — full-time result screen
