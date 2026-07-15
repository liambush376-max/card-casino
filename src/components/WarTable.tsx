import { useState } from 'react'
import { type Card, createDeck, RANK_VALUE, shuffle } from '../lib/cards'
import { applyWin, formatMoney, type CasinoStats } from '../lib/bankroll'
import { sounds } from '../lib/sounds'
import { ChipSelector } from './ChipStack'
import { GameShell } from './GameShell'
import { PlayingCard } from './PlayingCard'

interface Props {
  stats: CasinoStats
  onStats: (next: CasinoStats) => void
  onBack: () => void
}

export function WarTable({ stats, onStats, onBack }: Props) {
  const [deck, setDeck] = useState(() => shuffle(createDeck()))
  const [bet, setBet] = useState(25)
  const [player, setPlayer] = useState<Card | null>(null)
  const [dealer, setDealer] = useState<Card | null>(null)
  const [warOffer, setWarOffer] = useState(false)
  const [message, setMessage] = useState('Highest card wins — ties go to war')

  function take(d: Card[]): [Card, Card[]] {
    let next = d
    if (next.length < 6) next = shuffle(createDeck())
    const card = next[next.length - 1]
    return [card, next.slice(0, -1)]
  }

  function deal() {
    if (bet < 5 || bet > stats.bankroll) return
    sounds.deal()
    let d = deck
    let p: Card
    let h: Card
    ;[p, d] = take(d)
    ;[h, d] = take(d)
    setDeck(d)
    setPlayer(p)
    setDealer(h)
    setWarOffer(false)

    const pv = RANK_VALUE[p.rank]
    const hv = RANK_VALUE[h.rank]
    if (pv > hv) {
      finish(bet * 2, `You win with ${p.rank} over ${h.rank}`, true)
    } else if (pv < hv) {
      finish(0, `Dealer ${h.rank} beats your ${p.rank}`, false)
    } else {
      setWarOffer(true)
      setMessage(`War! Surrender half or go to war (+${formatMoney(bet)})`)
      onStats({ ...stats, bankroll: stats.bankroll - bet })
    }
  }

  function finish(returned: number, msg: string, alreadyCharged: boolean) {
    const stake = alreadyCharged ? 0 : bet
    let next = {
      ...stats,
      bankroll: stats.bankroll - stake + returned,
      warHands: stats.warHands + 1,
      warWins: stats.warWins + (returned > bet ? 1 : 0),
    }
    next = applyWin(next, Math.max(0, returned - bet))
    onStats(next)
    setMessage(msg)
    if (returned > bet) sounds.win()
    else if (returned < bet) sounds.lose()
  }

  function surrender() {
    // half bet already removed → return half of original = bet/2 total loss of bet/2
    // bankroll currently stats after -bet; give back floor(bet/2)
    const back = Math.floor(bet / 2)
    let next = {
      ...stats,
      bankroll: stats.bankroll + back,
      warHands: stats.warHands + 1,
    }
    onStats(next)
    setWarOffer(false)
    setMessage(`Surrendered — got ${formatMoney(back)} back`)
    sounds.fold()
  }

  function goToWar() {
    if (stats.bankroll < bet) return
    sounds.chip()
    let nextBank = stats.bankroll - bet
    let d = deck
    // burn 3 each (visual skipped) then reveal
    for (let i = 0; i < 6; i += 1) {
      ;[, d] = take(d)
    }
    let p: Card
    let h: Card
    ;[p, d] = take(d)
    ;[h, d] = take(d)
    setDeck(d)
    setPlayer(p)
    setDealer(h)
    setWarOffer(false)
    const pv = RANK_VALUE[p.rank]
    const hv = RANK_VALUE[h.rank]
    // total wagered 2*bet (first already taken). Win pays 2*bet on war stake + original returns net +original bet roughly: casino war often pays even money on war bet only.
    // Simple: if win, return 3*bet (get both bets back + win 1); if lose 0 more; if tie push war bet
    let returned = 0
    let msg = ''
    if (pv > hv) {
      returned = bet * 3
      msg = `War won! ${p.rank} beats ${h.rank}`
      sounds.win()
    } else if (pv < hv) {
      returned = 0
      msg = `War lost — ${h.rank} over ${p.rank}`
      sounds.lose()
    } else {
      returned = bet
      msg = 'Second tie — war bet pushed'
    }
    let next = {
      ...stats,
      bankroll: nextBank + returned,
      warHands: stats.warHands + 1,
      warWins: stats.warWins + (pv > hv ? 1 : 0),
    }
    next = applyWin(next, Math.max(0, returned - bet * 2))
    onStats(next)
    setMessage(msg)
  }

  return (
    <GameShell
      title="Casino War"
      subtitle="Highest card wins · ties go to war"
      bankroll={stats.bankroll}
      onBack={onBack}
      dock={
        warOffer ? (
          <div className="action-row wrap">
            <button type="button" className="btn danger" onClick={surrender}>
              Surrender Half
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={stats.bankroll < bet}
              onClick={goToWar}
            >
              Go to War (+{formatMoney(bet)})
            </button>
          </div>
        ) : (
          <>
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
        )
      }
    >
      <div className="felt mini-felt war-felt">
        <div className="war-vs">
          <div>
            <div className="zone-label">Dealer</div>
            {dealer ? <PlayingCard card={dealer} /> : <div className="card-ghost" />}
          </div>
          <span className="vs">VS</span>
          <div>
            <div className="zone-label">You</div>
            {player ? <PlayingCard card={player} /> : <div className="card-ghost" />}
          </div>
        </div>
        <p className="felt-banner">{message}</p>
      </div>
    </GameShell>
  )
}
