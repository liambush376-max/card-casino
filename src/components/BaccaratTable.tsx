import { useState } from 'react'
import { type Card, createShoe, RANK_VALUE } from '../lib/cards'
import { applyWin, formatMoney, type CasinoStats } from '../lib/bankroll'
import { sounds } from '../lib/sounds'
import { ChipSelector } from './ChipStack'
import { GameShell } from './GameShell'
import { PlayingCard } from './PlayingCard'

type Side = 'player' | 'banker' | 'tie'

function bacValue(cards: Card[]): number {
  const total = cards.reduce((s, c) => {
    if (c.rank === 'A') return s + 1
    if (['10', 'J', 'Q', 'K'].includes(c.rank)) return s
    return s + RANK_VALUE[c.rank]
  }, 0)
  return total % 10
}

function drawThird(
  player: Card[],
  banker: Card[],
  shoe: Card[],
): { player: Card[]; banker: Card[]; shoe: Card[] } {
  let p = [...player]
  let b = [...banker]
  let s = [...shoe]
  const take = () => {
    if (s.length < 10) s = createShoe(6)
    return s.pop()!
  }
  const pv = bacValue(p)
  const bv = bacValue(b)
  if (pv >= 8 || bv >= 8) return { player: p, banker: b, shoe: s }

  let playerThird: Card | null = null
  if (pv <= 5) {
    playerThird = take()
    p.push(playerThird)
  }

  const bvAfter = bacValue(b)
  if (!playerThird && bvAfter <= 5) b.push(take())
  else if (playerThird) {
    const tv = ['10', 'J', 'Q', 'K'].includes(playerThird.rank)
      ? 0
      : playerThird.rank === 'A'
        ? 1
        : RANK_VALUE[playerThird.rank]
    if (
      (bvAfter <= 2) ||
      (bvAfter === 3 && tv !== 8) ||
      (bvAfter === 4 && tv >= 2 && tv <= 7) ||
      (bvAfter === 5 && tv >= 4 && tv <= 7) ||
      (bvAfter === 6 && (tv === 6 || tv === 7))
    ) {
      b.push(take())
    }
  }
  return { player: p, banker: b, shoe: s }
}

interface Props {
  stats: CasinoStats
  onStats: (next: CasinoStats) => void
  onBack: () => void
}

export function BaccaratTable({ stats, onStats, onBack }: Props) {
  const [shoe, setShoe] = useState(() => createShoe(6))
  const [bet, setBet] = useState(50)
  const [side, setSide] = useState<Side>('player')
  const [player, setPlayer] = useState<Card[]>([])
  const [banker, setBanker] = useState<Card[]>([])
  const [message, setMessage] = useState('Bet Player, Banker, or Tie')

  function deal() {
    if (bet < 5 || bet > stats.bankroll) return
    sounds.deal()
    let s = [...shoe]
    const take = () => {
      if (s.length < 10) s = createShoe(6)
      return s.pop()!
    }
    let p = [take(), take()]
    let b = [take(), take()]
    const drawn = drawThird(p, b, s)
    p = drawn.player
    b = drawn.banker
    s = drawn.shoe
    setPlayer(p)
    setBanker(b)
    setShoe(s)

    const pv = bacValue(p)
    const bv = bacValue(b)
    let won = 0
    let msg = `Player ${pv} · Banker ${bv} — `
    if (pv === bv) {
      if (side === 'tie') {
        won = bet * 9
        msg += `Tie pays ${formatMoney(won)}!`
      } else {
        won = bet
        msg += 'Tie — bet returned'
      }
    } else if (pv > bv && side === 'player') {
      won = bet * 2
      msg += `Player wins ${formatMoney(won)}!`
    } else if (bv > pv && side === 'banker') {
      won = bet + Math.floor(bet * 0.95)
      msg += `Banker wins ${formatMoney(won)}!`
    } else {
      msg += 'You lose'
    }

    let next = {
      ...stats,
      bankroll: stats.bankroll - bet + won,
      baccaratHands: stats.baccaratHands + 1,
      baccaratWins: stats.baccaratWins + (won > bet ? 1 : 0),
    }
    next = applyWin(next, Math.max(0, won - bet))
    onStats(next)
    setMessage(msg)
    if (won > bet) sounds.win()
    else if (won < bet) sounds.lose()
  }

  return (
    <GameShell
      title="Baccarat"
      subtitle="Player · Banker · Tie (8:1)"
      bankroll={stats.bankroll}
      onBack={onBack}
      dock={
        <>
          <div className="bet-kinds">
            {(
              [
                ['player', 'Player'],
                ['banker', 'Banker'],
                ['tie', 'Tie 8:1'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`btn ${side === k ? 'primary' : ''}`}
                onClick={() => setSide(k)}
              >
                {label}
              </button>
            ))}
          </div>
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
      }
    >
      <div className="felt mini-felt bac-felt">
        <div className="hand-slot">
          <div className="zone-label">
            Banker <em>{banker.length ? bacValue(banker) : '—'}</em>
          </div>
          <div className="card-row">
            {banker.map((c, i) => (
              <PlayingCard key={c.id} card={c} dealDelay={i * 80} />
            ))}
          </div>
        </div>
        <p className="felt-banner">{message}</p>
        <div className="hand-slot">
          <div className="zone-label">
            Player <em>{player.length ? bacValue(player) : '—'}</em>
          </div>
          <div className="card-row">
            {player.map((c, i) => (
              <PlayingCard key={c.id} card={c} dealDelay={i * 80} />
            ))}
          </div>
        </div>
      </div>
    </GameShell>
  )
}
