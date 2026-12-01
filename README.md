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

## What works today

- A browser-only table with sample players and four timed stages: **Out of the Gate**, **In the Running**, **Final Furlong**, and **Photo Finish**.
- Hand selection and play-chip bets, with betting locked at Photo Finish.
- An animated community-card board and a local chat and reactions UI.

The prototype does not support real multiplayer rooms, synchronized play, or networked chat. Full poker hand evaluation, the Dark Horse reveal, payouts, and skipping the first bet are unfinished. See the [game design notes](src/guidelines/GAME_DESIGN.md) for the intended rules.

Built with React, TypeScript, Vite, and Zustand.
