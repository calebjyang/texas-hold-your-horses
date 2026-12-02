import assert from 'node:assert/strict';
import test from 'node:test';
import { finishTurn } from '../src/utils/localRace.ts';
import { DARK_HORSE, finishBeats, finishCue, PAID_BEAT, visibleLeaders } from '../src/utils/photoFinish.ts';
import { photoFinishDemo } from '../src/utils/photoFinishDemo.ts';

test('the playtest fixture moves from a visible flush to Dark Horse quads', () => {
  let race = photoFinishDemo();
  assert.equal(race.phase, 2);
  const dealt = [...race.board, ...race.hands.flat()];
  assert.equal(new Set(dealt.map(card => card.rank + card.suit)).size, 15);
  for (let i = 0; i < 2; i++) race = finishTurn(race, race.raceNumber, race.phase, race.turn, [], 10);
  const result = race.result;
  const leaders = visibleLeaders(result);
  assert.deepEqual(leaders, [0]);
  assert.match(finishCue(2, result, leaders, ''), /^Hand 1 leads with Flush/);
  assert.deepEqual(result.winners, [DARK_HORSE]);
  assert.equal(result.scores[DARK_HORSE][0], 7);
  assert.deepEqual(result.credits, [0, 20]);
});

test('provisional call preserves visible ties and does not announce a hidden winner', () => {
  const result = {
    scores: [[1, 14, 13], [1, 14, 13], [1, 14, 12], [0, 14], [7, 2, 3]],
    winners: [DARK_HORSE], credits: [0, 20], pot: 20, refunded: false,
  };
  const leaders = visibleLeaders(result);
  assert.deepEqual(leaders, [0, 1]);
  assert.match(finishCue(2, result, leaders, ''), /^2 visible hands tied/);
  for (let beat = 0; beat < 5; beat++) {
    assert.doesNotMatch(finishCue(beat, result, leaders, 'Dark Horse wins!'), /wins|Payouts/);
  }
  assert.equal(finishCue(5, result, leaders, 'Dark Horse wins!'), 'Dark Horse wins!');
  assert.match(finishCue(PAID_BEAT, result, leaders, 'Dark Horse wins!'), /Payouts posted/);
  assert.ok(finishBeats.every(({ at }, i) => !i || at > finishBeats[i - 1].at));
});
