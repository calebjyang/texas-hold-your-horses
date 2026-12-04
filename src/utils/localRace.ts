import type { Card, Rank, Suit } from '../types/game';

export const phases = ['Out of the Gate', 'In the Running', 'Final Furlong', 'Photo Finish'] as const;
export const visibleByPhase = [0, 3, 4, 5];
export const handLabels = ['Hand 1', 'Hand 2', 'Hand 3', 'Hand 4', 'Dark Horse'];
export const MIN_BET = 10;
export const STARTING_STACK = 100;
export const PLAYER_COUNT = 3;
export const profitMultipliers = [2, 1, 0.5] as const;
const ranks: Exclude<Rank, '?'>[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const suits: Suit[] = ['♣', '♦', '♥', '♠'];
const categories = ['High Card', 'One Pair', 'Two Pair', 'Three of a Kind', 'Straight', 'Flush', 'Full House', 'Four of a Kind', 'Straight Flush', 'Royal Flush'];

export type Deal = { hands: Card[][]; board: Card[] };
type Ticket = { seat: number; hand: number; chips: number; phase: number };
export type Race = Deal & {
  raceNumber: number;
  phase: number;
  turn: number;
  readySeats: number[];
  balances: number[];
  tickets: Ticket[];
  result?: { winners: number[]; scores: number[][]; credits: number[]; pot: number };
};

export function dealRace(random = Math.random): Deal {
  const deck = suits.flatMap(suit => ranks.map(rank => ({ rank, suit })));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return { hands: handLabels.map((_, i) => deck.slice(2 * i, 2 * i + 2)), board: deck.slice(10, 15) };
}

export function compareScores(a: number[], b: number[]) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff) return diff;
  }
  return 0;
}

function scoreFive(cards: Card[]) {
  const values = cards.map(card => ranks.indexOf(card.rank as Exclude<Rank, '?'>) + 2).sort((a, b) => b - a);
  const unique = [...new Set(values)];
  const straight = unique.length === 5
    ? unique[0] - unique[4] === 4 ? unique[0] : unique.join(',') === '14,5,4,3,2' ? 5 : 0
    : 0;
  const flush = cards.every(card => card.suit === cards[0].suit);
  const groups = unique.map(value => [values.filter(v => v === value).length, value])
    .sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const [[count, high], [secondCount, second]] = groups;
  const remaining = groups.slice(1).map(group => group[1]);
  if (flush && straight) return straight === 14 ? [9] : [8, straight];
  if (count === 4) return [7, high, second];
  if (count === 3 && secondCount === 2) return [6, high, second];
  if (flush) return [5, ...values];
  if (straight) return [4, straight];
  if (count === 3) return [3, high, ...remaining];
  if (count === 2 && secondCount === 2) return [2, high, ...remaining];
  if (count === 2) return [1, high, ...remaining];
  return [0, ...values];
}

export function bestScore(cards: Card[]) {
  if (cards.length !== 7) throw new Error('Expected seven cards at the finish');
  let best: number[] = [];
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      const candidate = scoreFive(cards.filter((_, k) => k !== i && k !== j));
      if (compareScores(candidate, best) >= 0) best = candidate;
    }
  }
  return best;
}

export function scoreName([category, first, second]: number[]) {
  const rank = (value: number) => ranks[value - 2];
  const plural = (value: number) => `${rank(value)}s`;
  const detail = category === 9 ? '' : category === 6 ? `${plural(first)} over ${plural(second)}`
    : category === 2 ? `${plural(first)} & ${plural(second)}`
    : [1, 3, 7].includes(category) ? plural(first) : `${rank(first)} high`;
  return detail ? `${categories[category]} · ${detail}` : categories[category];
}

export function newRace(deal: Deal, previous?: Race, playerCount = previous?.balances.length ?? PLAYER_COUNT): Race {
  const carry = previous?.result && previous.balances.every(chips => chips >= MIN_BET);
  const raceNumber = carry ? previous.raceNumber + 1 : 1;
  return { ...deal, raceNumber, phase: 0, turn: 0, readySeats: [],
    balances: carry ? [...previous.balances] : Array(playerCount).fill(STARTING_STACK), tickets: [] };
}

function settle(race: Race): Race {
  const scores = race.hands.map(hand => bestScore([...hand, ...race.board]));
  const best = scores.reduce((a, b) => compareScores(a, b) >= 0 ? a : b);
  const winners = scores.flatMap((score, index) => compareScores(score, best) === 0 ? [index] : []);
  const pot = race.tickets.reduce((sum, ticket) => sum + ticket.chips, 0);
  const credits = race.balances.map(() => 0);
  const allHandsTie = winners.length === scores.length;
  for (const t of race.tickets) {
    if (allHandsTie) {
      credits[t.seat] += t.chips;
    } else if (winners.includes(t.hand)) {
      // Only profit is scaled by the betting stage; the winning stake is returned in full.
      const profit = (t.hand === 4 ? 3 : 1) * profitMultipliers[t.phase];
      credits[t.seat] += t.chips * (1 + profit);
    }
  }
  return {
    ...race, balances: race.balances.map((amount, seat) => amount + credits[seat]),
    result: { winners, scores, pot, credits },
  };
}

export function lockPrediction(race: Race, expectedRace: number, expectedPhase: number, seat: number, picks: number[], chips: number): Race {
  if (race.result || race.raceNumber !== expectedRace || race.phase !== expectedPhase) return race;
  if (!Number.isInteger(seat) || seat < 0 || seat >= race.balances.length || race.readySeats.includes(seat)) return race;
  if (picks.length && (!Number.isSafeInteger(chips) || chips < MIN_BET || chips * picks.length > race.balances[seat]
    || picks.length > 1 || picks.some(hand => !Number.isInteger(hand) || hand < 0 || hand >= race.hands.length))) return race;

  const tickets = [...race.tickets, ...picks.map(hand => ({ hand, seat, chips, phase: race.phase }))];
  const balances = [...race.balances];
  balances[seat] -= picks.length ? picks.length * chips : 0;
  return { ...race, balances, tickets, readySeats: [...race.readySeats, seat] };
}

export function closeBetting(race: Race, expectedRace: number, expectedPhase: number, reason: 'all-ready' | 'deadline'): Race {
  if (race.result || race.raceNumber !== expectedRace || race.phase !== expectedPhase) return race;
  if (reason === 'all-ready' && race.readySeats.length !== race.balances.length) return race;
  const next = { ...race, phase: race.phase + 1, readySeats: [], turn: 0 };
  return next.phase === 3 ? settle(next) : next;
}

export function revealedHandTotals(race: Race): number[] {
  const totals = race.hands.map(() => 0);
  for (const ticket of race.tickets) {
    if (ticket.phase < race.phase) totals[ticket.hand] += ticket.chips;
  }
  return totals;
}

export function finishTurn(race: Race, expectedRace: number, expectedPhase: number, expectedSeat: number, picks: number[], chips: number): Race {
  if (race.turn !== expectedSeat) return race;
  const locked = lockPrediction(race, expectedRace, expectedPhase, expectedSeat, picks, chips);
  if (locked === race) return race;
  if (locked.readySeats.length < locked.balances.length) return { ...locked, turn: expectedSeat + 1 };
  return closeBetting(locked, expectedRace, expectedPhase, 'all-ready');
}
