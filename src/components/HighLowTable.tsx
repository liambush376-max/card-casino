import { useState } from 'react'
import { type Card, createDeck, RANK_VALUE, shuffle } from '../lib/cards'
import { applyWin, formatMoney, type CasinoStats } from '../lib/bankroll'
import { sounds } from '../lib/sounds'
import { ChipSelector } from './ChipStack'
import { GameShell } from './GameShell'
import { PlayingCard } from './PlayingCard'

interface Props {
  stats: CasinoStats
  onStats: (next: CasinoStats | ((s: CasinoStats) => CasinoStats)) => void
  onBack: () => void
}

export function HighLowTable({ stats, onStats, onBack }: Props) {
  const [deck, setDeck] = useState(() => shuffle(createDeck()))
  const [bet, setBet] = useState(25)
  const [left, setLeft] = useState<Card | null>(null)
  const [right, setRight] = useState<Card | null>(null)
  const [middle, setMiddle] = useState<Card | null>(null)
  const [phase, setPhase] = useState<'idle' | 'guess'>('idle')
  const [message, setMessage] = useState('Bet the next card falls between the two')
  const [locked, setLocked] = useState(0)

  function take(d: Card[]): [Card, Card[]] {
    const next = d.length < 8 ? shuffle(createDeck()) : d
    return [next[next.length - 1], next.slice(0, -1)]
  }

  function applyResult(returned: number, msg: string, d: Card[], mid: Card | null) {
    setDeck(d)
    setMiddle(mid)
    setPhase('idle')
    const stake = locked || bet
    onStats((s) => {
      let next = {
        ...s,
        bankroll: s.bankroll + returned,
        highLowHands: s.highLowHands + 1,
        highLowWins: s.highLowWins + (returned > stake ? 1 : 0),
      }
      return applyWin(next, Math.max(0, returned - stake))
    })
    setLocked(0)
    setMessage(msg)
    if (returned > stake) sounds.win()
    else if (returned < stake) sounds.lose()
    else sounds.fold()
  }

  function deal() {
    if (bet < 5 || bet > stats.bankroll) return
    sounds.deal()
    onStats((s) => ({ ...s, bankroll: s.bankroll - bet }))
    setLocked(bet)
    let d = deck
    let a: Card
    let b: Card
    ;[a, d] = take(d)
    ;[b, d] = take(d)
    const lo = RANK_VALUE[a.rank] <= RANK_VALUE[b.rank] ? a : b
    const hi = lo === a ? b : a
    setLeft(lo)
    setRight(hi)
    setMiddle(null)
    setDeck(d)
    const spread = RANK_VALUE[hi.rank] - RANK_VALUE[lo.rank] - 1
    if (spread <= 0) {
      applyResult(0, 'No gap between cards — lose', d, null)
      return
    }
    setPhase('guess')
    setMessage(`Spread of ${spread} — play or fold half`)
  }

  function fold() {
    if (phase !== 'guess' || !left || !right) return
    applyResult(
      Math.floor((locked || bet) / 2),
      `Folded — ${formatMoney(Math.floor((locked || bet) / 2))} back`,
      deck,
      null,
    )
  }

  function play() {
    if (phase !== 'guess' || !left || !right) return
    sounds.flip()
    let d = deck
    let mid: Card
    ;[mid, d] = take(d)
    const lo = RANK_VALUE[left.rank]
    const hi = RANK_VALUE[right.rank]
    const m = RANK_VALUE[mid.rank]
    const spread = hi - lo - 1
    const stake = locked || bet
    if (m > lo && m < hi) {
      const mult = spread >= 7 ? 5 : spread >= 4 ? 3 : 2
      applyResult(stake * mult, `Hit! ${mid.rank} pays ${mult}:1`, d, mid)
    } else if (m === lo || m === hi) {
      applyResult(0, 'Posted on a border — lose', d, mid)
    } else {
      applyResult(0, 'Outside the spread — lose', d, mid)
    }
  }

  return (
    <GameShell
      title="High-Low"
      subtitle="Acey-Deucey — land between the posts"
      bankroll={stats.bankroll}
      onBack={onBack}
      dock={
        phase === 'guess' ? (
          <div className="action-row wrap">
            <button type="button" className="btn danger" onClick={fold}>
              Fold (half back)
            </button>
            <button type="button" className="btn primary large" onClick={play}>
              Play Spread
            </button>
          </div>
        ) : (
          <>
            <ChipSelector
              selected={bet}
              max={stats.bankroll}
              onAdd={(v) => setBet((b) => Math.min(stats.bankroll, b + v))}
              onClear={() => setBet(0)}
            />
            <button
              type="button"
              className="btn primary large"
              disabled={bet < 5 || bet > stats.bankroll}
              onClick={deal}
            >
              Deal Posts
            </button>
          </>
        )
      }
    >
      <div className="felt mini-felt">
        <div className="card-row center-row">
          {left ? <PlayingCard card={left} /> : <div className="card-ghost" />}
          {middle ? (
            <PlayingCard card={middle} />
          ) : (
            <div className="card-ghost mystery">?</div>
          )}
          {right ? <PlayingCard card={right} /> : <div className="card-ghost" />}
        </div>
        <p className="felt-banner">{message}</p>
      </div>
    </GameShell>
  )
}
