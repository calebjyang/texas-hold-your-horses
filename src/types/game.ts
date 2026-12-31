// Game Types based on GAME_DESIGN.md specifications

export type Rank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A' | '?';
export type Suit = '♣' | '♦' | '♥' | '♠';

export interface Card {
  rank: Rank;
  suit: Suit;
}
