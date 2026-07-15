import { useMemo, useState } from 'react'
import { formatMoney, type CasinoStats } from '../../lib/bankroll'
import { createDeck, shuffle, type Card } from '../../lib/cards'
import { evaluateHand } from '../../lib/pokerEval'
import { mulberry32, type MpRoom } from '../../lib/multiplayer'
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

type Seat = {
  id: string
  name: string
  hole: Card[]
  folded: boolean
  bet: number
}

function seededShuffle<T>(items: T[], seed: number): T[] {
  const rand = mulberry32(seed)
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export function MpPoker({ room, playerId, update, leave }: Props) {
  const [bet, setBet] = useState(50)
  const seats = (room.payload.seats as Seat[] | undefined) ?? []
  const community = (room.payload.community as Card[] | undefined) ?? []
  const turnId = (room.payload.turnId as string | undefined) ?? room.players[0]?.id
  const isTurn = turnId === playerId
  const me = seats.find((s) => s.id === playerId)

  const myRank = useMemo(() => {
    if (!me || me.hole.length < 2 || community.length < 3) return null
    return evaluateHand([...me.hole, ...community])
  }, [me, community])

  function dealHand() {
    update((r) => {
      const deck = seededShuffle(createDeck(), r.seed + r.hand)
      const nextSeats: Seat[] = r.players.map((p) => ({
        id: p.id,
        name: p.name,
        hole: [deck.pop()!, deck.pop()!],
        folded: false,
        bet: 25,
      }))
      r.pot = nextSeats.length * 25
      r.payload = {
        ...r.payload,
        seats: nextSeats,
        community: [],
        deckLeft: deck.length,
        deck: deck.slice(-20), // keep a short stub for board runout in payload
        fullDeck: deck,
        turnId: nextSeats[0]?.id,
        street: 'preflop',
      }
      r.message = 'Party poker — take turns betting or checking'
      return r
    })
    sounds.deal()
  }

  function act(fold: boolean) {
    if (!isTurn) return
    update((r) => {
      const list = [...((r.payload.seats as Seat[]) ?? [])]
      const idx = list.findIndex((s) => s.id === playerId)
      if (idx < 0) return r
      if (fold) {
        list[idx] = { ...list[idx], folded: true }
        sounds.fold()
      } else {
        const pay = Math.min(bet, 500)
        list[idx] = { ...list[idx], bet: list[idx].bet + pay }
        r.pot += pay
        sounds.chip()
      }
      const alive = list.filter((s) => !s.folded)
      const nextIdx = (() => {
        for (let step = 1; step <= list.length; step += 1) {
          const j = (idx + step) % list.length
          if (!list[j].folded) return j
        }
        return idx
      })()

      let community = [...((r.payload.community as Card[]) ?? [])]
      let street = String(r.payload.street ?? 'preflop')
      const deck = [...((r.payload.fullDeck as Card[]) ?? shuffle(createDeck()))]

      // After everyone acts once, advance board (simple party rules)
      const actedRound = alive.every((s) => s.bet >= (r.payload.minBet as number) || s.folded)
      const minBet = Math.max(...list.map((s) => s.bet), 25)
      r.payload.minBet = minBet

      if (actedRound || fold) {
        // simplified: host/any advance when only one left or after checks around using street counter
      }

      if (alive.length === 1) {
        r.message = `${alive[0].name} wins $${r.pot}`
        r.payload = { ...r.payload, seats: list, community, street: 'done', turnId: '' }
        r.pot = 0
        return r
      }

      // Auto-board when current player checks and we've looped
      if (!fold && street === 'preflop' && idx === list.length - 1) {
        community = [deck.pop()!, deck.pop()!, deck.pop()!]
        street = 'flop'
      } else if (!fold && street === 'flop' && idx === list.length - 1) {
        community = [...community, deck.pop()!]
        street = 'turn'
      } else if (!fold && street === 'turn' && idx === list.length - 1) {
        community = [...community, deck.pop()!]
        street = 'river'
      } else if (!fold && street === 'river' && idx === list.length - 1) {
        const ranked = alive.map((s) => ({
          s,
          h: evaluateHand([...s.hole, ...community]),
        }))
        ranked.sort((a, b) => b.h.rank - a.h.rank || b.h.kickers[0] - a.h.kickers[0])
        r.message = `${ranked[0].s.name} wins pot with ${ranked[0].h.name}`
        street = 'done'
        r.payload = {
          ...r.payload,
          seats: list,
          community,
          fullDeck: deck,
          street,
          turnId: '',
        }
        sounds.win()
        return r
      }

      r.payload = {
        ...r.payload,
        seats: list,
        community,
        fullDeck: deck,
        street,
        turnId: list[nextIdx].id,
      }
      r.message = `${list[nextIdx].name}'s turn`
      return r
    })
  }

  return (
    <GameShell
      title={`Party Poker · ${room.code}`}
      subtitle={room.message}
      bankroll={me?.bet ? 0 : 0}
      onBack={leave}
      dock={
        <>
          {seats.length === 0 && room.hostId === playerId && (
            <button type="button" className="btn primary large" onClick={dealHand}>
              Deal Hand
            </button>
          )}
          {seats.length > 0 && String(room.payload.street) === 'done' && room.hostId === playerId && (
            <button
              type="button"
              className="btn primary large"
              onClick={() => {
                update((r) => {
                  r.hand += 1
                  r.seed = Math.floor(Math.random() * 1e9)
                  r.payload = { ...r.payload, seats: [], community: [], street: 'preflop' }
                  r.message = 'Next hand ready'
                  return r
                })
              }}
            >
              Next Hand
            </button>
          )}
          {isTurn && seats.length > 0 && String(room.payload.street) !== 'done' && (
            <div className="action-row wrap">
              <button type="button" className="btn danger" onClick={() => act(true)}>
                Fold
              </button>
              <button type="button" className="btn" onClick={() => act(false)}>
                Call/Bet ${bet}
              </button>
              <input
                type="range"
                min={25}
                max={500}
                step={25}
                value={bet}
                onChange={(e) => setBet(Number(e.target.value))}
              />
            </div>
          )}
          {!isTurn && seats.length > 0 && String(room.payload.street) !== 'done' && (
            <p className="hint">Waiting for {seats.find((s) => s.id === turnId)?.name}…</p>
          )}
        </>
      }
    >
      <div className="felt mini-felt">
        <div className="pot-display">
          <span>Pot</span>
          <strong>{formatMoney(room.pot)}</strong>
        </div>
        <div className="card-row center-row">
          {community.map((c) => (
            <PlayingCard key={c.id} card={c} />
          ))}
        </div>
        <div className="mp-seat-grid">
          {seats.map((s) => (
            <div
              key={s.id}
              className={`seat-card ${s.folded ? 'folded' : ''} ${s.id === turnId ? 'turn' : ''}`}
            >
              <strong>
                {s.name} {s.id === playerId ? '(you)' : ''}
              </strong>
              <div className="card-row tight">
                {s.hole.map((c) => (
                  <PlayingCard
                    key={c.id}
                    card={c}
                    faceDown={s.id !== playerId && String(room.payload.street) !== 'done'}
                    small
                  />
                ))}
              </div>
              <span>Bet {formatMoney(s.bet)}</span>
            </div>
          ))}
        </div>
        {myRank && <p className="your-strength">Your best: {myRank.name}</p>}
      </div>
    </GameShell>
  )
}
