import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { RaceCard, RevealCard } from './App';
import { bestScore, handLabels, MIN_BET, phases, profitMultipliers, scoreName } from './utils/localRace';
import { DARK_HORSE, visibleLeaders } from './utils/photoFinish';
import type { Card } from './types/game';
import VictoryGallop from './components/VictoryGallop';
import './room.css';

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
  return <aside className="room-scores" aria-label="Player chip standings">
    <h2>Chip standings</h2>
    {seats.length === 0 && <small>Waiting for players</small>}
    <ol>{seats.map(({name, seat, chips}, position) => {
      const rank = seats.findIndex(player => player.chips === chips) + 1;
      return <li key={seat} className={rank === 1 ? 'chip-leader' : ''}>
        <span className="chip-rank">#{rank}</span>
        <strong className="chip-player"><span className="chip-name">{name}</span>{rank === 1 && <span className="chip-crown" aria-label="Chip leader" role="img">👑</span>}
          {view.finish && <RaceNet key={view.round} net={view.finish.standings[seat].net} delay={600 + position * 170}/>}</strong>
        <span className="chip-track" aria-hidden="true"><span style={{width: (top ? chips / top * 100 : 0) + '%'}}/></span>
        <b>{chips.toLocaleString()} <small>chips</small></b>
      </li>;
    })}</ol>
  </aside>;
}

function RoomBoard({ board, round }: Pick<View, 'board' | 'round'>) {
  if (board.length === 0) return null;
  return <div className="room-board" role="group" aria-label="Community cards">
    {board.map((card, index) => (
      <span key={round + '-' + index} className={index === 4 ? 'race-river' : 'race-dealt'}
        style={{ animationDelay: index < 3 ? (index * 150) + 'ms' : undefined }}>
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

export default function Room() {
  const [view, setView] = useState<View | null>(null);
  const [name, setName] = useState('');
  const [hand, setHand] = useState<number | null>(null);
  const [stake, setStake] = useState(MIN_BET);
  const [error, setError] = useState('');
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
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  if (ended) return <main className="room">
    <h1>Game ended</h1>
    {host ? <a href="/?host">Start a new game</a> : <p>Scan the host’s next QR code to play again.</p>}
  </main>;

  const origin = ['localhost', '127.0.0.1'].includes(location.hostname)
    ? sessionStorage.getItem('horses-room-url-' + code) || location.origin : location.origin;
  const joinURL = origin + '/?join=' + code;
  const betting = view?.stage === 'betting';
  if (betting && view.me && !view.me.locked && view.me.chips >= MIN_BET) {
    return <RoomBetSlip view={view} stack={view.me.chips} hand={hand} stake={stake} busy={busy}
      notice={error || connection} onHand={setHand} onStake={setStake}
      onLock={(picks, chips) => perform('lock', { round: view.round, phase: view.phase, picks, chips })}/>;
  }
  const scores = view?.board.length === 5
    ? (view.hands ?? []).filter(cards => cards.length === 2).map(cards => bestScore([...cards, ...view.board]))
    : [];
  const leaders = scores.length && !view?.finish ? visibleLeaders({ scores }) : [];
  const allHandsTie = view?.finish?.winners.length === handLabels.length;
  const upset = view?.finish?.winners.length === 1 && view.finish.winners[0] === DARK_HORSE;
  return <main className={host && view ? 'room room-host' : 'room room-player'}>
    {host && upset && <VictoryGallop key={view?.round}/>}
    {host && view && sessionStorage.getItem(key) && <details className="room-menu">
      <summary>Game menu</summary>
      <button disabled={busy} onClick={() => {
        if (window.confirm('End this game for everyone? Starting a new game gives you a fresh room code.')) perform('end');
      }}>End game</button>
    </details>}
    <div className="room-table-head">
      <div>
        <header className="room-heading">
          <p className="room-wordmark">Texas Hold Your Horses</p>
          <h1>{!code ? 'Host a table' : view?.stage === 'paid' ? (upset ? 'Dark Horse upset!' : 'Race results') : view?.stage === 'showdown' ? 'The Dark Horse' : view?.stage === 'river' ? 'The river' : view?.stage === 'totals' ? 'Bets are in' : view?.stage === 'betting' ? phases[view.phase] : 'The paddock'}</h1>
          {code && <p className="room-code">Room <strong>{code}</strong></p>}
        </header>
        {!code && <section className="room-panel">
          <p>Open a table on the shared screen, then have players join on their phones over the same Wi-Fi.</p>
          <button disabled={busy} onClick={() => perform('create')}>Create room</button>
        </section>}
        {view?.stage === 'lobby' && <>
          {host && <section className="room-panel room-invite" aria-label="Invite players">
            <QRCodeSVG value={joinURL} size={192} marginSize={4} title="QR code to join this table"/>
            <div>
              <h2>Scan to join</h2>
              <p>Players need to be on the same Wi-Fi as the host.</p>
              <a href={joinURL}>Open the player link</a>
            </div>
          </section>}
          {!host && !view.me && <form className="room-panel room-join" onSubmit={e => { e.preventDefault(); perform('join', { name }); }}>
            <label htmlFor="player-name">Your name</label>
            <input id="player-name" required maxLength={24} value={name} onChange={e => setName(e.target.value)}/>
            <button disabled={busy || view.players.length >= 6}>Join table</button>
          </form>}
          <p className="room-seats-status">{view.players.length}/6 seated{!host && ' · ' + (view.players.join(', ') || 'Waiting for players')}</p>
          {host && <button disabled={busy || view.players.length === 0} onClick={() => perform('start', {round: view.round})}>Start betting</button>}
          {view.me && <p className="room-notice" role="status">You’re in, {view.me.name}. Waiting for the host.</p>}
        </>}
        {betting && view && <ul className="room-round-status" aria-label="Betting status">
          <li>{view.ready} of {view.players.length} ready</li>
          <li><strong>{view.seconds}s</strong> left</li>
        </ul>}
      </div>
    {view && <RoomBoard board={view.board} round={view.round}/>}
    {host && view?.publicStacks && <Scoreboard view={view}/>}
    </div>
    {view && view.stage !== 'lobby' && <>
      <div className="room-hands">{handLabels.map((label, i) => {
        const ranked = scores[i] && (i !== DARK_HORSE || view.finish);
        const winner = view.finish?.winners.includes(i);
        const leader = leaders.includes(i);
        const onDeck = i === DARK_HORSE && leaders.length > 0;
        const state = allHandsTie ? 'Tied' : winner ? (view.finish!.winners.length > 1 ? 'Tied winner' : 'Winner')
          : leader ? (leaders.length > 1 ? 'Tied for lead' : 'In the lead')
          : onDeck ? (view.stage === 'river' ? 'Up next' : 'Revealing') : '';
        const highlight = winner ? 'race-entry--winner race-entry--called'
          : leader ? 'race-entry--leader' : onDeck ? 'race-entry--on-deck' : undefined;
        const odds = <small>{profitOdds(view.phase, i)}:1 profit{view.phase > 0 && ' · ' + view.totals?.[i] + ' backed'}</small>;
        return <section key={label} className={highlight}><strong>{label}</strong>
          {state && <span className="room-hand-state">{state}</span>}
          <RoomPair cards={view.hands?.[i]} dark={i === DARK_HORSE}/>
          {ranked ? <strong>{scoreName(scores[i])}</strong>
            : betting ? odds : <strong>{view.totals?.[i]} chips</strong>}</section>;
      })}</div>
      {host && view.finish && <PayoutRecap key={view.round} standings={view.finish.standings}/>}
      {betting && view.me?.locked && <p role="status">{view.me.bets.length ? 'Locked · ' + view.me.bets.map(b => b.chips + ' on ' + handLabels[b.hand]).join(', ') : view.me.chips < MIN_BET ? 'Below the ' + MIN_BET + '-chip minimum. You’re automatically ready' : 'Pass locked'}. Watch the table.</p>}
      {view.finish && <section aria-label="Payouts">
        <h2>{allHandsTie ? 'Five-way tie · All stakes returned' : view.finish.winners.map(i => handLabels[i]).join(' & ') + (view.finish.winners.length === 1 ? ' wins' : ' tie')} · {view.finish.score}</h2>
        {view.me && <p>Your race: {formatNet(view.me.net!)} · Stack: {view.me.chips} chips</p>}
        {!host && <ul>{view.finish.standings.map((s, i) => <li key={i}>{s.name} · {formatNet(s.net)} · {s.chips} chips</li>)}</ul>}
        {view.finish.matchOver && <p>Match winner: {view.finish.standings.filter(s => s.chips === Math.max(...view.finish!.standings.map(p => p.chips))).map(s => s.name).join(' & ')}</p>}
        {host && <button disabled={busy} onClick={() => perform('start', {round: view.round})}>{view.finish.matchOver ? 'Start new match' : 'Deal next race'}</button>}
      </section>}
    </>}
    {(error || connection) && <p className="room-notice room-notice--alert" role="alert">{error || connection}</p>}
  </main>;
}
