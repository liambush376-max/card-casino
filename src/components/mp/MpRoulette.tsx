import { useState } from 'react'
import { formatMoney, type CasinoStats } from '../../lib/bankroll'
import { type MpRoom } from '../../lib/multiplayer'
import { sounds } from '../../lib/sounds'
import { GameShell } from '../GameShell'

interface Props {
  room: MpRoom
  playerId: string
  update: (fn: (r: MpRoom) => MpRoom) => void
  leave: () => void
  stats: CasinoStats
  onStats: (next: CasinoStats | ((s: CasinoStats) => CasinoStats)) => void
}

const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36])

export function MpRoulette({ room, playerId, update, leave }: Props) {
  const [color, setColor] = useState<'red' | 'black'>('red')
  const [amount, setAmount] = useState(25)
  const bets = (room.payload.bets as Record<string, { color: string; amount: number }> | undefined) ?? {}
  const result = room.payload.result as number | undefined
  const phase = String(room.payload.phase ?? 'betting')

  function place() {
    update((r) => {
      const next = {
        ...((r.payload.bets as Record<string, { color: string; amount: number }>) ?? {}),
      }
      next[playerId] = { color, amount }
      r.payload = { ...r.payload, bets: next, phase: 'betting' }
      r.message = `${Object.keys(next).length} bets in`
      return r
    })
    sounds.chip()
  }

  function spin() {
    update((r) => {
      const land = Math.floor(Math.random() * 37)
      const allBets = (r.payload.bets as Record<string, { color: string; amount: number }>) ?? {}
      const winners: string[] = []
      for (const [id, b] of Object.entries(allBets)) {
        const won =
          land !== 0 &&
          ((b.color === 'red' && RED.has(land)) || (b.color === 'black' && !RED.has(land)))
        if (won) winners.push(r.players.find((p) => p.id === id)?.name ?? id)
      }
      r.payload = { ...r.payload, result: land, phase: 'result' }
      r.message =
        winners.length > 0
          ? `${land} — winners: ${winners.join(', ')}`
          : `${land} — house sweeps`
      return r
    })
    sounds.deal()
  }

  return (
    <GameShell
      title={`Shared Roulette · ${room.code}`}
      subtitle={room.message}
      bankroll={0}
      onBack={leave}
      dock={
        <>
          {phase !== 'result' && (
            <>
              <div className="bet-kinds">
                <button
                  type="button"
                  className={`btn ${color === 'red' ? 'primary' : ''}`}
                  onClick={() => setColor('red')}
                >
                  Red
                </button>
                <button
                  type="button"
                  className={`btn ${color === 'black' ? 'primary' : ''}`}
                  onClick={() => setColor('black')}
                >
                  Black
                </button>
              </div>
              <input
                type="range"
                min={5}
                max={500}
                step={5}
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
              />
              <button type="button" className="btn" onClick={place}>
                Place {formatMoney(amount)}
              </button>
              {room.hostId === playerId && (
                <button type="button" className="btn primary" onClick={spin}>
                  Spin Wheel
                </button>
              )}
            </>
          )}
          {phase === 'result' && room.hostId === playerId && (
            <button
              type="button"
              className="btn primary"
              onClick={() =>
                update((r) => {
                  r.payload = { phase: 'betting', bets: {} }
                  r.message = 'New round — place bets'
                  return r
                })
              }
            >
              New Round
            </button>
          )}
        </>
      }
    >
      <div className="felt mini-felt">
        <div
          className={`roulette-ball ${result === 0 ? 'green' : result != null && RED.has(result) ? 'red' : 'black'}`}
        >
          {result ?? '?'}
        </div>
        <ul className="mp-players">
          {room.players.map((p) => (
            <li key={p.id}>
              <strong>{p.name}</strong>
              <span>
                {bets[p.id]
                  ? `${bets[p.id].color} ${formatMoney(bets[p.id].amount)}`
                  : 'no bet'}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </GameShell>
  )
}
