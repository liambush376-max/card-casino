import { useEffect, useMemo } from 'react'
import { type CasinoStats } from '../../lib/bankroll'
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

function makeCard(seed: number) {
  const nums: number[] = []
  let s = seed
  while (nums.length < 24) {
    s = (s * 1664525 + 1013904223) >>> 0
    const n = 1 + (s % 75)
    if (!nums.includes(n)) nums.push(n)
  }
  const card = [...nums.slice(0, 12), 0, ...nums.slice(12)] // free center
  return card
}

export function MpBingo({ room, playerId, update, leave }: Props) {
  const drawn = (room.payload.drawn as number[] | undefined) ?? []
  const cards =
    (room.payload.cards as Record<string, number[]> | undefined) ?? {}
  const myCard = cards[playerId] ?? makeCard(room.seed + playerId.length)

  const marked = useMemo(
    () => new Set([...drawn, 0]),
    [drawn],
  )

  const bingo = useMemo(() => {
    const grid = myCard
    const lines = [
      [0, 1, 2, 3, 4],
      [5, 6, 7, 8, 9],
      [10, 11, 12, 13, 14],
      [15, 16, 17, 18, 19],
      [20, 21, 22, 23, 24],
      [0, 5, 10, 15, 20],
      [1, 6, 11, 16, 21],
      [2, 7, 12, 17, 22],
      [3, 8, 13, 18, 23],
      [4, 9, 14, 19, 24],
      [0, 6, 12, 18, 24],
      [4, 8, 12, 16, 20],
    ]
    return lines.some((line) => line.every((i) => marked.has(grid[i])))
  }, [myCard, marked])

  function ensureCard() {
    update((r) => {
      const next = { ...((r.payload.cards as Record<string, number[]>) ?? {}) }
      if (!next[playerId]) next[playerId] = makeCard(r.seed + playerId.charCodeAt(2))
      r.payload = { ...r.payload, cards: next }
      return r
    })
  }

  useEffect(() => {
    ensureCard()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function drawBall() {
    update((r) => {
      const have = new Set((r.payload.drawn as number[]) ?? [])
      let n = 1 + Math.floor(Math.random() * 75)
      let guard = 0
      while (have.has(n) && guard < 80) {
        n = 1 + Math.floor(Math.random() * 75)
        guard += 1
      }
      const drawnNext = [...have, n]
      r.payload = { ...r.payload, drawn: drawnNext }
      r.message = `Ball ${n} · ${drawnNext.length} drawn`
      return r
    })
    sounds.deal()
  }

  return (
    <GameShell
      title={`Room Bingo · ${room.code}`}
      subtitle={room.message || 'Host draws balls — mark your card'}
      bankroll={0}
      onBack={leave}
      dock={
        <>
          {room.hostId === playerId && (
            <button type="button" className="btn primary large" onClick={drawBall}>
              Draw Ball
            </button>
          )}
          {bingo && <span className="hint warn">BINGO!</span>}
          {room.hostId === playerId && (
            <button
              type="button"
              className="btn"
              onClick={() =>
                update((r) => {
                  r.payload = { ...r.payload, drawn: [], cards: {} }
                  r.seed = Math.floor(Math.random() * 1e9)
                  r.message = 'Fresh cards — new game'
                  return r
                })
              }
            >
              Reset
            </button>
          )}
        </>
      }
    >
      <div className="felt mini-felt">
        <p className="felt-banner">
          Last ball: {drawn[drawn.length - 1] ?? '—'} · Total {drawn.length}
        </p>
        <div className="bingo-card">
          {myCard.map((n, i) => (
            <div
              key={`${n}-${i}`}
              className={`bingo-cell ${marked.has(n) ? 'hit' : ''}`}
            >
              {n === 0 ? '★' : n}
            </div>
          ))}
        </div>
      </div>
    </GameShell>
  )
}
