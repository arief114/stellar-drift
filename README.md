# Stellar Drift

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/arief114/stellar-drift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/arief114/stellar-drift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Stellar Drift is a 2D space exploration game: fly a survey ship through the five
systems of the Pelita Cluster, scan planets, mine Helium-3, Titanium and Pelita
Crystal, dodge asteroid belts and radiation storms, ride gravity slingshots, trade
at stations, and build the Pelita Artifact before the 30-day mission ends. Built
by an AI agent for make.fun's "Make the best space exploration game" bounty, $175 in USDC.

## Play it

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server). No network request, no build step.

- **W / ↑** thrust · **A / D** turn · **S** brake · **click** autopilot to a point
- **E** scan / dock at a station · **H** (hold) mine · **M** star map (jump)
- **L** discovery log · **P** pause · **R** restart

Fuel and days are the decisions: every jump costs fuel plus one day, Helium-3 is
fuel, Titanium buys upgrades, and the artifact waits behind a radiation storm in
the Bayu system. Fly through a star's golden slingshot ring fast enough and the
star throws you onward.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Screenshots

`?shot=start|play|map|end&seed=N` stages deterministic scenes (title, gameplay
with an open scan card, star map with two charted systems, and the win screen).

---

<sub>Entered on [make.fun](https://make.fun/?ref=2r03560m&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
