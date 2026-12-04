import { randomBytes } from 'node:crypto';
import { newRace, dealRace, lockPrediction, closeBetting, revealedHandTotals, visibleByPhase, MIN_BET, STARTING_STACK, scoreName } from '../src/utils/localRace.ts';

import { finishBeats, PAID_BEAT } from '../src/utils/photoFinish.ts';

const riverHold = finishBeats[3].at - finishBeats[1].at;
const showdownHold = finishBeats[PAID_BEAT].at - finishBeats[3].at;
const secondCardHold = finishBeats[PAID_BEAT].at - finishBeats[4].at;

const token = () => randomBytes(24).toString('hex');
const fail = message => { throw new Error(message); };

export function createRoom() {
  return { host: token(), seats: [], round: 0, stage: 'lobby', deadline: 0 };
}

function revealTotals(room, reason, at) {
  const race = room.race;
  room.race = closeBetting(race, race.raceNumber, race.phase, reason);
  room.stage = 'totals';
  room.deadline = at + 2500;
}

function openBetting(room, at) {
  const race = room.race;
  race.readySeats = race.balances.flatMap((chips, seat) => chips < MIN_BET ? [seat] : []);
  if (race.readySeats.length === room.seats.length) {
    revealTotals(room, 'all-ready', at);
  } else {
    room.stage = 'betting';
    room.deadline = at + 30000;
  }
}

// Use the scheduled transition time so delayed polls cannot extend betting.
export function advance(room, now) {
  while (room.deadline && now >= room.deadline) {
    if (room.stage === 'betting') {
      revealTotals(room, 'deadline', room.deadline);
    } else if (room.stage === 'totals' && !room.race.result) {
      openBetting(room, room.deadline);
    } else if (room.stage === 'totals') {
      room.stage = 'river';
      room.deadline += riverHold;
    } else if (room.stage === 'river') {
      room.stage = 'showdown';
      room.deadline += showdownHold;
    } else {
      room.stage = 'paid';
      room.deadline = 0;
    }
  }
}

export function act(room, action, data, credential, now = Date.now(), deal = dealRace) {
  advance(room, now);
  if (action === 'end') {
    if (credential !== room.host) fail('Only the host can end the game.');
    room.stage = 'ended';
    room.deadline = 0;
    return {};
  }
  if (room.stage === 'ended') fail('This game has ended.');
  if (action === 'join') {
    if (room.stage !== 'lobby' || room.seats.length >= 6) fail('This room is closed to new players.');
    const name = typeof data.name === 'string' && data.name.trim().slice(0, 24);
    if (!name) fail('Enter a name.');
    const seat = { name, token: token() };
    room.seats.push(seat);
    return { token: seat.token };
  }
  if (action === 'start') {
    if (credential !== room.host || !['lobby', 'paid'].includes(room.stage) || room.seats.length === 0 || data.round !== room.round) fail('Cannot start this deal.');
    room.race = newRace(deal(), room.race, room.seats.length);
    room.round++;
    openBetting(room, now);
    return {};
  }
  if (action !== 'lock' || room.stage !== 'betting' || (data.round !== room.round || data.phase !== room.race.phase)) fail('Betting is closed for this deal.');
  const seat = room.seats.findIndex(s => s.token === credential);
  if (seat < 0 || !Array.isArray(data.picks)) fail('Invalid betting slip.');
  const locked = lockPrediction(room.race, room.race.raceNumber, data.phase, seat, data.picks, data.chips);
  if (locked === room.race) fail('Bet already locked or invalid stake.');
  room.race = locked;
  if (locked.readySeats.length === room.seats.length) {
    revealTotals(room, 'all-ready', now);
  }
  return {};
}

export function snapshot(room, credential, now = Date.now()) {
  advance(room, now);
  if (room.stage === 'ended') return { stage: 'ended' };
  const seat = room.seats.findIndex(s => s.token === credential);
  const race = room.race;
  const phase = race ? race.phase - Number(room.stage === 'totals') : 0;
  const hands = race?.hands.slice(0, 4);
  if (room.stage === 'showdown' || room.stage === 'paid') {
    const firstCardOnly = room.stage === 'showdown' && now < room.deadline - secondCardHold;
    hands.push(race.hands[4].slice(0, firstCardOnly ? 1 : 2));
  }
  const paid = room.stage === 'paid';
  const result = race?.result;
  const publicStacks = room.seats.map((_, i) =>
    race ? race.balances[i] - (paid ? 0 : result?.credits[i] ?? 0) : STARTING_STACK);
  if (room.stage === 'betting') {
    for (const ticket of race.tickets) {
      if (ticket.phase === phase) publicStacks[ticket.seat] += ticket.chips;
    }
  }
  const standings = paid && room.seats.map((player, i) => {
    const staked = race.tickets.filter(t => t.seat === i).reduce((sum, t) => sum + t.chips, 0);
    return { name: player.name, chips: race.balances[i], net: result.credits[i] - staked };
  });
  return {
    stage: room.stage, round: room.round, phase, publicStacks, players: room.seats.map(s => s.name),
    seconds: Math.max(0, Math.ceil((room.deadline - now) / 1000)),
    ready: race?.readySeats.length ?? 0,
    hands, board: race?.board.slice(0, visibleByPhase[phase]) ?? [],
    totals: race && revealedHandTotals(race),
    finish: paid ? { winners: result.winners, score: scoreName(result.scores[result.winners[0]]), standings,
      matchOver: race.balances.some(chips => chips < MIN_BET) } : null,
    me: seat < 0 ? null : { name: room.seats[seat].name,
      chips: race ? race.balances[seat] - (paid ? 0 : result?.credits[seat] ?? 0) : 100,
      net: paid ? standings[seat].net : null,
      locked: race?.readySeats.includes(seat), bets: race?.tickets.filter(t => t.seat === seat && t.phase === phase) ?? [] },
  };
}
