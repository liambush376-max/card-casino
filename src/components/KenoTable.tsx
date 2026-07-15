import { useMemo, useState } from 'react'
import { applyWin, formatMoney, type CasinoStats } from '../lib/bankroll'
import { sounds } from '../lib/sounds'
import { ChipSelector } from './ChipStack'
import { GameShell } from './GameShell'

const PAY: Record<number, Record<number, number>> = {
  1: { 1: 3 },
  2: { 2: 12 },
  3: { 2: 2, 3: 42 },
  4: { 2: 1, 3: 4, 4: 100 },
  5: { 3: 2, 4: 20, 5: 800 },
  6: { 3: 1, 4: 4, 5: 80, 6: 1500 },
  7: { 4: 2, 5: 20, 6: 300, 7: 5000 },
  8: { 4: 1, 5: 8, 6: 100, 7: 1000, 8: 10000 },
}

interface Props {
  stats: CasinoStats
  onStats: (next: CasinoStats) => void
  onBack: () => void
}

export function KenoTable({ stats, onStats, onBack }: Props) {
  const [picks, setPicks] = useState<number[]>([])
  const [drawn, setDrawn] = useState<number[]>([])
  const [bet, setBet] = useState(25)
  const [message, setMessage] = useState('Pick 1–8 numbers, then draw 20')

  const hits = useMemo(
    () => picks.filter((n) => drawn.includes(n)).length,
    [picks, drawn],
  )

  function toggle(n: number) {
    sounds.click()
    setPicks((prev) => {
      if (prev.includes(n)) return prev.filter((x) => x !== n)
      if (prev.length >= 8) return prev
      return [...prev, n].sort((a, b) => a - b)
    })
  }

  function play() {
    if (picks.length < 1 || bet < 5 || bet > stats.bankroll) return
    sounds.deal()
    const pool = Array.from({ length: 80 }, (_, i) => i + 1)
    const result: number[] = []
    while (result.length < 20) {
      const idx = Math.floor(Math.random() * pool.length)
      result.push(pool.splice(idx, 1)[0])
    }
    result.sort((a, b) => a - b)
    setDrawn(result)
    const hit = picks.filter((n) => result.includes(n)).length
    const mult = PAY[picks.length]?.[hit] ?? 0
    const won = bet * mult
    let next = {
      ...stats,
      bankroll: stats.bankroll - bet + won,
      kenoRounds: stats.kenoRounds + 1,
      kenoWins: stats.kenoWins + (won > 0 ? 1 : 0),
    }
    next = applyWin(next, Math.max(0, won - bet))
    onStats(next)
    if (won > 0) {
      sounds.win()
      setMessage(`${hit} hits — pays ${formatMoney(won)} (${mult}:1)`)
    } else {
      sounds.lose()
      setMessage(`${hit} hits — no payout`)
    }
  }

  return (
    <GameShell
      title="Keno"
      subtitle="Pick up to 8 · house draws 20"
      bankroll={stats.bankroll}
      onBack={onBack}
      dock={
        <>
          <ChipSelector
            selected={bet}
            max={stats.bankroll}
            onAdd={(v) => setBet((b) => Math.min(stats.bankroll, b + v))}
            onClear={() => setBet(0)}
          />
          <button type="button" className="btn ghost" onClick={() => setPicks([])}>
            Clear Picks
          </button>
          <button
            type="button"
            className="btn primary large"
            disabled={picks.length < 1 || bet < 5 || bet > stats.bankroll}
            onClick={play}
          >
            Draw
          </button>
        </>
      }
    >
      <div className="felt mini-felt keno-felt">
        <p className="felt-banner">{message}{drawn.length ? ` · Hits ${hits}` : ''}</p>
        <div className="keno-board">
          {Array.from({ length: 80 }, (_, i) => i + 1).map((n) => {
            const picked = picks.includes(n)
            const hit = drawn.includes(n) && picked
            const missed = drawn.includes(n) && !picked
            return (
              <button
                key={n}
                type="button"
                className={`keno-cell ${picked ? 'picked' : ''} ${hit ? 'hit' : ''} ${missed ? 'drawn' : ''}`}
                onClick={() => toggle(n)}
              >
                {n}
              </button>
            )
          })}
        </div>
      </div>
    </GameShell>
  )
}
