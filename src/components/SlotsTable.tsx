import { useState } from 'react'
import { applyWin, formatMoney, type CasinoStats } from '../lib/bankroll'
import { sounds } from '../lib/sounds'
import { ChipSelector } from './ChipStack'
import { GameShell } from './GameShell'

const SYMBOLS = ['🍒', '🍋', '🔔', '⭐', '7️⃣', '💎'] as const
const WEIGHTS = [28, 24, 18, 14, 10, 6]

function spinReel(): (typeof SYMBOLS)[number] {
  const total = WEIGHTS.reduce((a, b) => a + b, 0)
  let r = Math.random() * total
  for (let i = 0; i < SYMBOLS.length; i += 1) {
    r -= WEIGHTS[i]
    if (r <= 0) return SYMBOLS[i]
  }
  return SYMBOLS[0]
}

function payout(reels: string[], bet: number): number {
  const [a, b, c] = reels
  if (a === b && b === c) {
    if (a === '💎') return bet * 50
    if (a === '7️⃣') return bet * 25
    if (a === '⭐') return bet * 15
    if (a === '🔔') return bet * 10
    return bet * 6
  }
  if (a === b || b === c || a === c) return bet * 2
  if (reels.includes('🍒')) return Math.floor(bet * 0.5)
  return 0
}

interface Props {
  stats: CasinoStats
  onStats: (next: CasinoStats) => void
  onBack: () => void
}

export function SlotsTable({ stats, onStats, onBack }: Props) {
  const [bet, setBet] = useState(25)
  const [reels, setReels] = useState<string[]>(['⭐', '🔔', '🍒'])
  const [spinning, setSpinning] = useState(false)
  const [message, setMessage] = useState('Three of a kind pays big — cherries poke back')

  function spin() {
    if (spinning || bet < 5 || bet > stats.bankroll) return
    setSpinning(true)
    sounds.chip()
    let next = { ...stats, bankroll: stats.bankroll - bet }
    onStats(next)
    let ticks = 0
    const timer = window.setInterval(() => {
      ticks += 1
      setReels([spinReel(), spinReel(), spinReel()])
      if (ticks > 14) {
        window.clearInterval(timer)
        const final = [spinReel(), spinReel(), spinReel()]
        setReels(final)
        const won = payout(final, bet)
        next = {
          ...next,
          bankroll: next.bankroll + won,
          slotsSpins: next.slotsSpins + 1,
          slotsWins: next.slotsWins + (won > 0 ? 1 : 0),
        }
        next = applyWin(next, Math.max(0, won - bet))
        onStats(next)
        if (won > 0) {
          sounds.win()
          setMessage(`Pays ${formatMoney(won)}!`)
        } else {
          sounds.lose()
          setMessage('No line — try again')
        }
        setSpinning(false)
      }
    }, 80)
  }

  return (
    <GameShell
      title="Lucky Slots"
      subtitle="Triple reel · diamonds jackpot"
      bankroll={stats.bankroll}
      onBack={onBack}
      dock={
        <>
          <ChipSelector
            selected={bet}
            max={stats.bankroll}
            disabled={spinning}
            onAdd={(v) => setBet((b) => Math.min(stats.bankroll, b + v))}
            onClear={() => setBet(0)}
          />
          <button
            type="button"
            className="btn primary large"
            disabled={spinning || bet < 5 || bet > stats.bankroll}
            onClick={spin}
          >
            {spinning ? 'Good luck…' : 'Spin'}
          </button>
        </>
      }
    >
      <div className="felt mini-felt slots-felt">
        <div className="slots-window">
          {reels.map((s, i) => (
            <div key={i} className="slot-reel">
              {s}
            </div>
          ))}
        </div>
        <p className="felt-banner">{message}</p>
      </div>
    </GameShell>
  )
}
