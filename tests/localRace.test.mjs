import assert from 'node:assert/strict';
import test from 'node:test';
import { bestScore, compareScores, dealRace, finishTurn, newRace } from '../src/utils/localRace.ts';

const cards = shorthand => shorthand.split(' ').map(card => ({
  rank: card.slice(0, -1), suit: { s: '♠', h: '♥', c: '♣', d: '♦' }[card.at(-1)],
}));
const fixtures = {
  board: cards('2c 5d 7h 9s Js'),
  hands: ['Ad As','Kd Ks','Qd Qs','Jd Jc','8h 10h'].map(cards),
};
const play = (race, picks = [], chips = 10) => finishTurn(race, race.raceNumber, race.phase, race.turn, picks, chips);
function finish(race) {
  while (!race.result) race = play(race);
  return race;
}

test('deal contains 15 real, unique cards', () => {
  const { hands, board } = dealRace();
  assert.deepEqual(hands.map(hand => hand.length), [2, 2, 2, 2, 2]);
  assert.equal(board.length, 5);
  const dealt = [...hands.flat(), ...board];
  assert.equal(new Set(dealt.map(card => card.rank + card.suit)).size, 15);
  assert.ok(dealt.every(card => card.rank !== '?'));
});

test('Player 3 can win and can bust, with all stacks reset for a new match', () => {
  let race = play(play(newRace(fixtures)));
  race = finish(play(race, [4], 10));
  assert.deepEqual(race.result.credits, [0, 0, 70]);
  assert.deepEqual(race.balances, [100, 100, 160]);
  race = play(play(newRace(fixtures)));
  race = play(race, [0], 100);
  assert.equal(race.balances[2], 0);
  race = finish(race);
  assert.deepEqual(race.balances, [100, 100, 0]);
  const next = newRace(fixtures, race);
  assert.deepEqual(next.balances, [100, 100, 100]);
  assert.equal(next.turn, 0);
  assert.equal(next.raceNumber, 1);
});

const rankings = [
  'As Jd 9c 7h 4c 3s 2d',
  'As Ad 9c 7h 4c 3s 2d',
  'As Ad 9c 9h 4c 3s 2d',
  'As Ad Ac 9h 4c 3s 2d',
  'As 2d 3c 4h 5c 9s 8d',
  'As Js 9s 7s 4s 3h 2d',
  'As Ad Ac 9h 9c 3s 2d',
  'As Ad Ac Ah 9c 3s 2d',
  '9s 8s 7s 6s 5s 3h 2d',
  'As Ks Qs Js 10s 3h 2d',
];
test('all hand categories, wheel and exact kicker order', () => {
  assert.deepEqual(rankings.map(fixture => bestScore(cards(fixture))[0]), [...Array(10).keys()]);
  assert.deepEqual(bestScore(cards(rankings[4])), [4, 5]);
  assert.ok(compareScores(bestScore(cards('As Ad Kc 9h 5c 3s 2d')), bestScore(cards('As Ad Qc 9h 5c 3s 2d'))) > 0);
  assert.deepEqual(bestScore(cards('As Ad Ah Kc Ks Kd 2d')), [6, 14, 13]);
});

test('three actions per stage; pre-flop Dark Horse payout; next race preserves stacks', () => {
  let race = newRace(fixtures);
  assert.deepEqual(race.balances, [100, 100, 100]);
  race = play(race, [4, 0], 10);
  assert.deepEqual([race.phase, race.turn, ...race.balances], [0, 1, 80, 100, 100]);
  const duplicate = finishTurn(race, 1, 0, 0, [4], 10);
  assert.equal(duplicate, race);
  race = play(race, [3], 15);
  assert.deepEqual([race.phase, race.turn], [0, 2]);
  race = play(race);
  assert.deepEqual([race.phase, race.turn], [1, 0]);
  race = finish(race);
  assert.deepEqual(race.result.winners, [4]);
  assert.deepEqual(race.result.credits, [70, 0, 0]);
  assert.deepEqual(race.balances, [150, 85, 100]);
  assert.equal(play(race, [4]), race);
  const next = newRace(dealRace(), race);
  assert.deepEqual([next.raceNumber, next.phase, next.turn, ...next.balances], [2, 0, 0, 150, 85, 100]);
  assert.deepEqual(next.tickets, []);
});

test('Player 1 starts every betting stage and every race', () => {
  let race = newRace(fixtures);
  for (let raceNumber = 1; raceNumber <= 3; raceNumber++) {
    assert.equal(race.raceNumber, raceNumber);
    for (let phase = 0; phase < 3; phase++) {
      assert.deepEqual([race.phase, race.turn], [phase, 0]);
      race = play(race);
      assert.deepEqual([race.phase, race.turn], [phase, 1]);
      assert.equal(finishTurn(race, raceNumber, phase, 0, [], 10), race);
      race = play(race);
      assert.deepEqual([race.phase, race.turn], [phase, 2]);
      assert.equal(race.result, undefined);
      race = play(race);
      assert.equal(race.phase, phase + 1);
    }
    assert.ok(race.result);
    race = newRace(fixtures, race);
  }
});

test('board plays for everyone; tied winners each pay their full fixed returns', () => {
  const boardOnly = { ...fixtures, board: cards('As Ks Qs Js 10s'), hands: ['Ad Ac','Kd Kc','Qd Qc','Jd Jc','8h 10h'].map(cards) };
  const race = finish(play(play(newRace(boardOnly), [0], 10), [4], 20));
  assert.deepEqual(race.result.winners, [0, 1, 2, 3, 4]);
  assert.deepEqual(race.result.credits, [30, 140, 0]);
  assert.deepEqual(race.balances, [120, 220, 100]);
});

test('shared backing pays each player independently and ignores losing wagers', () => {
  let race = newRace(fixtures);
  race = play(race, [4], 10);
  race = play(race, [4], 10);
  race = play(race, [0], 11);
  race = finish(race);
  assert.deepEqual(race.result.credits, [70, 70, 0]);
  assert.deepEqual(race.balances, [160, 160, 89]);
});

for (let hand = 0; hand < 5; hand++) {
  for (let phase = 0; phase < 3; phase++) {
    test(`Hand ${hand + 1} pays placement-stage odds for phase ${phase}`, () => {
      for (const seat of [0, 1, 2]) {
        for (const chips of [10, 11]) {
          const hands = [...fixtures.hands];
          [hands[hand], hands[4]] = [hands[4], hands[hand]];
          let race = newRace({ ...fixtures, hands });
          while (race.phase < phase) race = play(race);
          while (race.turn < seat) race = play(race);
          race = play(race, [hand], chips);
          assert.equal(race.tickets[0].phase, phase);
          race = finish(race);
          const expected = chips * (hand === 4 ? [7, 4, 2.5][phase] : [3, 2, 1.5][phase]);
          assert.deepEqual(race.result.winners, [hand]);
          assert.deepEqual(race.result.credits, [0, 1, 2].map(index => index === seat ? expected : 0));
          assert.deepEqual(race.balances, [0, 1, 2].map(index => index === seat ? 100 - chips + expected : 100));
          assert.deepEqual(newRace(fixtures, race).balances, race.balances);
        }
      }
    });
  }
}

test('winning bets accumulate across stages without paying for losing picks', () => {
  let race = play(newRace(fixtures), [4, 0], 10);
  race = play(race);
  race = play(race);
  race = play(race, [4], 15);
  race = play(race);
  race = play(race);
  race = play(race, [4], 20);
  assert.deepEqual(race.tickets.map(ticket => ticket.phase), [0, 0, 1, 2]);
  race = finish(race);
  assert.deepEqual(race.result.credits, [180, 0, 0]);
  assert.deepEqual(race.balances, [225, 100, 100]);
});

test('no payout when no winner is backed, handles all passes and rejects invalid bets', () => {
  const race = newRace(fixtures);
  for (const [picks, chips] of [[[0, 1], 100], [[4], 9], [[4], 10.5], [[5], 10], [[0, 0], 10]]) {
    assert.equal(play(race, picks, chips), race);
  }
  const passed = finish(race);
  assert.equal(passed.result.pot, 0);
  assert.deepEqual(passed.result.credits, [0, 0, 0]);
  assert.deepEqual(passed.balances, [100, 100, 100]);
  const lost = finish(play(race, [0], 15));
  assert.deepEqual(lost.result.credits, [0, 0, 0]);
  assert.deepEqual(lost.balances, [85, 100, 100]);
});

test('busted player can still pass; next match resets stacks', () => {
  const race = finish(play(play(newRace(fixtures), [4], 10), [0], 100));
  assert.deepEqual(race.balances, [160, 0, 100]);
  const next = newRace(dealRace(), race);
  assert.deepEqual([next.raceNumber, ...next.balances], [1, 100, 100, 100]);
});
