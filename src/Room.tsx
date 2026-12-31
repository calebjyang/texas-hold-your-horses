import React, { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { RaceCard, RevealCard } from './App';
import { bestScore, handLabels, MIN_BET, phases, profitMultipliers, scoreName } from './utils/localRace';
import { DARK_HORSE, visibleLeaders } from './utils/photoFinish';
import type { Card } from './types/game';
import VictoryGallop from './components/VictoryGallop';
import './room.css';
import './host.css';

type View = {
  stage: 'lobby' | 'betting' | 'totals' | 'river' | 'showdown' | 'paid'; phase: number; round: number; players: string[]; publicStacks: number[];
  seconds: number; ready: number; hands?: Card[][]; board: Card[]; totals?: number[];
  finish: null | { winners: number[]; score: string; matchOver: boolean; standings: {name: string; chips: number; net: number}[] };
  me: null | { name: string; chips: number; net: number | null; locked: boolean; bets: { hand: number; chips: number }[] };
};
const params = new URLSearchParams(location.search);
const host = params.has('host');
const code = params.get(host ? 'host' : 'join') || '';
const key = 'horses-room-' + (host ? 'host-' : 'seat-') + code;

async function request(path: string, data?: object) {
  const response = await fetch('/api/rooms' + path, {
    method: data ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (sessionStorage.getItem(key) || '') },
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Room request failed.');
  return result;
}

function formatNet(net: number) {
  return net > 0 ? 'Won ' + net : net < 0 ? 'Lost ' + Math.abs(net) : 'Even';
}

function RaceNet({ net, delay }: { net: number; delay: number }) {
  const [amount, setAmount] = useState(0);
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    function animate() {
      cancelAnimationFrame(frame);
      if (motion.matches || net === 0) {
        setAmount(net);
        return;
      }
      const start = performance.now() + delay;
      function tick(now: number) {
        const progress = Math.min(1, Math.max(0, (now - start) / 1100));
        const magnitude = Math.floor(Math.abs(net) * (1 - (1 - progress) ** 2));
        setAmount(progress === 1 ? net : Math.sign(net) * magnitude);
        if (progress < 1) frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    }
    animate();
    motion.addEventListener('change', animate);
    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener('change', animate);
    };
  }, [net, delay]);

  const sign = net > 0 ? '+' : '−';
  return <span className="chip-net" data-result={net > 0 ? 'gain' : net < 0 ? 'loss' : 'even'}>
    <span className="sr-only">{formatNet(net)} this race</span>
    <span aria-hidden="true">{net === 0 ? 'Even' : sign + Math.abs(amount).toLocaleString()}</span>
  </span>;
}

function PayoutRecap({ standings }: { standings: NonNullable<View['finish']>['standings'] }) {
  return <section className="room-recap" aria-label="Net chips this race">
    <h2>Race payouts</h2>
    <ul>{standings.map(({name, net}, seat) => {
      const delay = 650 + seat * 650;
      return <li key={seat} style={{animationDelay: delay + 'ms'}}>
        <strong>{name}</strong>
        <RaceNet net={net} delay={delay}/>
      </li>;
    })}</ul>
  </section>;
}

function Scoreboard({ view }: { view: View }) {
  const stacks = view.publicStacks;
  const top = Math.max(0, ...stacks);
  const seats = view.players.map((name, seat) => ({ name, seat, chips: stacks[seat] }))
    .sort((a, b) => b.chips - a.chips || a.seat - b.seat);
  const soleLeader = seats[0]?.chips !== seats[1]?.chips;
  return <aside className="room-scores" aria-label="Player chip standings">
    <h2>Chip standings</h2>
    {seats.length === 0 && <small>Waiting for players</small>}
    <ol>{seats.map(({name, seat, chips}, position) => {
      const rank = seats.findIndex(player => player.chips === chips) + 1;
      return <li key={seat} className={rank === 1 ? 'chip-leader' : ''}>
        <span className="chip-rank">#{rank}</span>
        <strong className="chip-player"><span className="chip-name">{name}</span>{rank === 1 && soleLeader && <span className="chip-crown" aria-label="Chip leader" role="img">👑</span>}
          {view.finish && <RaceNet key={view.round} net={view.finish.standings[seat].net} delay={600 + position * 170}/>}</strong>
        <span className="chip-track" aria-hidden="true"><span style={{width: (top ? chips / top * 100 : 0) + '%'}}/></span>
        <b>{chips.toLocaleString()} <small>chips</small></b>
      </li>;
    })}</ol>
  </aside>;
}

function RoomBoard({ board, round, showSlots = false }: Pick<View, 'board' | 'round'> & { showSlots?: boolean }) {
  if (board.length === 0 && !showSlots) return null;
  const cards = showSlots ? Array.from({ length: 5 }, (_, index) => board[index]) : board;
  return <div className="room-board" role="group" aria-label="Community cards">
    {cards.map((card, index) => (
      <span key={round + '-' + index} className={card ? (index === 4 ? 'race-river' : 'race-dealt') : undefined}
        style={{ animationDelay: card && index < 3 ? (index * 150) + 'ms' : undefined }}>
        <RaceCard card={card}/>
      </span>
    ))}
  </div>;
}

function RoomPair({ cards, dark }: { cards?: Card[]; dark: boolean }) {
  return <span className="room-pair">{[0, 1].map(index => dark
    ? <RevealCard key={index} card={cards?.[index]} shown={Boolean(cards?.[index])}/>
    : <RaceCard key={index} card={cards?.[index]}/>
  )}</span>;
}

function profitOdds(phase: number, handIndex: number) {
  return profitMultipliers[phase] * (handIndex === DARK_HORSE ? 3 : 1);
}

type BetSlipProps = {
  view: View;
  stack: number;
  hand: number | null;
  stake: number;
  busy: boolean;
  notice: string;
  onHand: (hand: number) => void;
  onStake: (stake: number) => void;
  onLock: (picks: number[], chips: number) => void;
};

function RoomBetSlip({ view, stack, hand, stake, busy, notice, onHand, onStake, onLock }: BetSlipProps) {
  const maxStake = Math.floor(stack);
  return <main className="room room-bet-slip">
    <header className="room-bet-header">
      <div>
        <div className="room-bet-phase">
          <span>{phases[view.phase]}</span>
          <span className="room-bet-ready">{view.ready} of {view.players.length} ready</span>
          <span className="room-bet-timer">{view.seconds}s left</span>
        </div>
        <h1>Choose one hand</h1>
      </div>
      {view.board.length > 0 && <div className="room-bet-board">
        <span aria-hidden="true">Board</span>
        <RoomBoard board={view.board} round={view.round}/>
      </div>}
    </header>
    <div className="room-bet-body">
      <fieldset className="room-choices">
        <legend className="sr-only">Hand choices</legend>
        {handLabels.map((label, index) => {
          const dark = index === DARK_HORSE;
          return <label className="room-choice" data-dark={dark} key={label}>
            <RoomPair cards={view.hands?.[index]} dark={dark}/>
            <span className="room-choice-details">
              <strong>{label}</strong>
              <small>{profitOdds(view.phase, index)}:1 profit</small>
              {view.phase > 0 && <small>{view.totals?.[index] ?? 0} backed</small>}
            </span>
            <input type="radio" name="backed-hand" checked={hand === index} onChange={() => onHand(index)}/>
          </label>;
        })}
      </fieldset>
      <section className="room-wager" aria-label="Betting ticket">
        <div className="room-wager-heading">
          <label htmlFor="stake">Your stake <strong>{stake.toLocaleString()}</strong></label>
          <span>{stack.toLocaleString()} chips available</span>
        </div>
        <input id="stake" type="range" min={MIN_BET} max={maxStake} step={1} value={stake}
          disabled={maxStake === MIN_BET} aria-valuetext={stake + ' chips'}
          onChange={event => onStake(event.currentTarget.valueAsNumber)}/>
        <div className="room-presets" role="group" aria-label="Stake presets">
          {[MIN_BET, 25, 50].filter(amount => amount < maxStake).map(amount => (
            <button type="button" key={amount} aria-pressed={stake === amount} onClick={() => onStake(amount)}>{amount}</button>
          ))}
          <button type="button" aria-pressed={stake === maxStake} onClick={() => onStake(maxStake)}>Max</button>
        </div>
        <div className="room-lock">
          <button type="button" disabled={busy || hand === null || stake > stack}
            onClick={() => { if (hand !== null) onLock([hand], stake); }}>
            {hand === null ? 'Lock bet' : 'Lock ' + stake.toLocaleString() + ' on ' + handLabels[hand]}
          </button>
          <button type="button" disabled={busy} onClick={() => onLock([], 0)}>Pass</button>
        </div>
      </section>
    </div>
    {notice && <p className="room-notice room-notice--alert" role="alert">{notice}</p>}
  </main>;
}

function isDarkHorseUpset(finish: View['finish']) {
  return finish?.winners.length === 1 && finish.winners[0] === DARK_HORSE;
}

function stageTitle(view: View | null) {
  switch (view?.stage) {
    case 'paid': return isDarkHorseUpset(view.finish) ? 'Dark Horse upset!' : 'Race results';
    case 'showdown': return 'The Dark Horse';
    case 'river': return 'The river';
    case 'totals': return 'Bets are in';
    case 'betting': return phases[view.phase];
    default: return 'The paddock';
  }
}

function finishCall(finish: NonNullable<View['finish']>) {
  const { winners, score } = finish;
  if (winners.length === handLabels.length) return 'Five-way tie · All stakes returned';
  return winners.map(index => handLabels[index]).join(' & ') + (winners.length === 1 ? ' wins' : ' tie') + ' · ' + score;
}

function matchWinner(finish: NonNullable<View['finish']>) {
  const best = Math.max(...finish.standings.map(player => player.chips));
  return finish.standings.filter(player => player.chips === best).map(player => player.name).join(' & ');
}

function RoomHands({ view }: { view: View }) {
  const scores = view.board.length === 5
    ? (view.hands ?? []).filter(cards => cards.length === 2).map(cards => bestScore([...cards, ...view.board]))
    : [];
  const leaders = scores.length && !view.finish ? visibleLeaders({ scores }) : [];
  const allHandsTie = view.finish?.winners.length === handLabels.length;

  return <div className="room-hands">{handLabels.map((label, index) => {
    const dark = index === DARK_HORSE;
    const ranked = scores[index] && (!dark || view.finish);
    const winner = view.finish?.winners.includes(index);
    const leader = leaders.includes(index);
    const onDeck = dark && leaders.length > 0;
    const state = allHandsTie ? 'Tied' : winner ? (view.finish!.winners.length > 1 ? 'Tied winner' : 'Winner')
      : leader ? (leaders.length > 1 ? 'Tied for lead' : 'In the lead')
      : onDeck ? (view.stage === 'river' ? 'Up next' : 'Revealing') : '';
    const highlight = winner ? 'race-entry--winner race-entry--called'
      : leader ? 'race-entry--leader' : onDeck ? 'race-entry--on-deck' : undefined;
    const odds = <small>{profitOdds(view.phase, index)}:1 profit{view.phase > 0 && ' · ' + view.totals?.[index] + ' backed'}</small>;
    return <section key={label} className={highlight} data-dark={dark}>
      <strong>{label}</strong>
      {state && <span className="room-hand-state">{state}</span>}
      <RoomPair cards={view.hands?.[index]} dark={dark}/>
      {ranked ? <strong>{scoreName(scores[index])}</strong>
        : view.stage === 'betting' ? odds : <strong>{view.totals?.[index]} chips</strong>}
    </section>;
  })}</div>;
}

function HostNotice({ notice, reveal = false }: { notice: string; reveal?: boolean }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (reveal) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [notice, reveal]);
  return <p ref={ref} className="room-notice room-notice--alert host-notice" role="alert">{notice}</p>;
}

type RoomHostProps = {
  view: View | null;
  joinURL: string;
  busy: boolean;
  notice: string;
  failedAction: string;
  canControl: boolean;
  onCreate: () => void;
  onStart: (round: number) => void;
  onEnd: () => void;
};

function RoomHost({ view, joinURL, busy, notice, failedAction, canControl, onCreate, onStart, onEnd }: RoomHostProps) {
  const finish = view?.finish;
  const upset = isDarkHorseUpset(finish ?? null);
  // Show a failed action's error beside the button that triggered it. Other errors sit under the top bar.
  const noticeAt = failedAction === 'create' && !view ? 'entry'
    : failedAction === 'start' && canControl && view?.stage === 'lobby' ? 'seats'
    : failedAction === 'start' && canControl && finish ? 'stage' : 'bar';
  const noticeFor = (place: typeof noticeAt) => notice && noticeAt === place
    && <HostNotice notice={notice} reveal={Boolean(failedAction)}/>;
  return <main className="room room-host">
    {view && upset && <VictoryGallop key={view.round}/>}
    <header className="host-bar">
      <p className="room-wordmark">Texas Hold Your Horses</p>
      <div className="host-bar-tools">
        {code && <p className="room-code">Room <strong>{code}</strong></p>}
        {view && canControl && <details className="room-menu">
          <summary>Game menu</summary>
          <button type="button" disabled={busy} onClick={event => {
            if (!window.confirm('End this game for everyone? Starting a new game gives you a fresh room code.')) return;
            // Close the menu so it can't cover an error from this action.
            event.currentTarget.closest('details')?.removeAttribute('open');
            onEnd();
          }}>End game</button>
        </details>}
      </div>
    </header>
    {noticeFor('bar')}

    {!view && <section className="host-entry">
      <h1>{code ? 'Opening the table…' : 'Host a table'}</h1>
      {!code && <>
        <p>Keep this screen open for the race. Players join on their phones over the same Wi-Fi.</p>
        <button type="button" className="host-action" disabled={busy} onClick={onCreate}>Create room</button>
        {noticeFor('entry')}
      </>}
    </section>}

    {view?.stage === 'lobby' && <div className="host-lobby">
      <section className="host-invite" aria-labelledby="host-lobby-title">
        <div>
          <h1 id="host-lobby-title">The paddock</h1>
          <p>Scan the QR code to join from your phone on the same Wi-Fi.</p>
          <a href={joinURL}>Open the player link</a>
        </div>
        <QRCodeSVG value={joinURL} size={256} marginSize={4} title="QR code to join this table"/>
      </section>
      <section className="host-seats" aria-labelledby="host-seats-title">
        <div className="host-panel-title">
          <h2 id="host-seats-title">Table seats</h2>
          <span className="host-seat-count" role="status" aria-label={view.players.length + ' of 6 seats filled'}>{view.players.length} / 6</span>
        </div>
        {view.players.length === 0 ? <p>Waiting for players to join.</p>
          : <ul>{view.players.map((name, index) => <li key={index}>{name}</li>)}</ul>}
        {canControl && <button type="button" className="host-action" disabled={busy || view.players.length === 0}
          onClick={() => onStart(view.round)}>Start betting</button>}
        {noticeFor('seats')}
      </section>
    </div>}

    {view && view.stage !== 'lobby' && <>
      <section className="host-stage" aria-labelledby="host-stage-title" data-finish={Boolean(finish)}>
        <div>
          <p className="room-wordmark">Race {view.round}</p>
          <h1 id="host-stage-title" aria-live="polite">{stageTitle(view)}</h1>
          {finish && <p className="host-finish-call">{finishCall(finish)}</p>}
          {finish?.matchOver && <p>Match winner: {matchWinner(finish)}</p>}
        </div>
        {view.stage === 'betting' && <dl className="host-race-status" aria-label="Betting status">
          <div><dt>Players ready</dt><dd>{view.ready} <span>of {view.players.length}</span></dd></div>
          <div data-urgent={view.seconds <= 5}><dt>Time left</dt><dd>{view.seconds}<span>s</span></dd></div>
        </dl>}
        {finish && canControl && <button type="button" className="host-action" disabled={busy}
          onClick={() => onStart(view.round)}>{finish.matchOver ? 'Start new match' : 'Deal next race'}</button>}
        {noticeFor('stage')}
      </section>
      <ol className="host-progress" aria-label="Race progress">
        {phases.map((phase, index) => <li key={phase} aria-current={index === view.phase ? 'step' : undefined}
          data-past={index < view.phase}>{phase}</li>)}
      </ol>
      <div className="host-play">
        <div className="host-track">
          <section className="host-board" aria-labelledby="host-board-title">
            <div className="host-panel-title">
              <h2 id="host-board-title">Community cards</h2>
              <span>{view.board.length} of 5 dealt</span>
            </div>
            <RoomBoard board={view.board} round={view.round} showSlots/>
          </section>
          <section className="host-field" aria-labelledby="host-field-title">
            <h2 id="host-field-title">The field</h2>
            <RoomHands view={view}/>
          </section>
        </div>
        <Scoreboard view={view}/>
      </div>
      {finish && <PayoutRecap key={view.round} standings={finish.standings}/>}
    </>}
  </main>;
}

export default function Room() {
  const [view, setView] = useState<View | null>(null);
  const [name, setName] = useState('');
  const [hand, setHand] = useState<number | null>(null);
  const [stake, setStake] = useState(MIN_BET);
  const [error, setError] = useState('');
  const [failedAction, setFailedAction] = useState('');
  const [connection, setConnection] = useState('');
  const [ended, setEnded] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!code) return;
    let active = true;
    let timer: number;
    async function poll() {
      try {
        const state = await request('/' + code);
        if (active && state.stage === 'ended') {
          setEnded(true);
          return;
        }
        if (active) { setView(state); setConnection(''); }
      } catch (err) { if (active) setConnection((err as Error).message); }
      if (active) timer = window.setTimeout(poll, 400);
    }
    poll();
    return () => { active = false; clearTimeout(timer); };
  }, []);
  useEffect(() => { setHand(null); setStake(MIN_BET); setError(''); }, [view?.round, view?.phase]);

  async function perform(action: string, data: object = {}) {
    setBusy(true);
    setError('');
    try {
      const result = await request(code ? '/' + code + '/' + action : '', data);
      if (action === 'end') {
        sessionStorage.removeItem(key);
        sessionStorage.removeItem('horses-room-url-' + code);
        location.replace('/?host');
        return;
      }
      if (!code) {
        sessionStorage.setItem('horses-room-host-' + result.code, result.token);
        sessionStorage.setItem('horses-room-url-' + result.code, result.localURL || '');
        location.assign('/?host=' + result.code);
      } else if (action === 'join') {
        sessionStorage.setItem(key, result.token);
      }
      if (code) setView(await request('/' + code));
    } catch (err) { setError((err as Error).message); setFailedAction(action); }
    finally { setBusy(false); }
  }

  if (ended) return <main className="room">
    <h1>Game ended</h1>
    {host ? <a href="/?host">Start a new game</a> : <p>Scan the host’s next QR code to play again.</p>}
  </main>;

  if (host) {
    const origin = ['localhost', '127.0.0.1'].includes(location.hostname)
      ? sessionStorage.getItem('horses-room-url-' + code) || location.origin : location.origin;
    return <RoomHost view={view} joinURL={origin + '/?join=' + code} busy={busy} notice={error || connection}
      failedAction={error ? failedAction : ''}
      canControl={Boolean(sessionStorage.getItem(key))} onCreate={() => perform('create')}
      onStart={round => perform('start', { round })} onEnd={() => perform('end')}/>;
  }

  const betting = view?.stage === 'betting';
  if (betting && view.me && !view.me.locked && view.me.chips >= MIN_BET) {
    return <RoomBetSlip view={view} stack={view.me.chips} hand={hand} stake={stake} busy={busy}
      notice={error || connection} onHand={setHand} onStake={setStake}
      onLock={(picks, chips) => perform('lock', { round: view.round, phase: view.phase, picks, chips })}/>;
  }
  return <main className="room room-player">
    <header className="room-heading">
      <p className="room-wordmark">Texas Hold Your Horses</p>
      <h1>{stageTitle(view)}</h1>
      {code && <p className="room-code">Room <strong>{code}</strong></p>}
    </header>
    {view?.stage === 'lobby' && <>
      {!view.me && <form className="room-panel room-join" onSubmit={e => { e.preventDefault(); perform('join', { name }); }}>
        <label htmlFor="player-name">Your name</label>
        <input id="player-name" required maxLength={24} value={name} onChange={e => setName(e.target.value)}/>
        <button disabled={busy || view.players.length >= 6}>Join table</button>
      </form>}
      <p className="room-seats-status">{view.players.length}/6 seated · {view.players.join(', ') || 'Waiting for players'}</p>
      {view.me && <p className="room-notice" role="status">You’re in, {view.me.name}. Waiting for the host.</p>}
    </>}
    {betting && view && <ul className="room-round-status" aria-label="Betting status">
      <li>{view.ready} of {view.players.length} ready</li>
      <li><strong>{view.seconds}s</strong> left</li>
    </ul>}
    {view && <RoomBoard board={view.board} round={view.round}/>}
    {view && view.stage !== 'lobby' && <RoomHands view={view}/>}
    {betting && view.me?.locked && <p role="status">{view.me.bets.length ? 'Locked · ' + view.me.bets.map(b => b.chips + ' on ' + handLabels[b.hand]).join(', ') : view.me.chips < MIN_BET ? 'Below the ' + MIN_BET + '-chip minimum. You’re automatically ready' : 'Pass locked'}. Watch the table.</p>}
    {view?.finish && <section aria-label="Payouts">
      <h2>{finishCall(view.finish)}</h2>
      {view.me && <p>Your race: {formatNet(view.me.net!)} · Stack: {view.me.chips} chips</p>}
      <ul>{view.finish.standings.map((standing, index) => <li key={index}>{standing.name} · {formatNet(standing.net)} · {standing.chips} chips</li>)}</ul>
      {view.finish.matchOver && <p>Match winner: {matchWinner(view.finish)}</p>}
    </section>}
    {(error || connection) && <p className="room-notice room-notice--alert" role="alert">{error || connection}</p>}
  </main>;
}
