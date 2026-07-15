import { useEffect, useState } from 'react'
import {
  BAILOUT_AMOUNT,
  BROKE_THRESHOLD,
  DAILY_BONUS,
  DAILY_BONUS_BROKE,
  MAX_LOAN,
  formatCountdown,
  formatMoney,
  softRescue,
  type CasinoStats,
} from '../lib/bankroll'
import {
  bailoutReadyIn,
  canBailout,
  canClaimDaily,
  canSpinWheel,
  claimBailout,
  claimDaily,
  convertComps,
  dailyReadyIn,
  repayLoan,
  scratchTicket,
  spinWheel,
  takeLoan,
  wheelReadyIn,
} from '../lib/cashOffice'
import { sounds } from '../lib/sounds'
import { GameShell } from './GameShell'

interface Props {
  stats: CasinoStats
  onStats: (next: CasinoStats) => void
  onBack: () => void
}

export function CashOffice({ stats, onStats, onBack }: Props) {
  const [now, setNow] = useState(Date.now())
  const [loanAmt, setLoanAmt] = useState(500)
  const [flash, setFlash] = useState('')
  const [wheelLabel, setWheelLabel] = useState<string | null>(null)

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [])

  function bang(msg: string, win = false) {
    setFlash(msg)
    if (win) sounds.win()
    else sounds.chip()
  }

  const broke = stats.bankroll < BROKE_THRESHOLD

  return (
    <GameShell
      title="Cash Office"
      subtitle="Bonuses, loans, scratchers & the fortune wheel"
      bankroll={stats.bankroll}
      onBack={onBack}
      className="cash-screen"
    >
      <div className="cash-office">
        {broke && (
          <div className="broke-banner">
            You&apos;re nearly out of chips — claim a bailout, spin the wheel, or take a
            soft rescue.
          </div>
        )}
        {flash && <p className="felt-banner">{flash}</p>}
        {wheelLabel && (
          <p className="wheel-result">Wheel landed on {wheelLabel}</p>
        )}

        <div className="cash-grid">
          <article className="cash-card">
            <h3>Daily Bonus</h3>
            <p>
              Free {formatMoney(broke ? DAILY_BONUS_BROKE : DAILY_BONUS)} once every
              24 hours{broke ? ' (broke boost active)' : ''}. Includes a free scratcher.
            </p>
            <p className="cash-meta">
              {canClaimDaily(stats, now)
                ? 'Ready now'
                : `Ready in ${formatCountdown(dailyReadyIn(stats, now))}`}
            </p>
            <button
              type="button"
              className="btn primary wide"
              disabled={!canClaimDaily(stats, now)}
              onClick={() => {
                const res = claimDaily(stats, now)
                if (res.error) return bang(res.error)
                onStats(res.stats)
                bang(`Daily bonus +${formatMoney(res.amount)}`, true)
              }}
            >
              Claim Daily
            </button>
          </article>

          <article className="cash-card">
            <h3>Broke Bailout</h3>
            <p>
              When under {formatMoney(BROKE_THRESHOLD)}, grab{' '}
              {formatMoney(BAILOUT_AMOUNT)} every 10 minutes.
            </p>
            <p className="cash-meta">
              {stats.bankroll >= BROKE_THRESHOLD
                ? 'Available when broke'
                : canBailout(stats, now)
                  ? 'Ready now'
                  : `Ready in ${formatCountdown(bailoutReadyIn(stats, now))}`}
            </p>
            <button
              type="button"
              className="btn primary wide"
              disabled={!canBailout(stats, now)}
              onClick={() => {
                const res = claimBailout(stats, now)
                if (res.error) return bang(res.error)
                onStats(res.stats)
                bang(`Bailout +${formatMoney(res.amount)}`, true)
              }}
            >
              Claim Bailout
            </button>
          </article>

          <article className="cash-card">
            <h3>Fortune Wheel</h3>
            <p>Free spin every 30 minutes — up to $5,000 jackpot.</p>
            <p className="cash-meta">
              {canSpinWheel(stats, now)
                ? 'Ready now'
                : `Ready in ${formatCountdown(wheelReadyIn(stats, now))}`}
            </p>
            <button
              type="button"
              className="btn primary wide"
              disabled={!canSpinWheel(stats, now)}
              onClick={() => {
                const res = spinWheel(stats, now)
                if (res.error) return bang(res.error)
                onStats(res.stats)
                setWheelLabel(res.prize.label)
                bang(`Wheel pays ${formatMoney(res.prize.amount)}`, true)
              }}
            >
              Spin Wheel
            </button>
          </article>

          <article className="cash-card">
            <h3>Scratch Ticket</h3>
            <p>
              Free tickets: <strong>{stats.freeScratchers}</strong>. Otherwise $50 —
              prizes up to $2,500.
            </p>
            <button
              type="button"
              className="btn primary wide"
              disabled={stats.freeScratchers <= 0 && stats.bankroll < 50}
              onClick={() => {
                const res = scratchTicket(stats)
                if (res.error) return bang(res.error)
                onStats(res.stats)
                bang(
                  res.win > 0
                    ? `Scratcher wins ${formatMoney(res.win)}!`
                    : 'Scratcher was a dud',
                  res.win > 0,
                )
              }}
            >
              Scratch ({stats.freeScratchers > 0 ? 'Free' : '$50'})
            </button>
          </article>

          <article className="cash-card">
            <h3>Casino Loan</h3>
            <p>
              Borrow up to {formatMoney(MAX_LOAN)}. Current debt:{' '}
              <strong>{formatMoney(stats.loanDebt)}</strong>
            </p>
            <label className="raise-slider">
              <span>Borrow {formatMoney(loanAmt)}</span>
              <input
                type="range"
                min={100}
                max={MAX_LOAN}
                step={100}
                value={loanAmt}
                onChange={(e) => setLoanAmt(Number(e.target.value))}
              />
            </label>
            <div className="action-row wrap">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  const res = takeLoan(stats, loanAmt)
                  if (res.error) return bang(res.error)
                  onStats(res.stats)
                  bang(`Loan deposited ${formatMoney(loanAmt)}`)
                }}
              >
                Borrow
              </button>
              <button
                type="button"
                className="btn"
                disabled={stats.loanDebt <= 0 || stats.bankroll <= 0}
                onClick={() => {
                  const res = repayLoan(stats, Math.min(stats.loanDebt, stats.bankroll))
                  if (res.error) return bang(res.error)
                  onStats(res.stats)
                  bang(`Repaid ${formatMoney(res.paid)}`)
                }}
              >
                Repay All
              </button>
            </div>
          </article>

          <article className="cash-card">
            <h3>Comp Points</h3>
            <p>
              Earn comps while winning. Balance:{' '}
              <strong>{stats.compPoints}</strong> (20 pts → $100)
            </p>
            <button
              type="button"
              className="btn primary wide"
              disabled={stats.compPoints < 20}
              onClick={() => {
                const res = convertComps(stats)
                if (res.error) return bang(res.error)
                onStats(res.stats)
                bang(`Converted comps → ${formatMoney(res.amount)}`, true)
              }}
            >
              Cash Out Comps
            </button>
          </article>

          <article className="cash-card highlight">
            <h3>Soft Rescue</h3>
            <p>
              Instant top-up to $5,000, clears loans, and grants 2 scratchers. Keeps your
              career stats.
            </p>
            <button
              type="button"
              className="btn warn wide"
              onClick={() => {
                onStats(softRescue(stats))
                bang('Soft rescue applied — back in the game', true)
              }}
            >
              Rescue Me
            </button>
          </article>
        </div>
      </div>
    </GameShell>
  )
}
