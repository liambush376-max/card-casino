import { useMemo, useState } from 'react'
import { formatMoney, type CasinoStats } from '../lib/bankroll'
import { useMultiplayer } from '../hooks/useMultiplayer'
import { roomShareUrl, type MpGameId } from '../lib/multiplayer'
import { sounds } from '../lib/sounds'
import { GameShell } from './GameShell'
import { MpBlackjack } from './mp/MpBlackjack'
import { MpBingo } from './mp/MpBingo'
import { MpPoker } from './mp/MpPoker'
import { MpRoulette } from './mp/MpRoulette'

interface Props {
  stats: CasinoStats
  onStats: (next: CasinoStats | ((s: CasinoStats) => CasinoStats)) => void
  onBack: () => void
}

const GAME_OPTIONS: { id: MpGameId; label: string; blurb: string }[] = [
  { id: 'poker', label: "Party Hold'em", blurb: 'Internet poker with friends' },
  { id: 'blackjack', label: 'Party Blackjack', blurb: 'Shared shoe across the web' },
  { id: 'roulette', label: 'Shared Roulette', blurb: 'Everyone bets · one spin' },
  { id: 'bingo', label: 'Room Bingo', blurb: 'Live ball draws worldwide' },
]

export function MultiplayerHub({ stats, onStats, onBack }: Props) {
  const mp = useMultiplayer(stats.bankroll)
  const [joinCode, setJoinCode] = useState('')
  const [pick, setPick] = useState<MpGameId>('poker')
  const [copied, setCopied] = useState(false)
  const [serverDraft, setServerDraft] = useState(mp.serverUrl)

  const connLabel = useMemo(() => {
    if (mp.conn === 'online') return '● Online'
    if (mp.conn === 'connecting') return '● Connecting…'
    if (mp.conn === 'error') return '● Error'
    return '● Offline'
  }, [mp.conn])

  if (mp.room && mp.room.phase === 'playing') {
    const shared = {
      room: mp.room,
      playerId: mp.playerId,
      update: mp.update,
      leave: mp.leave,
      stats,
      onStats,
    }
    if (mp.room.game === 'poker') return <MpPoker {...shared} />
    if (mp.room.game === 'blackjack') return <MpBlackjack {...shared} />
    if (mp.room.game === 'roulette') return <MpRoulette {...shared} />
    if (mp.room.game === 'bingo') return <MpBingo {...shared} />
  }

  return (
    <GameShell
      title="Multiplayer Lounge"
      subtitle="True online rooms — play with anyone on the internet"
      bankroll={stats.bankroll}
      onBack={() => {
        mp.leave()
        onBack()
      }}
      className="mp-screen"
    >
      <div className="mp-hub">
        <section className="cash-card">
          <div className="conn-row">
            <h3>Connection</h3>
            <span className={`conn-pill conn-${mp.conn}`}>{connLabel}</span>
          </div>
          <p className="cash-meta">{mp.status}</p>
          <label className="field-label">Relay server URL</label>
          <input
            className="text-input"
            value={serverDraft}
            onChange={(e) => setServerDraft(e.target.value)}
            placeholder="ws://localhost:8787 or wss://your-host"
          />
          <div className="action-row wrap">
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                sounds.click()
                mp.setServerUrl(serverDraft)
              }}
            >
              Save & Connect
            </button>
            <button type="button" className="btn" onClick={() => mp.reconnect()}>
              Reconnect
            </button>
          </div>
          <p className="hint">
            Local: run <code>npm.cmd run mp</code> · Friends online: deploy the relay and paste a{' '}
            <code>wss://</code> URL here.
          </p>
        </section>

        <section className="cash-card">
          <h3>Your handle</h3>
          <input
            className="text-input"
            value={mp.name}
            maxLength={16}
            onChange={(e) => mp.setName(e.target.value)}
            placeholder="Display name"
          />
          <p className="cash-meta">
            Buy-in tracks up to {formatMoney(Math.min(stats.bankroll, 10_000))} from your bankroll.
          </p>
        </section>

        {!mp.room && (
          <>
            <section className="cash-card">
              <h3>Host a room</h3>
              <div className="bet-kinds">
                {GAME_OPTIONS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className={`btn ${pick === g.id ? 'primary' : ''}`}
                    onClick={() => setPick(g.id)}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              <p className="hint">{GAME_OPTIONS.find((g) => g.id === pick)?.blurb}</p>
              <button
                type="button"
                className="btn primary wide"
                disabled={mp.conn !== 'online' || stats.bankroll < 100}
                onClick={() => {
                  sounds.click()
                  mp.host(pick)
                }}
              >
                Create Online Room
              </button>
            </section>

            <section className="cash-card">
              <h3>Join with code</h3>
              <input
                className="text-input"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ABCDE"
                maxLength={5}
              />
              <button
                type="button"
                className="btn primary wide"
                disabled={joinCode.length < 4}
                onClick={() => {
                  sounds.click()
                  mp.join(joinCode)
                }}
              >
                Join Online Room
              </button>
              {mp.error && <p className="hint warn">{mp.error}</p>}
            </section>

            <section className="cash-card highlight">
              <h3>How online multiplayer works</h3>
              <ul className="mp-help">
                <li>Start the relay: <code>npm.cmd run mp</code></li>
                <li>Host creates a 5-letter code (or share a join link)</li>
                <li>Friends anywhere join that code on the same relay URL</li>
                <li>For the public internet, deploy <code>server/</code> and use <code>wss://</code></li>
              </ul>
            </section>
          </>
        )}

        {mp.room && mp.room.phase === 'lobby' && (
          <section className="cash-card mp-lobby-card">
            <h3>
              Room <span className="code">{mp.room.code}</span>
            </h3>
            <p className="cash-meta">
              Game: {mp.room.game} · {mp.room.players.length}/6 online
            </p>
            <div className="action-row wrap">
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  const link = roomShareUrl(mp.room!.code)
                  try {
                    await navigator.clipboard.writeText(link)
                    setCopied(true)
                    setTimeout(() => setCopied(false), 1500)
                  } catch {
                    window.prompt('Copy join link', link)
                  }
                }}
              >
                {copied ? 'Link copied!' : 'Copy join link'}
              </button>
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(mp.room!.code)
                    setCopied(true)
                    setTimeout(() => setCopied(false), 1500)
                  } catch {
                    /* ignore */
                  }
                }}
              >
                Copy code
              </button>
            </div>
            <ul className="mp-players">
              {mp.room.players.map((p) => (
                <li key={p.id}>
                  <strong>
                    {p.name} {p.isHost ? '👑' : ''} {p.id === mp.playerId ? '(you)' : ''}
                  </strong>
                  <span>{formatMoney(p.chips)}</span>
                  <em>{p.ready ? 'Ready' : '…'}</em>
                </li>
              ))}
            </ul>
            <div className="action-row wrap">
              <button
                type="button"
                className="btn"
                onClick={() =>
                  mp.update((r) => {
                    const seat = r.players.find((p) => p.id === mp.playerId)
                    if (seat) seat.ready = !seat.ready
                    return r
                  })
                }
              >
                Toggle Ready
              </button>
              {mp.room.hostId === mp.playerId && (
                <button
                  type="button"
                  className="btn primary"
                  disabled={mp.room.players.length < 1}
                  onClick={() => {
                    sounds.win()
                    mp.update((r) => {
                      r.phase = 'playing'
                      r.message = 'Game on!'
                      r.hand = 1
                      r.seed = Math.floor(Math.random() * 1e9)
                      r.payload = { startedAt: Date.now() }
                      return r
                    })
                  }}
                >
                  Start Game
                </button>
              )}
              <button type="button" className="btn danger" onClick={mp.leave}>
                Leave
              </button>
            </div>
          </section>
        )}
      </div>
    </GameShell>
  )
}
