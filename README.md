# 🐎 Texas Hold Your Horses

A front-end card game prototype that mixes Texas Hold ’Em with horse-racing rounds. Pick which poker hand you think will win, place bets with play chips, and watch the community cards come out. One of the five hands is a mystery entry called the Dark Horse.

## Run locally

With Node.js and npm installed:

```sh
git clone https://github.com/calebjyang/texas-hold-your-horses.git
cd texas-hold-your-horses
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000), or use the URL Vite prints. Run `npm run build` to create the production build in `build/`.

## Local two-player playtest

This branch is a same-screen, pass-and-play table with no account, network, or real money. If you received the offline bundle, unzip it and open **Play Texas Hold Your Horses.html** directly in Chrome. Otherwise use the dev server above or run `npm run build:offline` and open the HTML file in `build/`.

1. Pick who is Player 1. Both players start with 100 play chips.
2. On your turn, pick one or more hands and lock a bet (minimum 10 chips per hand), or pass. Both act before each new board reveal; the opening seat alternates.
3. After the turn betting, the river and Dark Horse reveal. The best five-card poker hand wins, and matching best hands tie.
4. All wagers form one pot. Players share it in proportion to their stakes on any winning hand. Whole-chip rounding uses largest remainder (the opening seat gets the odd chip in a dead tie). If nobody backed a winner, all wagers are returned.
5. Deal another race with the same stacks. A match ends when someone has fewer than 10 chips, and starting a new match resets both stacks. Refreshing the page also resets the match.

The shared pot and no-winner refund are local playtest rules; online rooms, timers, and chat are out of scope. See [the original design notes](src/guidelines/GAME_DESIGN.md) for the earlier networked concept.

Run `npm test` with Node 22.18+ for the local game logic tests.

### Preview a dramatic Photo Finish

With `npm run dev` running, open [the Photo Finish demo](http://localhost:3000/?photo-finish-demo). It starts at Final Furlong with two play-chip bets already in the pot. Pass twice to watch a visible flush take the lead before the Dark Horse turns over quads. This fixed deal is available only in development; subsequent races use the normal shuffled deck. Use **Skip reveal** to jump to the payouts. The sequence also skips automatically when your system is set to reduce motion.
