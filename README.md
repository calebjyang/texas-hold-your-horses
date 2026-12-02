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

## Local three-player playtest

This branch is a same-screen, pass-and-play table with no account, network, or real money. If you received the offline bundle, unzip it and open **Play Texas Hold Your Horses.html** directly in Chrome. Otherwise use the dev server above or run `npm run build:offline` and open the HTML file in `build/`.

1. Pick who is Player 1, Player 2, and Player 3. All three players start with 100 play chips.
2. On your turn, pick one or more hands and lock a bet (minimum 10 chips per hand), or pass. All three act before each new board reveal, always in order: Player 1, Player 2, then Player 3.
3. After the turn betting, the river and Dark Horse reveal. The best five-card poker hand wins, and matching best hands tie.
4. Each bet keeps its placement-stage odds. Winning profit on Hands 1–4 is 2:1 pre-flop, 1:1 post-flop, and 0.5:1 post-turn; Dark Horse profit is triple those odds (6:1 / 3:1 / 1.5:1). The original winning stake is also returned: a 10-chip bet returns 30 / 20 / 15 chips on Hands 1–4, or 70 / 40 / 25 on Dark Horse. Half-chip profits are preserved without rounding; bets remain whole-chip amounts. Every tied winning hand pays in full, independently of other players' bets. Losing bets are lost, even if nobody backed a winner.
5. Deal another race with the same stacks. A match ends when anyone has fewer than 10 chips. The highest chip count wins, with equal highest counts tying. Starting a new match resets all three stacks. Refreshing the page also resets the match.

Fixed payouts use play chips supplied by the game, so the total chips in play can grow or shrink. Online rooms, timers, and chat are out of scope. See [the original design notes](src/guidelines/GAME_DESIGN.md) for the earlier networked concept.

Run `npm test` with Node 22.18+ for the local game logic tests.

### Preview a dramatic Photo Finish

With `npm run dev` running, open [the Photo Finish demo](http://localhost:3000/?photo-finish-demo). It starts at Final Furlong with two play-chip bets already in the pot. Pass once for each of the three players to watch a visible flush take the lead before the Dark Horse turns over quads. This fixed deal is available only in development; subsequent races use the normal shuffled deck. Use **Skip reveal** to jump to the payouts. The sequence also skips automatically when your system is set to reduce motion.
