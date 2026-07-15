import { useState } from 'react'
import { applyWin, formatMoney, type CasinoStats } from '../lib/bankroll'
import { sounds } from '../lib/sounds'
import { ChipSelector } from './ChipStack'
import { GameShell } from './GameShell'

type BetKind = 'straight' | 'red' | 'black' | 'even' | 'odd' | 'low' | 'high' | 'dozen'

const RED = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
])

interface Props {
  stats: CasinoStats
  onStats: (next: CasinoStats) => void
  onBack: () => void
}

export function RouletteTable({ stats, onStats, onBack }: Props) {
  const [bet, setBet] = useState(25)
  const [kind, setKind] = useState<BetKind>('red')
  const [number, setNumber] = useState(17)
  const [result, setResult] = useState<number | null>(null)
  const [message, setMessage] = useState('Place a bet on European roulette')
  const [spinning, setSpinning] = useState(false)

  function payout(n: number): number {
    if (kind === 'straight') return n === number ? bet * 36 : 0
    if (n === 0) return 0
    if (kind === 'red') return RED.has(n) ? bet * 2 : 0
    if (kind === 'black') return !RED.has(n) ? bet * 2 : 0
    if (kind === 'even') return n % 2 === 0 ? bet * 2 : 0
    if (kind === 'odd') return n % 2 === 1 ? bet * 2 : 0
    if (kind === 'low') return n >= 1 && n <= 18 ? bet * 2 : 0
    if (kind === 'high') return n >= 19 && n <= 36 ? bet * 2 : 0
    if (kind === 'dozen') {
      const d = Math.ceil(number / 12)
      const land = Math.ceil(n / 12)
      return land === d ? bet * 3 : 0
    }
    return 0
  }

  function spin() {
    if (spinning || bet < 5 || bet > stats.bankroll) return
    setSpinning(true)
    sounds.chip()
    let next = { ...stats, bankroll: stats.bankroll - bet }
    onStats(next)
    let ticks = 0
    const timer = window.setInterval(() => {
      ticks += 1
      setResult(Math.floor(Math.random() * 37))
      if (ticks > 18) {
        window.clearInterval(timer)
        const land = Math.floor(Math.random() * 37)
        setResult(land)
        const won = payout(land)
        const profit = won - bet
        next = {
          ...next,
          bankroll: next.bankroll + won,
          rouletteSpins: next.rouletteSpins + 1,
          rouletteWins: next.rouletteWins + (won > 0 ? 1 : 0),
        }
        next = applyWin(next, Math.max(0, profit))
        onStats(next)
        const color = land === 0 ? 'green' : RED.has(land) ? 'red' : 'black'
        if (won > 0) {
          sounds.win()
          setMessage(`${land} ${color} — you win ${formatMoney(won)}!`)
        } else {
          sounds.lose()
          setMessage(`${land} ${color} — house takes the bet`)
        }
        setSpinning(false)
      }
    }, 70)
  }

  return (
    <GameShell
      title="Roulette"
      subtitle="European wheel · single zero"
      bankroll={stats.bankroll}
      onBack={onBack}
      className="roulette-screen"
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
            {spinning ? 'Spinning…' : 'Spin'}
          </button>
        </>
      }
    >
      <div className="felt mini-felt">
        <div
          className={`roulette-ball ${result === 0 ? 'green' : result !== null && RED.has(result) ? 'red' : 'black'}`}
        >
          {result === null ? '?' : result}
        </div>
        <p className="felt-banner">{message}</p>
        <div className="bet-kinds">
          {(
            [
              ['red', 'Red'],
              ['black', 'Black'],
              ['even', 'Even'],
              ['odd', 'Odd'],
              ['low', '1–18'],
              ['high', '19–36'],
              ['dozen', 'Dozen'],
              ['straight', 'Straight'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={`btn ${kind === k ? 'primary' : ''}`}
              onClick={() => setKind(k)}
              disabled={spinning}
            >
              {label}
            </button>
          ))}
        </div>
        {(kind === 'straight' || kind === 'dozen') && (
          <label className="raise-slider center-slider">
            <span>
              {kind === 'straight' ? `Number ${number}` : `Dozen ${Math.ceil(number / 12)}`}
            </span>
            <input
              type="range"
              min={1}
              max={36}
              value={number}
              disabled={spinning}
              onChange={(e) => setNumber(Number(e.target.value))}
            />
          </label>
        )}
      </div>
    </GameShell>
  )
}
