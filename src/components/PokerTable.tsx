import { useEffect, useMemo, useRef, useState } from 'react'
import { formatMoney, type CasinoStats } from '../lib/bankroll'
import {
  applyAction,
  chooseAiAction,
  createPokerTable,
  humanStack,
  legalActions,
  startHand,
  type PokerState,
} from '../lib/poker'
import { evaluateHand } from '../lib/pokerEval'
import { sounds } from '../lib/sounds'
import { PlayingCard } from './PlayingCard'

interface Props {
  stats: CasinoStats
  onStats: (next: CasinoStats) => void
  onBack: () => void
}

export function PokerTable({ stats, onStats, onBack }: Props) {
  const [table, setTable] = useState<PokerState>(() =>
    createPokerTable(stats.bankroll),
  )
  const [raiseTo, setRaiseTo] = useState(100)
  const [busy, setBusy] = useState(false)
  const actionGen = useRef(0)
  const cashOutBase = useRef(stats.bankroll - humanStack(createPokerTable(stats.bankroll)))
  const didBuyIn = useRef(false)

  // Deduct buy-in from lobby bankroll once when seated
  useEffect(() => {
    if (didBuyIn.current) return
    didBuyIn.current = true
    const stack = humanStack(table)
    cashOutBase.current = stats.bankroll - stack
    onStats({
      ...stats,
      bankroll: Math.max(0, stats.bankroll - stack),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const you = table.players[0]
  const legal = useMemo(() => {
    if (table.handNumber === 0 || table.roundOver) {
      return {
        canCheck: false,
        canCall: false,
        callAmount: 0,
        canBet: false,
        canRaise: false,
        minRaiseTo: table.bigBlind,
        maxRaiseTo: you.chips,
      }
    }
    return legalActions(table)
  }, [table, you.chips])

  const yourHand =
    you.hole.length >= 2 && table.community.length >= 3
      ? evaluateHand([...you.hole, ...table.community])
      : null

  function syncCashOut(next: PokerState, handEnded: boolean, won: boolean) {
    const stack = humanStack(next)
    const newBankroll = Math.max(0, cashOutBase.current + stack)
    onStats({
      ...stats,
      bankroll: newBankroll,
      highWater: Math.max(stats.highWater, newBankroll),
      pokerHands: handEnded ? stats.pokerHands + 1 : stats.pokerHands,
      pokerWins: handEnded && won ? stats.pokerWins + 1 : stats.pokerWins,
      biggestWin: stats.biggestWin,
    })
  }

  function deal() {
    sounds.deal()
    const next = startHand(table)
    setTable(next)
    setRaiseTo(Math.max(next.bigBlind * 2, next.streetBet + next.minRaise))
    setBusy(!next.players[next.currentIndex].isHuman)
  }

  function act(
    action: 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'allin',
    amount?: number,
  ) {
    if (!table.acting || busy) return
    if (action === 'fold') sounds.fold()
    else if (action === 'allin') sounds.allIn()
    else sounds.chip()

    actionGen.current += 1
    const next = applyAction(table, action, amount)
    setTable(next)
    if (next.roundOver) {
      const won = next.winners.includes('you')
      if (won) sounds.win()
      else sounds.lose()
      syncCashOut(next, true, won)
      setBusy(false)
    } else {
      setBusy(!next.players[next.currentIndex].isHuman)
      setRaiseTo(Math.max(next.streetBet + next.minRaise, next.bigBlind * 2))
    }
  }

  useEffect(() => {
    if (table.roundOver || table.street === 'showdown' || table.handNumber === 0) {
      return
    }
    const current = table.players[table.currentIndex]
    if (!current || current.isHuman || current.folded || current.allIn) {
      setBusy(false)
      return
    }

    const gen = ++actionGen.current
    setBusy(true)
    const delay = 550 + Math.random() * 700
    const t = window.setTimeout(() => {
      if (gen !== actionGen.current) return
      const choice = chooseAiAction(table)
      if (choice.action === 'fold') sounds.fold()
      else if (choice.action === 'allin') sounds.allIn()
      else sounds.click()
      const next = applyAction(table, choice.action, choice.raiseTo)
      if (gen !== actionGen.current) return
      setTable(next)
      if (next.roundOver) {
        const won = next.winners.includes('you')
        if (won) sounds.win()
        else sounds.lose()
        syncCashOut(next, true, won)
        setBusy(false)
      } else {
        setBusy(!next.players[next.currentIndex].isHuman)
        setRaiseTo(Math.max(next.streetBet + next.minRaise, next.bigBlind * 2))
      }
    }, delay)
    return () => {
      window.clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table])

  function leave() {
    actionGen.current += 1
    const stack = humanStack(table)
    const newBankroll = Math.max(0, cashOutBase.current + stack)
    onStats({
      ...stats,
      bankroll: newBankroll,
      highWater: Math.max(stats.highWater, newBankroll),
    })
    onBack()
  }

  const seats = [
    { index: 2, className: 'seat top-left' },
    { index: 3, className: 'seat top-right' },
    { index: 1, className: 'seat mid-left' },
    { index: 4, className: 'seat mid-right' },
    { index: 0, className: 'seat bottom' },
  ]

  return (
    <div className="table-screen poker-screen">
      <div className="table-topbar">
        <button type="button" className="btn ghost" onClick={leave}>
          ← Lobby
        </button>
        <div className="table-title">
          <h2>Texas Hold&apos;em</h2>
          <span>
            Blinds {table.smallBlind}/{table.bigBlind} · Hand #{table.handNumber}
          </span>
        </div>
        <div className="bank-pill">{formatMoney(you.chips)} in play</div>
      </div>

      <div className="felt poker-felt">
        {seats.map(({ index, className }) => {
          const p = table.players[index]
          if (!p) return null
          const isTurn =
            table.currentIndex === index &&
            !table.roundOver &&
            table.handNumber > 0
          const showCards =
            p.isHuman || table.street === 'showdown' || table.roundOver
          return (
            <div
              key={p.id}
              className={`${className} ${p.folded ? 'folded' : ''} ${isTurn ? 'turn' : ''} ${table.winners.includes(p.id) ? 'winner' : ''}`}
            >
              <div className="seat-card">
                <div className="seat-head">
                  <span className="avatar">{p.avatar}</span>
                  <div>
                    <strong>
                      {p.name} {p.isDealer ? 'Ⓓ' : ''}
                    </strong>
                    <span>{formatMoney(p.chips)}</span>
                  </div>
                </div>
                <div className="card-row tight">
                  {p.hole.length === 0 ? (
                    <span className="muted">—</span>
                  ) : (
                    p.hole.map((c, i) => (
                      <PlayingCard
                        key={c.id}
                        card={c}
                        faceDown={!showCards}
                        small
                        dealDelay={i * 60}
                      />
                    ))
                  )}
                </div>
                {p.bet > 0 && <div className="seat-bet">${p.bet}</div>}
                {p.allIn && <div className="badge">ALL IN</div>}
                {p.folded && <div className="badge dim">FOLD</div>}
              </div>
            </div>
          )
        })}

        <div className="board">
          <div className="pot-display">
            <span>Pot</span>
            <strong>{formatMoney(table.pot)}</strong>
          </div>
          <div className="card-row">
            {table.community.map((c, i) => (
              <PlayingCard key={c.id} card={c} dealDelay={i * 90} />
            ))}
            {table.community.length === 0 && (
              <div className="board-placeholder">Community cards</div>
            )}
          </div>
          <p className="felt-banner compact">{table.message}</p>
          {yourHand && !you.folded && (
            <p className="your-strength">Your best: {yourHand.name}</p>
          )}
        </div>
      </div>

      <div className="poker-dock">
        <div className="log-panel">
          {table.log.slice(0, 8).map((line, i) => (
            <p key={`${line.text}-${i}`} className={`log-${line.tone ?? 'neutral'}`}>
              {line.text}
            </p>
          ))}
        </div>

        <div className="action-dock poker-actions">
          {(table.handNumber === 0 || table.roundOver) && (
            <button
              type="button"
              className="btn primary large"
              disabled={you.chips < table.bigBlind}
              onClick={deal}
            >
              {table.handNumber === 0 ? 'Deal Hand' : 'Next Hand'}
            </button>
          )}

          {table.acting && !table.roundOver && (
            <>
              <div className="action-row wrap">
                <button type="button" className="btn danger" onClick={() => act('fold')}>
                  Fold
                </button>
                {legal.canCheck ? (
                  <button type="button" className="btn" onClick={() => act('check')}>
                    Check
                  </button>
                ) : (
                  <button type="button" className="btn" onClick={() => act('call')}>
                    Call {formatMoney(legal.callAmount)}
                  </button>
                )}
                <button
                  type="button"
                  className="btn primary"
                  disabled={!legal.canBet && !legal.canRaise}
                  onClick={() => act(legal.canBet ? 'bet' : 'raise', raiseTo)}
                >
                  {legal.canBet ? 'Bet' : 'Raise to'} {formatMoney(raiseTo)}
                </button>
                <button type="button" className="btn warn" onClick={() => act('allin')}>
                  All-In
                </button>
              </div>
              <label className="raise-slider">
                <span>Raise to {formatMoney(raiseTo)}</span>
                <input
                  type="range"
                  min={legal.minRaiseTo}
                  max={Math.max(legal.minRaiseTo, legal.maxRaiseTo)}
                  value={Math.min(
                    Math.max(raiseTo, legal.minRaiseTo),
                    Math.max(legal.minRaiseTo, legal.maxRaiseTo),
                  )}
                  onChange={(e) => setRaiseTo(Number(e.target.value))}
                />
              </label>
            </>
          )}

          {busy && !table.acting && !table.roundOver && (
            <p className="hint">Opponents thinking…</p>
          )}
        </div>
      </div>
    </div>
  )
}
