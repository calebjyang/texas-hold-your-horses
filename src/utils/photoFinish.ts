import type { Race } from './localRace.ts';
import { compareScores, handLabels, scoreName } from './localRace.ts';

export const finishBeats = [
  { at: 0, cue: 'Waiting for the river…' },
  { at: 320, cue: 'The river lands.' },
  { at: 1050, cue: '' },
  { at: 2380, cue: 'The Dark Horse turns its first card…' },
  { at: 3650, cue: 'And the second…' },
  { at: 4680, cue: '' },
  { at: 5420, cue: '' },
] as const;

export const WINNER_BEAT = 5;
export const PAID_BEAT = finishBeats.length - 1;
export const DARK_HORSE = handLabels.length - 1;

export function isDarkHorseWinner(winners?: readonly number[]) {
  return winners?.length === 1 && winners[0] === DARK_HORSE;
}

export function visibleLeaders(result: Pick<NonNullable<Race['result']>, 'scores'>) {
  const visible = result.scores.slice(0, DARK_HORSE);
  const best = visible.reduce((a, b) => compareScores(a, b) >= 0 ? a : b);
  return visible.flatMap((score, index) => compareScores(score, best) === 0 ? [index] : []);
}

export function finishCue(beat: number, result: NonNullable<Race['result']>, leaders: number[], call: string) {
  if (beat === 2) {
    const score = scoreName(result.scores[leaders[0]]);
    return leaders.length === 1
      ? `${handLabels[leaders[0]]} leads with ${score}. The Dark Horse is still hidden.`
      : `${leaders.length} visible hands tied at ${score}. The Dark Horse is still hidden.`;
  }
  if (beat === WINNER_BEAT) return call;
  if (beat === PAID_BEAT) return `${call} ${!result.pot ? 'No bets this race.' : !result.credits.some(credit => credit > 0) ? 'Nobody backed a winner. No chips paid out.' : 'Payouts posted.'}`;
  return finishBeats[beat].cue;
}
