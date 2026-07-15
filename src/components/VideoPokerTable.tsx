import { useMemo, useState } from 'react'
import { type Card, createDeck, shuffle, SUIT_SYMBOL } from '../lib/cards'
import { evaluateHand } from '../lib/pokerEval'
import { applyWin, formatMoney, type CasinoStats } from '../lib/bankroll'
import { sounds } from '../lib/sounds'
import { ChipSelector } from './ChipStack'
import { GameShell } from './GameShell'
import { PlayingCard } from './PlayingCard'

const PAYTABLE: Record<string, number> = {
  'Royal Flush': 800,
  'Straight Flush': 50,
  'Four of a Kind': 25,
  'Full House': 9,
  Flush: 6,
  Straight: 4,
  'Three of a Kind': 3,
  'Two Pair': 2,
  'One Pair': 1, // jacks or better only
}

function pairPays(cards: Card[]): boolean {
  const ranks = cards.map((c) => c.rank)
  for (const r of ['J', 'Q', 'K', 'A']) {
    if (ranks.filter((x) => x === r).length >= 2) return true
  }
  return false
}

interface Props {
  stats: CasinoStats
  onStats: (next: CasinoStats | ((s: CasinoStats) => CasinoStats)) => void
  onBack: () => void
}

export function VideoPokerTable({ stats, onStats, onBack }: Props) {
  const [bet, setBet] = useState(25)
  const [hand, setHand] = useState<Card[]>([])
  const [held, setHeld] = useState<boolean[]>([false, false, false, false, false])
  const [phase, setPhase] = useState<'bet' | 'hold' | 'done'>('bet')
  const [message, setMessage] = useState('Jacks or Better — hold winners, draw once')

  const preview = useMemo(() => {
    if (hand.length < 5) return null
    const ev = evaluateHand(hand)
    if (ev.name === 'One Pair' && !pairPays(hand)) return 'Low pair'
    return ev.name
  }, [hand])

  function deal() {
    if (bet < 5 || bet > stats.bankroll) return
    sounds.deal()
    const deck = shuffle(createDeck())
    const cards = deck.slice(0, 5)
    setHand(cards)
    setHeld([false, false, false, false, false])
    setPhase('hold')
    onStats((s) => ({ ...s, bankroll: s.bankroll - bet }))
    setMessage('Hold cards, then Draw')
  }

  function toggle(i: number) {
    if (phase !== 'hold') return
    sounds.click()
    setHeld((h) => h.map((v, idx) => (idx === i ? !v : v)))
  }

  function draw() {
    if (phase !== 'hold') return
    sounds.deal()
    let deck = shuffle(createDeck().filter((c) => !hand.some((h) => h.rank === c.rank && h.suit === c.suit)))
    const next = hand.map((c, i) => {
      if (held[i]) return c
      const card = deck[0]
      deck = deck.slice(1)
      return card
    })
    setHand(next)
    setPhase('done')
    const ev = evaluateHand(next)
    let mult = PAYTABLE[ev.name] ?? 0
    if (ev.name === 'One Pair' && !pairPays(next)) mult = 0
    const won = bet * mult
    onStats((s) => {
      let st = {
        ...s,
        bankroll: s.bankroll + won,
        videoPokerHands: s.videoPokerHands + 1,
        videoPokerWins: s.videoPokerWins + (won > 0 ? 1 : 0),
      }
      return applyWin(st, Math.max(0, won - bet))
    })
    if (won > 0) {
      sounds.win()
      setMessage(`${ev.name} pays ${formatMoney(won)}!`)
    } else {
      sounds.lose()
      setMessage(`${ev.name === 'One Pair' ? 'Low pair' : ev.name} — no payout`)
    }
  }

  return (
    <GameShell
      title="Video Poker"
      subtitle="Jacks or Better · 9/6 pay table"
      bankroll={stats.bankroll}
      onBack={onBack}
      dock={
        phase === 'bet' || phase === 'done' ? (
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
              Deal
            </button>
          </>
        ) : (
          <button type="button" className="btn primary large" onClick={draw}>
            Draw
          </button>
        )
      }
    >
      <div className="felt mini-felt">
        <div className="vp-paytable">
          {Object.entries(PAYTABLE).map(([name, mult]) => (
            <span key={name}>
              {name} <em>{mult}:1</em>
            </span>
          ))}
        </div>
        <div className="card-row center-row vp-hand">
          {hand.length === 0 &&
            Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="card-ghost" />
            ))}
          {hand.map((c, i) => (
            <button
              key={c.id}
              type="button"
              className={`vp-card ${held[i] ? 'held' : ''}`}
              onClick={() => toggle(i)}
              disabled={phase !== 'hold'}
            >
              <PlayingCard card={c} />
              <span>{held[i] ? 'HOLD' : phase === 'hold' ? 'Tap' : SUIT_SYMBOL[c.suit]}</span>
            </button>
          ))}
        </div>
        <p className="felt-banner">
          {message}
          {preview && phase === 'hold' ? ` · Now: ${preview}` : ''}
        </p>
      </div>
    </GameShell>
  )
}
