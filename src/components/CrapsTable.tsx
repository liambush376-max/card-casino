import { useState } from 'react'
import { applyWin, type CasinoStats } from '../lib/bankroll'
import { sounds } from '../lib/sounds'
import { ChipSelector } from './ChipStack'
import { GameShell } from './GameShell'

type Phase = 'comeout' | 'point'

function rollDice(): [number, number] {
  return [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]
}

interface Props {
  stats: CasinoStats
  onStats: (next: CasinoStats | ((s: CasinoStats) => CasinoStats)) => void
  onBack: () => void
}

export function CrapsTable({ stats, onStats, onBack }: Props) {
  const [bet, setBet] = useState(25)
  const [phase, setPhase] = useState<Phase>('comeout')
  const [point, setPoint] = useState<number | null>(null)
  const [dice, setDice] = useState<[number, number] | null>(null)
  const [message, setMessage] = useState('Pass line — 7/11 win, 2/3/12 crap out')
  const [wager, setWager] = useState(0)

  function settle(returned: number, msg: string, win: boolean) {
    const stake = wager || bet
    onStats((s) => {
      let next = {
        ...s,
        bankroll: s.bankroll + returned,
        crapsRounds: s.crapsRounds + 1,
        crapsWins: s.crapsWins + (win ? 1 : 0),
      }
      return applyWin(next, Math.max(0, returned - stake))
    })
    setMessage(msg)
    setPhase('comeout')
    setPoint(null)
    setWager(0)
    if (win) sounds.win()
    else sounds.lose()
  }

  function shoot() {
    if (wager === 0) {
      if (bet < 5 || bet > stats.bankroll) return
      onStats((s) => ({ ...s, bankroll: s.bankroll - bet }))
      setWager(bet)
      sounds.chip()
    }
    sounds.deal()
    const [a, b] = rollDice()
    const total = a + b
    setDice([a, b])

    if (phase === 'comeout' && wager === 0) {
      // first press: wager just set; phase still comeout
    }

    if (phase === 'comeout') {
      if (total === 7 || total === 11) {
        settle(bet * 2, `Come-out ${total} — Pass wins!`, true)
      } else if (total === 2 || total === 3 || total === 12) {
        settle(0, `Craps ${total} — Pass loses`, false)
      } else {
        setPoint(total)
        setPhase('point')
        setMessage(`Point is ${total} — hit it before 7`)
      }
      return
    }

    if (total === point) {
      settle(wager * 2, `Hit point ${point} — Pass wins!`, true)
    } else if (total === 7) {
      settle(0, 'Seven-out — Pass loses', false)
    } else {
      setMessage(`Rolled ${total} — still hunting ${point}`)
    }
  }

  return (
    <GameShell
      title="Craps"
      subtitle="Pass line only · classic come-out"
      bankroll={stats.bankroll}
      onBack={onBack}
      dock={
        <>
          {wager === 0 && (
            <ChipSelector
              selected={bet}
              max={stats.bankroll}
              onAdd={(v) => setBet((b) => Math.min(stats.bankroll, b + v))}
              onClear={() => setBet(0)}
            />
          )}
          <button
            type="button"
            className="btn primary large"
            disabled={wager === 0 && (bet < 5 || bet > stats.bankroll)}
            onClick={shoot}
          >
            {wager === 0 ? 'Bet Pass & Roll' : 'Roll'}
          </button>
        </>
      }
    >
      <div className="felt mini-felt craps-felt">
        <div className="dice-row">
          {dice ? (
            <>
              <div className="die">{dice[0]}</div>
              <div className="die">{dice[1]}</div>
              <strong className="dice-total">{dice[0] + dice[1]}</strong>
            </>
          ) : (
            <div className="board-placeholder">Roll the bones</div>
          )}
        </div>
        <p className="felt-banner">{message}</p>
        {point && <p className="hint">Point: {point}</p>}
      </div>
    </GameShell>
  )
}
