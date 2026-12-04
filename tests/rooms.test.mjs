import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, snapshot, act } from '../server/rooms.mjs';

for (const timeout of [false, true]) {
  test('room reveals totals before flop on ' + (timeout ? 'deadline' : 'all ready'), () => {
    const room = createRoom();
    const a = act(room, 'join', {name:'First'}, '', 0).token;
    const b = act(room, 'join', {name:'Second'}, '', 0).token;
    assert.deepEqual(snapshot(room, room.host, 0).publicStacks, [100,100]);
    const start = {round:0};
    assert.throws(() => act(room, 'start', start, a, 0));
    act(room, 'start', start, room.host, 0);
    const slip = {round:1, phase:0, picks:[4], chips:20};
    act(room, 'lock', slip, b, 100);
    assert.throws(() => act(room, 'lock', slip, b, 200));
    const publicView = snapshot(room, room.host, 500);
    assert.deepEqual(publicView.publicStacks, [100,100]);
    assert.equal(publicView.ready, 1);
    assert.deepEqual(publicView.totals, [0,0,0,0,0]);
    assert.equal(publicView.me, null);
    assert.equal(publicView.hands.length, 4);
    assert.deepEqual(snapshot(room, a, 500).me.bets, []);
    const close = timeout ? 30000 : 1500;
    if (timeout) assert.throws(() => act(room, 'lock', slip, a, close));
    else act(room, 'lock', {...slip, picks:[]}, a, close);
    const closed = snapshot(room, a, close);
    assert.deepEqual(closed.publicStacks, [100,80]);
    assert.equal(closed.stage, 'totals');
    assert.equal(closed.me.chips, 100);
    assert.deepEqual(closed.totals, [0,0,0,0,20]);
    assert.deepEqual(closed.board, []);
    assert.deepEqual(snapshot(room, b, close+2500).board, room.race.board.slice(0,3));
    assert.throws(() => act(room, 'start', {round:1}, room.host, close+3000));
    assert.throws(() => act(room, 'lock', slip, b, close+3100));
  });
}

test('three betting phases, staggered showdown, and identical payout results for every screen', () => {
  const room = createRoom();
  const seats = ['Amy','Ben'].map(name => act(room, 'join', {name}, '', 0).token);
  act(room, 'start', {round:0}, room.host, 0);
  const cards = text => text.split(' ').map(c => ({rank:c.slice(0,-1), suit:c.at(-1)}));
  room.race.board = cards('2♣ 5♦ 7♥ 9♠ J♠');
  room.race.hands = ['A♦ A♠','K♦ K♠','Q♦ Q♠','J♦ J♣','8♥ 10♥'].map(cards);
  const slips = [[[0,10],[4,20]], [[4,10],[1,10]], [[0,10],[4,11]]];
  for (const [phase, pair] of slips.entries()) {
    const at = phase*2600;
    const previous = snapshot(room, room.host, at).totals;
    pair.forEach(([hand,chips], i) => {
      act(room, 'lock', {round:1,phase,picks:[hand],chips}, seats[i], at);
      if (i === 0) assert.deepEqual(snapshot(room, seats[1], at).totals, previous);
    });
    assert.equal(snapshot(room, room.host, at).stage, 'totals');
  }
  for (const [time, stage, board, hands] of [[5200,'totals',4,4],[7700,'river',5,4],[9759,'river',5,4],[9760,'showdown',5,5],[11029,'showdown',5,5],[11030,'showdown',5,5]]) {
    const view = snapshot(room,seats[1],time);
    assert.equal(view.stage,stage);
    assert.equal(view.board.length,board);
    assert.equal(view.hands.length,hands);
    if (stage === 'showdown') {
      assert.deepEqual(view.hands[4], room.race.hands[4].slice(0, time < 11030 ? 1 : 2));
      assert.deepEqual(snapshot(room, room.host, time).hands, view.hands);
    }
    assert.deepEqual(view.publicStacks,[70,59]);
    assert.equal(view.me.chips,59);
    assert.equal(view.finish,null);
  }
  const host = snapshot(room,room.host,12800);
  assert.deepEqual(host.publicStacks,[110,226.5]);
  assert.deepEqual(host.finish.winners,[4]);
  assert.deepEqual(host.finish.standings.map(s=>s.chips),[110,226.5]);
  seats.forEach((seat,i) => {
    const phone = snapshot(room,seat,12800);
    assert.deepEqual(phone.finish,host.finish);
    assert.equal(phone.me.net,[10,126.5][i]);
  });
  act(room,'start',{round:1},room.host,13000);
  assert.deepEqual(room.race.balances,[110,226.5]);
  assert.equal(snapshot(room,room.host,120000).stage,'paid');
});

test('only the host can end a room, stopping timers and subsequent actions', () => {
  const room = createRoom();
  const player = act(room,'join',{name:'Amy'},'',0).token;
  act(room,'join',{name:'Ben'},'',0);
  act(room,'start',{round:0},room.host,0);
  assert.throws(() => act(room,'end',{},player,100), /Only the host/);
  act(room,'end',{},room.host,200);
  act(room,'end',{},room.host,201);
  assert.deepEqual(snapshot(room,player,120000), {stage:'ended'});
  for (const action of ['join','start','lock']) {
    assert.throws(() => act(room,action,{},room.host,120000), /ended/);
  }
});

test('short stacks are ready automatically and all-in seats never hold up a reveal', () => {
  const room = createRoom();
  const seats = ['A','B'].map(name => act(room,'join',{name},'',0).token);
  act(room,'start',{round:0},room.host,0);
  function bet(seat, phase, chips, at) {
    act(room,'lock',{round:1, phase, picks:[0], chips},seats[seat],at);
  }
  bet(0,0,91,10);
  bet(1,0,90,20);
  const short = snapshot(room,seats[0],2520);
  assert.equal(short.ready,1);
  assert.equal(short.me.locked,true);
  assert.deepEqual(short.me.bets,[]);
  assert.equal(short.me.chips,9);
  assert.equal(snapshot(room,seats[1],2520).me.locked,false);
  bet(1,1,10,2600);
  assert.equal(snapshot(room,seats[0],2600).stage,'totals');
  const turn = snapshot(room,seats[0],5100);
  assert.equal(turn.stage,'totals');
  assert.equal(turn.board.length,4);
  assert.equal(turn.me.chips,9);
  assert.equal(snapshot(room,seats[0],7600).stage,'river');
});

test('one seated player can finish a race and carry their stack into the next deal', () => {
  const room = createRoom();
  assert.throws(() => act(room, 'start', {round:0}, room.host, 0));
  const seat = act(room, 'join', {name:'Solo'}, '', 0).token;
  act(room, 'start', {round:0}, room.host, 0);
  for (let phase = 0; phase < 3; phase++) {
    const time = phase * 2600;
    act(room, 'lock', {round:1, phase, picks:phase ? [] : [0], chips:10}, seat, time);
    assert.equal(snapshot(room, seat, time).stage, 'totals');
  }
  const result = snapshot(room, seat, 15000);
  assert.equal(result.stage, 'paid');
  assert.equal(result.finish.standings.length, 1);
  assert.equal(result.me.chips, 100 + result.me.net);
  act(room, 'start', {round:1}, room.host, 15100);
  assert.equal(snapshot(room, seat, 15100).me.chips, result.me.chips);
});
