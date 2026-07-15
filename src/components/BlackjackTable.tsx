import { useMemo, useState } from 'react'
import {
  canSplit,
  chipsReturned,
  createBlackjack,
  dealBlackjack,
  declineInsurance,
  doubleDown,
  handProfit,
  handValue,
  hit,
  isBlackjack,
  split,
  stand,
  surrender,
  takeInsurance,
  type BlackjackState,
} from '../lib/blackjack'
import { formatMoney, type CasinoStats } from '../lib/bankroll'
import { sounds } from '../lib/sounds'
import { ChipSelector } from './ChipStack'
import { PlayingCard } from './PlayingCard'

interface Props {
  stats: CasinoStats
  onStats: (next: CasinoStats) => void
  onBack: () => void
}

export function BlackjackTable({ stats, onStats, onBack }: Props) {
  const [game, setGame] = useState<BlackjackState>(() =>
    createBlackjack(stats.bankroll),
  )
  const [bet, setBet] = useState(50)
  const [pendingBankroll, setPendingBankroll] = useState(stats.bankroll)

  const active = game.playerHands[game.activeHand]
  const playerTotal = active ? handValue(active.cards) : null
  const dealerShown = useMemo(() => {
    if (game.dealerHoleHidden) {
      return game.dealer[0] ? handValue([game.dealer[0]]).total : 0
    }
    return handValue(game.dealer).total
  }, [game.dealer, game.dealerHoleHidden])

  function commitStats(patch: Partial<CasinoStats>) {
    const next = { ...stats, ...patch }
    next.highWater = Math.max(next.highWater, next.bankroll)
    onStats(next)
  }

  function deal() {
    if (bet < 5 || bet > pendingBankroll) return
    sounds.chip()
    sounds.deal()
    const afterBet = pendingBankroll - bet
    setPendingBankroll(afterBet)
    commitStats({ bankroll: afterBet })
    setGame(dealBlackjack(game, bet))
  }

  function finishRound(next: BlackjackState, bankrollNow: number) {
    const returned = chipsReturned(next)
    const profit = handProfit(next)
    const newBankroll = bankrollNow + returned
    setPendingBankroll(newBankroll)
    commitStats({
      bankroll: newBankroll,
      blackjackHands: stats.blackjackHands + 1,
      blackjackWins: stats.blackjackWins + (profit > 0 ? 1 : 0),
      biggestWin: Math.max(stats.biggestWin, Math.max(0, profit)),
    })
    if (profit > 0) sounds.win()
    else if (profit < 0) sounds.lose()
    setGame(next)
  }

  function onHit() {
    sounds.deal()
    const next = hit(game)
    if (next.phase === 'settled') finishRound(next, pendingBankroll)
    else setGame(next)
  }

  function onStand() {
    sounds.click()
    const next = stand(game)
    if (next.phase === 'settled') finishRound(next, pendingBankroll)
    else setGame(next)
  }

  function onDouble() {
    const { state: next, cost } = doubleDown(game, pendingBankroll)
    if (cost === 0) return
    sounds.chip()
    const bank = pendingBankroll - cost
    setPendingBankroll(bank)
    commitStats({ bankroll: bank })
    if (next.phase === 'settled') finishRound(next, bank)
    else setGame(next)
  }

  function onSplit() {
    const { state: next, cost } = split(game, pendingBankroll)
    if (cost === 0) return
    sounds.chip()
    const bank = pendingBankroll - cost
    setPendingBankroll(bank)
    commitStats({ bankroll: bank })
    if (next.phase === 'settled') finishRound(next, bank)
    else setGame(next)
  }

  function onSurrender() {
    sounds.fold()
    const next = surrender(game)
    if (next.phase === 'settled') finishRound(next, pendingBankroll)
    else setGame(next)
  }

  function onInsurance(yes: boolean) {
    if (!yes) {
      const next = declineInsurance(game)
      if (next.phase === 'settled') finishRound(next, pendingBankroll)
      else setGame(next)
      return
    }
    const { state: next, cost } = takeInsurance(game, pendingBankroll)
    const bank = pendingBankroll - cost
    setPendingBankroll(bank)
    commitStats({ bankroll: bank })
    if (next.phase === 'settled') finishRound(next, bank)
    else setGame(next)
  }

  function nextRound() {
    sounds.click()
    setGame({
      ...createBlackjack(pendingBankroll),
      shoe: game.shoe.length > 40 ? game.shoe : createBlackjack().shoe,
      message: 'Place your next bet',
    })
  }

  return (
    <div className="table-screen blackjack-screen">
      <div className="table-topbar">
        <button type="button" className="btn ghost" onClick={onBack}>
          ← Lobby
        </button>
        <div className="table-title">
          <h2>Blackjack</h2>
          <span>Dealer hits soft 17 · BJ 3:2</span>
        </div>
        <div className="bank-pill">{formatMoney(pendingBankroll)}</div>
      </div>

      <div className="felt blackjack-felt">
        <div className="dealer-zone">
          <div className="zone-label">
            Dealer {game.dealer.length > 0 && <em>{dealerShown}{game.dealerHoleHidden ? '+' : ''}</em>}
          </div>
          <div className="card-row">
            {game.dealer.map((card, i) => (
              <PlayingCard
                key={card.id}
                card={card}
                faceDown={i === 1 && game.dealerHoleHidden}
                dealDelay={i * 80}
              />
            ))}
          </div>
        </div>

        <div className="felt-banner">{game.message}</div>

        <div className="player-zone">
          {game.playerHands.length === 0 ? (
            <div className="empty-hands">Choose chips, then deal</div>
          ) : (
            game.playerHands.map((hand, idx) => {
              const hv = handValue(hand.cards)
              return (
                <div
                  key={idx}
                  className={`hand-slot ${idx === game.activeHand && game.phase === 'player' ? 'active' : ''} ${hand.surrendered ? 'surrendered' : ''}`}
                >
                  <div className="zone-label">
                    Hand {idx + 1} · ${hand.bet}
                    <em>
                      {hand.surrendered
                        ? 'Surrender'
                        : isBlackjack(hand.cards) && !hand.fromSplit
                          ? 'Blackjack'
                          : hv.total}
                      {hv.soft && hv.total < 21 ? ' soft' : ''}
                    </em>
                  </div>
                  <div className="card-row">
                    {hand.cards.map((card, i) => (
                      <PlayingCard key={card.id} card={card} dealDelay={i * 70} />
                    ))}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>

      <div className="action-dock">
        {game.phase === 'betting' && (
          <>
            <ChipSelector
              selected={bet}
              max={pendingBankroll}
              onAdd={(v) => {
                sounds.chip()
                setBet((b) => Math.min(pendingBankroll, b + v))
              }}
              onClear={() => setBet(0)}
            />
            <button
              type="button"
              className="btn primary large"
              disabled={bet < 5 || bet > pendingBankroll || pendingBankroll < 5}
              onClick={deal}
            >
              Deal
            </button>
          </>
        )}

        {game.phase === 'insurance' && (
          <div className="action-row">
            <button type="button" className="btn primary" onClick={() => onInsurance(true)}>
              Insurance (${Math.floor((game.playerHands[0]?.bet ?? 0) / 2)})
            </button>
            <button type="button" className="btn" onClick={() => onInsurance(false)}>
              No Insurance
            </button>
          </div>
        )}

        {game.phase === 'player' && active && (
          <div className="action-row wrap">
            <button type="button" className="btn primary" onClick={onHit}>
              Hit
            </button>
            <button type="button" className="btn" onClick={onStand}>
              Stand
            </button>
            <button
              type="button"
              className="btn"
              disabled={active.cards.length !== 2 || active.bet > pendingBankroll}
              onClick={onDouble}
            >
              Double
            </button>
            <button
              type="button"
              className="btn"
              disabled={!canSplit(game, pendingBankroll)}
              onClick={onSplit}
            >
              Split
            </button>
            <button
              type="button"
              className="btn danger"
              disabled={active.cards.length !== 2 || active.fromSplit}
              onClick={onSurrender}
            >
              Surrender
            </button>
            {playerTotal && (
              <span className="hint">
                Showing {playerTotal.total}
                {playerTotal.soft ? ' soft' : ''}
              </span>
            )}
          </div>
        )}

        {game.phase === 'settled' && (
          <div className="action-row">
            <button type="button" className="btn primary large" onClick={nextRound}>
              Next Hand
            </button>
            <span className="hint">
              Returned {formatMoney(game.lastPayout)}
            </span>
          </div>
        )}

        {pendingBankroll < 5 && game.phase === 'betting' && (
          <p className="hint warn">Bankroll too low — reset from the lobby.</p>
        )}
      </div>
    </div>
  )
}
