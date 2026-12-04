import type { Deal } from './localRace.ts';
import { finishTurn, newRace } from './localRace.ts';

export const upsetDeal: Deal = {
  board: [
    { rank: 'Q', suit: '♣' }, { rank: 'Q', suit: '♠' }, { rank: '2', suit: '♥' },
    { rank: '7', suit: '♥' }, { rank: 'Q', suit: '♥' },
  ],
  hands: [
    [{ rank: 'A', suit: '♥' }, { rank: '10', suit: '♥' }],
    [{ rank: 'K', suit: '♠' }, { rank: 'J', suit: '♣' }],
    [{ rank: '9', suit: '♦' }, { rank: '6', suit: '♣' }],
    [{ rank: '8', suit: '♣' }, { rank: '3', suit: '♠' }],
    [{ rank: 'Q', suit: '♦' }, { rank: '5', suit: '♣' }],
  ],
};

export function photoFinishDemo() {
  let race = newRace(upsetDeal);
  race = finishTurn(race, 1, 0, 0, [0], 10);
  race = finishTurn(race, 1, 0, 1, [4], 10);
  race = finishTurn(race, 1, 0, 2, [], 10);
  for (let seat = 0; seat < race.balances.length; seat++) {
    race = finishTurn(race, 1, 1, seat, [], 10);
  }
  return race;
}
