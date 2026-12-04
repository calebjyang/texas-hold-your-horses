import React, { useEffect, useRef, useState } from 'react';
import type { Card } from './types/game';
import { dealRace, finishTurn, handLabels, MIN_BET, newRace, phases, profitMultipliers, scoreName, visibleByPhase } from './utils/localRace';
import { DARK_HORSE, finishBeats, finishCue, isDarkHorseWinner, PAID_BEAT, visibleLeaders, WINNER_BEAT } from './utils/photoFinish';
import { photoFinishDemo } from './utils/photoFinishDemo';
import './racetrack.css';
import './victoryHop.css';

export function VictoryHop() {
  return <div className="victory-stamp" aria-hidden="true">
    <span className="victory-stamp__rosette" />
    <span className="victory-stamp__rays" />
    <span className="victory-stamp__pony" />
  </div>;
}

const suitNames = { '♥': 'hearts', '♦': 'diamonds', '♣': 'clubs', '♠': 'spades' };
const number = (value: number) => value.toLocaleString('en-US');

function Horseshoe() {
  return (
    <svg viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path d="M10 8c-9 13-3 25 10 25S39 21 30 8l-5 4c6 9 2 15-5 15s-11-6-5-15l-5-4Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M9 17h2l-.4 5m20.4-5h-2l.4 5M17 30h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function RaceCard({ card, hidden = false }: { card?: Card; hidden?: boolean }) {
  if (hidden) return <span className="race-card race-card--back" role="img" aria-label="Hidden card"><Horseshoe /></span>;
  if (!card) return <span className="race-card race-card--empty" aria-hidden="true">◇</span>;
  const red = card.suit === '♥' || card.suit === '♦';
  return (
    <span className={`race-card race-card--face${red ? ' race-card--red' : ''}`} role="img" aria-label={`${card.rank} of ${suitNames[card.suit]}`}>
      <span className="race-card__rank" aria-hidden="true">{card.rank}</span>
      <span className="race-card__suit" aria-hidden="true">{card.suit}</span>
    </span>
  );
}

export function RevealCard({ card, shown }: { card?: Card; shown: boolean }) {
  if (!shown) return <RaceCard hidden />;
  return (
    <span className="race-flip">
      <span className="race-flip__inner">
        <span className="race-flip__front"><RaceCard card={card} /></span>
        <span className="race-flip__back" aria-hidden="true"><RaceCard hidden /></span>
      </span>
    </span>
  );
}

function initialRace() {
  return import.meta.env.DEV && new URLSearchParams(window.location.search).has('photo-finish-demo')
    ? photoFinishDemo() : newRace(dealRace());
}

export default function App() {
  const [race, setRace] = useState(initialRace);
  const [picks, setPicks] = useState<number[]>([]);
  const [stake, setStake] = useState(MIN_BET);
  const [finishBeat, setFinishBeat] = useState(0);
  const [revealSkipped, setRevealSkipped] = useState(false);
  const skipRequested = useRef(false);
  const skipControl = useRef<HTMLButtonElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const stageHeading = useRef<HTMLHeadingElement>(null);
  const { phase, turn, balances, tickets, result } = race;
  const revealing = Boolean(result && finishBeat < PAID_BEAT);
  const riverShown = Boolean(result && finishBeat >= 1);
  const official = Boolean(result && finishBeat >= WINNER_BEAT);
  const paid = Boolean(result && !revealing);
  const visible = result && !riverShown ? 4 : visibleByPhase[phase];
  const leaders = result ? visibleLeaders(result) : [];
  const call = official && result
    ? result.winners.length === handLabels.length ? 'Five-way tie · All stakes returned' : `${result.winners.map(index => handLabels[index]).join(' · ')}${result.winners.length === 1 ? ' wins!' : ' tie!'}`
    : '';
  const upset = official && isDarkHorseWinner(result?.winners);
  const chips = balances[turn];
  const total = stake * picks.length;
  const pot = tickets.reduce((sum, ticket) => sum + ticket.chips, 0);
  const matchOver = balances.some(balance => balance < MIN_BET);
  const seatName = (seat: number) => `Player ${seat + 1}`;
  const matchWinners = balances.flatMap((balance, seat) => balance === Math.max(...balances) ? [seatName(seat)] : []);
  const maxStake = Math.max(MIN_BET, Math.floor(chips));
  const hasPlayed = useRef(false);
  useEffect(() => {
    if (!hasPlayed.current || !stageHeading.current) return;
    if (phase === 3 && window.matchMedia('(max-width: 710px)').matches) {
      stageHeading.current.focus({ preventScroll: true });
      stageHeading.current.closest('section')?.scrollIntoView({ block: 'start' });
    } else {
      stageHeading.current.focus();
    }
  }, [phase, race.raceNumber]);

  useEffect(() => {
    if (!result || !revealing) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const skipIfReduced = () => {
      if (motion.matches) {
        if (document.activeElement === skipControl.current) skipRequested.current = true;
        setRevealSkipped(true);
        setFinishBeat(PAID_BEAT);
      }
    };
    if (motion.matches) {
      skipIfReduced();
      return;
    }
    const timers = finishBeats.slice(1).map(({ at }, index) =>
      window.setTimeout(() => {
        if (index + 1 === PAID_BEAT && document.activeElement === skipControl.current) skipRequested.current = true;
        setFinishBeat(index + 1);
      }, at),
    );
    motion.addEventListener('change', skipIfReduced);
    return () => {
      timers.forEach(timer => window.clearTimeout(timer));
      motion.removeEventListener('change', skipIfReduced);
    };
  }, [result, revealing]);

  useEffect(() => {
    if (paid && skipRequested.current) {
      skipRequested.current = false;
      resultHeading.current?.focus();
    }
  }, [paid]);

  function skipReveal() {
    skipRequested.current = true;
    setRevealSkipped(true);
    setFinishBeat(PAID_BEAT);
  }

  function togglePick(hand: number) {
    setPicks(picks.includes(hand) ? [] : [hand]);
  }

  function submitTurn(ticket: number[]) {
    hasPlayed.current = true;
    setRace(current => finishTurn(current, race.raceNumber, phase, turn, ticket, stake));
    setPicks([]);
    setStake(MIN_BET);
  }

  function nextRace() {
    const deal = dealRace();
    setRevealSkipped(false);
    setFinishBeat(0);
    setRace(current => current.result ? newRace(deal, current) : current);
  }

  return (
    <div className="race">
      <main className="race-program">
        <header className="race-mast">
          <div className="race-mast__strap">
            <span>THE TRACK PROGRAM</span>
            <span className="race-mast__edition">3-PLAYER LOCAL <span aria-hidden="true">◆</span> PLAY CHIPS</span>
          </div>
          <div className="race-mast__body">
            <div>
              <h1>Texas Hold <em>Your Horses</em></h1>
              <p>Three players, one screen. Back the poker hand you think will win. The Dark Horse is your mystery pick.</p>
            </div>
            <div className="race-seal" aria-hidden="true"><Horseshoe /><span>TRACK CLUB</span></div>
          </div>
        </header>

        <section className={`race-board${result ? ' race-board--finish' : ''}`} aria-labelledby="race-board-title">
          <ol className="race-phases" aria-label="Race stages">
            {phases.map((label, index) => (
              <li key={label} data-stage={index < phase ? 'past' : index === phase ? 'current' : 'future'} aria-current={index === phase ? 'step' : undefined}>
                <span>{String(index + 1).padStart(2, '0')}</span><strong>{label}</strong>
              </li>
            ))}
          </ol>
          <div className="race-board__body">
            <div className="race-board__info">
              <span className="race-label">THE COMMUNITY BOARD</span>
              <h2 id="race-board-title" tabIndex={-1} ref={stageHeading}>{phases[phase]}</h2>
              <p>{['The flop is up next.', 'Three cards on the board.', 'Four cards on the board.', 'Betting is closed.'][phase]}</p>
            </div>
            <div className="race-board__cards" aria-label={`${visible} of 5 community cards dealt`}>
              {race.board.map((card, index) => (
                <span key={`${race.raceNumber}-${index}`} className={index < visible ? (index === 4 ? 'race-river' : 'race-dealt') : undefined}>
                  <RaceCard card={index < visible ? card : undefined} />
                </span>
              ))}
            </div>
            <div className="race-clock">
              <span className="race-label">TOTAL WAGERED</span>
              <strong>{number(pot)} <small>chips</small></strong>
            </div>
          </div>
        </section>

        <div className="race-broadcast" hidden={!result}
          data-victory={upset ? (revealSkipped ? 'still' : 'animated') : undefined}>
          {upset && <VictoryHop />}
          <div>
            <span className="race-label">TRACKSIDE CALL</span>
            <p role="status" aria-atomic="true">{result ? finishCue(finishBeat, result, leaders, call) : ''}</p>
          </div>
          {revealing && <button type="button" ref={skipControl} className="race-action race-action--secondary" onClick={skipReveal}>Skip reveal</button>}
          {paid && <button type="button" className="race-action race-action--secondary race-broadcast__payouts" onClick={() => resultHeading.current?.focus()}>See payouts</button>}
        </div>

        <section className="race-seats" aria-label="Player chip counts">
          {balances.map((balance, seat) => (
            <div key={seat} data-active={!result && turn === seat}>
              <strong>{seatName(seat)}</strong>
              <span>{number(balance - (revealing && result ? result.credits[seat] : 0))} chips</span>
              {!result && turn === seat && <small>YOUR TURN</small>}
            </div>
          ))}
        </section>

        <section className={`race-field${result ? ' race-field--photo' : ''}`} aria-labelledby="race-field-title">
          <div className="race-section-title"><h2 id="race-field-title">The field</h2><span className="race-label">{official ? 'FINAL RANKINGS' : result ? 'BETTING CLOSED' : 'PICK ONE HAND'}</span></div>
          <div className="race-field__grid">
            {race.hands.map((cards, index) => {
              const picked = picks.includes(index);
              const dark = index === DARK_HORSE;
              const winner = official && result?.winners.includes(index);
              const leader = Boolean(result && !official && finishBeat >= 2 && leaders.includes(index));
              const onDeck = dark && revealing && finishBeat >= 2 && !official;
              const ranked = result && (official || (!dark && finishBeat >= 2));
              const backed = tickets.filter(ticket => ticket.hand === index).reduce((sum, ticket) => sum + ticket.chips, 0);
              const content = <>
                <span className="race-entry__top"><strong>{handLabels[index]}</strong><span className="race-entry__state">{official ? winner ? result.winners.length === handLabels.length ? 'TIED' : 'WINNER' : 'FINISHED' : leader ? leaders.length > 1 ? 'TIED' : 'LEADS' : picked ? 'PICKED' : dark ? 'MYSTERY' : ''}</span></span>
                <span className="race-entry__cards">{cards.map((card, position) => dark
                  ? <RevealCard key={position} card={card} shown={Boolean(result && finishBeat >= 3 + position)} />
                  : <RaceCard key={position} card={card} />)}</span>
                <span className="race-entry__pot">{ranked ? scoreName(result.scores[index]) : `${number(backed)} chips backed`}</span>
              </>;
              const cls = `race-entry${dark ? ' race-entry--dark' : ''}${winner ? ' race-entry--winner race-entry--called' : ''}${leader ? ' race-entry--leader' : ''}${onDeck ? ' race-entry--on-deck' : ''}`;
              return result ? <article key={index} className={cls}>{content}</article>
                : <button key={index} type="button" className={cls} disabled={chips < MIN_BET} aria-pressed={picked} onClick={() => togglePick(index)}>{content}</button>;
            })}
          </div>
        </section>

        {result && official ? (
          <section className="race-finish race-finish--called" aria-labelledby="race-finish-title">
            <div className="race-finish__heading">
              <div><span className="race-label">{upset ? 'DARK HORSE UPSET · OFFICIAL RESULT' : 'OFFICIAL RESULT'}</span>
                <h2 id="race-finish-title" ref={resultHeading} tabIndex={-1}>{call}</h2>
                <p>{!paid ? 'Posting the payouts…' : !result.pot ? 'No bets this race.' : result.winners.length === handLabels.length ? 'Every player breaks even.' : !result.credits.some(credit => credit > 0) ? 'Nobody backed a winner. No chips paid out.' : `${number(result.credits.reduce((sum, credit) => sum + credit, 0))} chips paid out, including returned winning stakes.`}</p>
              </div>
              {paid && <button type="button" className="race-action" onClick={nextRace}>{matchOver ? 'Start new match' : 'Deal next race'}</button>}
            </div>
            {paid && <div className="race-payouts race-payouts--posted">
              {balances.map((balance, seat) => {
                const net = result.credits[seat] - tickets.filter(ticket => ticket.seat === seat).reduce((sum, ticket) => sum + ticket.chips, 0);
                return <div key={seat}><strong>{seatName(seat)}</strong><span>{number(result.credits[seat])} paid · {net > 0 ? '+' : ''}{number(net)} net · {number(balance)} total</span></div>;
              })}
            </div>}
            {paid && matchOver && <p className="race-match">Match over: {matchWinners.join(' & ')} {matchWinners.length === 1 ? 'wins' : 'tie for the win'}. A new match resets all three stacks.</p>}
          </section>
        ) : !result && (
          <section className="race-ticket" aria-label="Betting ticket">
            <div className="race-ticket__summary">
              <span className="race-label">RACE {race.raceNumber} · {seatName(turn).toUpperCase()}’S TICKET</span>
              <strong>{number(chips)} <small>chips available</small></strong>
              <p>{chips < MIN_BET ? 'Not enough chips to bet. You can still pass.' : picks.length ? `${handLabels[picks[0]]} · ${number(total)} chips total${total > chips ? ' (too many chips)' : ''}` : 'Pick a hand or pass this stage.'}</p>
              <p>Winning profit this stage: {profitMultipliers[phase]}:1 on Hands 1–4 · {3 * profitMultipliers[phase]}:1 on Dark Horse. Stake also returned.</p>
            </div>
            <div className="race-ticket__stake">
              <span className="race-label">CHIPS PER HAND</span>
              <div className="race-stepper">
                <button type="button" aria-label="Decrease chips per hand" disabled={stake <= MIN_BET} onClick={() => setStake(Math.max(MIN_BET, stake - 5))}>−</button>
                <input type="range" aria-label="Chips per hand" min={MIN_BET} max={maxStake} value={stake} disabled={maxStake <= MIN_BET} onChange={event => setStake(event.currentTarget.valueAsNumber)} />
                <span className="race-stepper__amount" aria-hidden="true">{number(stake)}</span>
                <button type="button" aria-label="Increase chips per hand" disabled={stake >= maxStake} onClick={() => setStake(Math.min(maxStake, stake + 5))}>+</button>
              </div>
            </div>
            <div className="race-ticket__actions">
              <button type="button" className="race-action" disabled={!picks.length || total > chips} onClick={() => submitTurn(picks)}>Lock bet</button>
              <button type="button" className="race-action race-action--secondary" onClick={() => submitTurn([])}>Pass this stage</button>
            </div>
          </section>
        )}
        {!result && <div className="race-status" role="status">{seatName(turn)} to act · {phases[phase]}</div>}
        <details className="race-rules">
          <summary>How to play</summary>
          <p>All three players start with 100 play chips. Player 1 acts first at every stage, followed by Player 2 and Player 3, backing one hand or passing. Once all three have acted, more shared cards come out. At the finish, the best five-card poker hand wins, using any combination of its two cards and the five shared cards.</p>
          <p>Each bet keeps the odds from the stage when it was placed. Winning profit on Hands 1–4 is 2:1 pre-flop, 1:1 post-flop, and 0.5:1 post-turn; Dark Horse profit is triple those odds. Your winning stake is also returned: a 10-chip bet returns 30 / 20 / 15 chips on Hands 1–4, or 70 / 40 / 25 on Dark Horse. Half-chip profits are kept without rounding. A five-way tie returns every stake. In a partial tie, each winning hand pays in full. Losing bets are lost, even if nobody backed a winner. Chips carry to the next race; the match ends if any player has fewer than 10. The highest chip count wins; equal highest counts tie.</p>
        </details>
      </main>
    </div>
  );
}
