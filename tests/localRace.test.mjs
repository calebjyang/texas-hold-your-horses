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

test('two actions per stage; Dark Horse wins; pooled payout; next race preserves stacks', () => {
  let race = newRace(fixtures);
  race = play(race, [4, 0], 10);
  assert.deepEqual([race.phase, race.turn, ...race.balances], [0, 1, 80, 100]);
  const duplicate = finishTurn(race, 1, 0, 0, [4], 10);
  assert.equal(duplicate, race);
  race = play(race, [3], 15);
  assert.deepEqual([race.phase, race.turn], [1, 1]);
  race = finish(race);
  assert.deepEqual(race.result.winners, [4]);
  assert.deepEqual(race.result.credits, [35, 0]);
  assert.deepEqual(race.balances, [115, 85]);
  assert.equal(play(race, [4]), race);
  const next = newRace(dealRace(), race);
  assert.deepEqual([next.raceNumber, next.phase, next.turn, ...next.balances], [2, 0, 1, 115, 85]);
  assert.deepEqual(next.tickets, []);
});

test('board plays for everyone, equal hands tie; split pool proportionally', () => {
  const boardOnly = { ...fixtures, board: cards('As Ks Qs Js 10s'), hands: ['Ad Ac','Kd Kc','Qd Qc','Jd Jc','8h 10h'].map(cards) };
  const race = finish(play(play(newRace(boardOnly), [0], 10), [4], 20));
  assert.deepEqual(race.result.winners, [0, 1, 2, 3, 4]);
  assert.deepEqual(race.result.credits, [10, 20]);
});

test('shared backing splits odd chips and conserves total', () => {
  let race = newRace(fixtures);
  race = play(race, [4], 10);
  race = play(race, [4], 10);
  race = play(race, [0], 11);
  race = finish(race);
  assert.deepEqual(race.result.credits, [16, 15]);
  assert.equal(race.balances[0] + race.balances[1], 200);
});

test('refunds when no winner is backed, handles all passes and rejects invalid bets', () => {
  const race = newRace(fixtures);
  for (const [picks, chips] of [[[0, 1], 100], [[4], 9], [[4], 10.5], [[5], 10], [[0, 0], 10]]) {
    assert.equal(play(race, picks, chips), race);
  }
  assert.equal(finish(race).result.pot, 0);
  const refunded = finish(play(race, [0], 15));
  assert.equal(refunded.result.refunded, true);
  assert.deepEqual(refunded.balances, [100, 100]);
});

test('busted player can still pass; next match resets stacks', () => {
  const race = finish(play(play(newRace(fixtures), [4], 10), [0], 100));
  assert.deepEqual(race.balances, [200, 0]);
  const next = newRace(dealRace(), race);
  assert.deepEqual([next.raceNumber, ...next.balances], [1, 100, 100]);
});
