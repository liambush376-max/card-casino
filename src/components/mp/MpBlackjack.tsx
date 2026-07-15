import { useState } from 'react'
import { type CasinoStats } from '../../lib/bankroll'
import { createShoe, RANK_VALUE, type Card } from '../../lib/cards'
import { type MpRoom } from '../../lib/multiplayer'
import { sounds } from '../../lib/sounds'
import { GameShell } from '../GameShell'
import { PlayingCard } from '../PlayingCard'

interface Props {
  room: MpRoom
  playerId: string
  update: (fn: (r: MpRoom) => MpRoom) => void
  leave: () => void
  stats: CasinoStats
  onStats: (next: CasinoStats | ((s: CasinoStats) => CasinoStats)) => void
}

function total(cards: Card[]) {
  let t = 0
  let aces = 0
  for (const c of cards) {
    if (c.rank === 'A') {
      aces += 1
      t += 11
    } else if (['K', 'Q', 'J'].includes(c.rank)) t += 10
    else t += RANK_VALUE[c.rank]
  }
  while (t > 21 && aces) {
    t -= 10
    aces -= 1
  }
  return t
}

export function MpBlackjack({ room, playerId, update, leave }: Props) {
  const [bet] = useState(50)
  const hands = (room.payload.hands as Record<string, Card[]> | undefined) ?? {}
  const dealer = (room.payload.dealer as Card[] | undefined) ?? []
  const turnId = (room.payload.turnId as string) ?? ''
  const phase = String(room.payload.phase ?? 'idle')

  function deal() {
    update((r) => {
      const shoe = createShoe(2)
      const draw = () => shoe.pop()!
      const nextHands: Record<string, Card[]> = {}
      for (const p of r.players) nextHands[p.id] = [draw(), draw()]
      r.payload = {
        shoe,
        hands: nextHands,
        dealer: [draw(), draw()],
        turnId: r.players[0].id,
        phase: 'player',
        bets: Object.fromEntries(r.players.map((p) => [p.id, bet])),
      }
      r.message = `${r.players[0].name}'s turn`
      return r
    })
    sounds.deal()
  }

  function hit() {
    if (turnId !== playerId) return
    update((r) => {
      const shoe = [...((r.payload.shoe as Card[]) ?? [])]
      const handsMap = { ...((r.payload.hands as Record<string, Card[]>) ?? {}) }
      handsMap[playerId] = [...(handsMap[playerId] ?? []), shoe.pop()!]
      r.payload = { ...r.payload, shoe, hands: handsMap }
      if (total(handsMap[playerId]) >= 21) advance(r)
      return r
    })
    sounds.deal()
  }

  function stand() {
    if (turnId !== playerId) return
    update((r) => {
      advance(r)
      return r
    })
    sounds.click()
  }

  function advance(r: MpRoom) {
    const players = r.players
    const idx = players.findIndex((p) => p.id === r.payload.turnId)
    if (idx < players.length - 1) {
      r.payload.turnId = players[idx + 1].id
      r.message = `${players[idx + 1].name}'s turn`
      return
    }
    // dealer
    let shoe = [...((r.payload.shoe as Card[]) ?? [])]
    let d = [...((r.payload.dealer as Card[]) ?? [])]
    while (total(d) < 17) d.push(shoe.pop()!)
    const dt = total(d)
    const results: string[] = []
    const handsMap = (r.payload.hands as Record<string, Card[]>) ?? {}
    for (const p of players) {
      const pt = total(handsMap[p.id] ?? [])
      if (pt > 21) results.push(`${p.name} busts`)
      else if (dt > 21 || pt > dt) results.push(`${p.name} wins`)
      else if (pt === dt) results.push(`${p.name} pushes`)
      else results.push(`${p.name} loses`)
    }
    r.payload = { ...r.payload, shoe, dealer: d, phase: 'done', turnId: '' }
    r.message = results.join(' · ')
  }

  return (
    <GameShell
      title={`Party BJ · ${room.code}`}
      subtitle={room.message}
      bankroll={0}
      onBack={leave}
      dock={
        <>
          {phase === 'idle' && room.hostId === playerId && (
            <button type="button" className="btn primary large" onClick={deal}>
              Deal Round
            </button>
          )}
          {phase === 'done' && room.hostId === playerId && (
            <button
              type="button"
              className="btn primary"
              onClick={() =>
                update((r) => {
                  r.payload = { phase: 'idle' }
                  r.message = 'Ready for next round'
                  return r
                })
              }
            >
              Next Round
            </button>
          )}
          {phase === 'player' && turnId === playerId && (
            <div className="action-row">
              <button type="button" className="btn primary" onClick={hit}>
                Hit
              </button>
              <button type="button" className="btn" onClick={stand}>
                Stand
              </button>
            </div>
          )}
        </>
      }
    >
      <div className="felt mini-felt">
        <div className="zone-label">
          Dealer <em>{dealer.length ? (phase === 'done' ? total(dealer) : '?') : '—'}</em>
        </div>
        <div className="card-row center-row">
          {dealer.map((c, i) => (
            <PlayingCard key={c.id} card={c} faceDown={i === 1 && phase !== 'done'} />
          ))}
        </div>
        <div className="mp-seat-grid">
          {room.players.map((p) => (
            <div key={p.id} className={`seat-card ${p.id === turnId ? 'turn' : ''}`}>
              <strong>
                {p.name} {p.id === playerId ? '(you)' : ''}
              </strong>
              <div className="card-row tight">
                {(hands[p.id] ?? []).map((c) => (
                  <PlayingCard key={c.id} card={c} small />
                ))}
              </div>
              <span>{hands[p.id] ? total(hands[p.id]) : '—'}</span>
            </div>
          ))}
        </div>
      </div>
    </GameShell>
  )
}
