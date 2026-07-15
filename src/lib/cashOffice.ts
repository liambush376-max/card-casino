import {
  BAILOUT_AMOUNT,
  BAILOUT_COOLDOWN_MS,
  BROKE_THRESHOLD,
  DAILY_BONUS,
  DAILY_BONUS_BROKE,
  DAY_MS,
  MAX_LOAN,
  WHEEL_COOLDOWN_MS,
  type CasinoStats,
} from './bankroll'

export type WheelPrize = { label: string; amount: number }

export const WHEEL_PRIZES: WheelPrize[] = [
  { label: '$100', amount: 100 },
  { label: '$250', amount: 250 },
  { label: '$500', amount: 500 },
  { label: '$1,000', amount: 1_000 },
  { label: '$50', amount: 50 },
  { label: '$2,500', amount: 2_500 },
  { label: '$150', amount: 150 },
  { label: 'JACKPOT $5K', amount: 5_000 },
]

export function canClaimDaily(stats: CasinoStats, now = Date.now()): boolean {
  return now - stats.lastDailyClaim >= DAY_MS
}

export function dailyReadyIn(stats: CasinoStats, now = Date.now()): number {
  return Math.max(0, DAY_MS - (now - stats.lastDailyClaim))
}

export function claimDaily(stats: CasinoStats, now = Date.now()): {
  stats: CasinoStats
  amount: number
  error?: string
} {
  if (!canClaimDaily(stats, now)) {
    return { stats, amount: 0, error: 'Daily bonus not ready yet' }
  }
  const amount = stats.bankroll < BROKE_THRESHOLD ? DAILY_BONUS_BROKE : DAILY_BONUS
  return {
    amount,
    stats: {
      ...stats,
      bankroll: stats.bankroll + amount,
      lastDailyClaim: now,
      highWater: Math.max(stats.highWater, stats.bankroll + amount),
      freeScratchers: stats.freeScratchers + 1,
      compPoints: stats.compPoints + 10,
    },
  }
}

export function canBailout(stats: CasinoStats, now = Date.now()): boolean {
  return (
    stats.bankroll < BROKE_THRESHOLD &&
    now - stats.lastBailout >= BAILOUT_COOLDOWN_MS
  )
}

export function bailoutReadyIn(stats: CasinoStats, now = Date.now()): number {
  if (stats.bankroll >= BROKE_THRESHOLD) return 0
  return Math.max(0, BAILOUT_COOLDOWN_MS - (now - stats.lastBailout))
}

export function claimBailout(stats: CasinoStats, now = Date.now()): {
  stats: CasinoStats
  amount: number
  error?: string
} {
  if (stats.bankroll >= BROKE_THRESHOLD) {
    return { stats, amount: 0, error: 'Bailout only when nearly broke' }
  }
  if (!canBailout(stats, now)) {
    return { stats, amount: 0, error: 'Bailout cooling down' }
  }
  return {
    amount: BAILOUT_AMOUNT,
    stats: {
      ...stats,
      bankroll: stats.bankroll + BAILOUT_AMOUNT,
      lastBailout: now,
      freeScratchers: stats.freeScratchers + 1,
      highWater: Math.max(stats.highWater, stats.bankroll + BAILOUT_AMOUNT),
    },
  }
}

export function takeLoan(stats: CasinoStats, amount: number): {
  stats: CasinoStats
  error?: string
} {
  const ask = Math.floor(amount)
  if (ask < 100) return { stats, error: 'Minimum loan is $100' }
  if (stats.loanDebt + ask > MAX_LOAN) {
    return { stats, error: `Max debt is $${MAX_LOAN.toLocaleString()}` }
  }
  return {
    stats: {
      ...stats,
      bankroll: stats.bankroll + ask,
      loanDebt: stats.loanDebt + ask,
      highWater: Math.max(stats.highWater, stats.bankroll + ask),
    },
  }
}

export function repayLoan(stats: CasinoStats, amount: number): {
  stats: CasinoStats
  paid: number
  error?: string
} {
  const ask = Math.min(Math.floor(amount), stats.loanDebt, stats.bankroll)
  if (ask <= 0) return { stats, paid: 0, error: 'Nothing to repay' }
  return {
    paid: ask,
    stats: {
      ...stats,
      bankroll: stats.bankroll - ask,
      loanDebt: stats.loanDebt - ask,
    },
  }
}

export function canSpinWheel(stats: CasinoStats, now = Date.now()): boolean {
  return now - stats.lastWheel >= WHEEL_COOLDOWN_MS
}

export function wheelReadyIn(stats: CasinoStats, now = Date.now()): number {
  return Math.max(0, WHEEL_COOLDOWN_MS - (now - stats.lastWheel))
}

export function spinWheel(stats: CasinoStats, now = Date.now()): {
  stats: CasinoStats
  prize: WheelPrize
  error?: string
} {
  if (!canSpinWheel(stats, now)) {
    return {
      stats,
      prize: WHEEL_PRIZES[0],
      error: 'Wheel cooling down',
    }
  }
  const prize = WHEEL_PRIZES[Math.floor(Math.random() * WHEEL_PRIZES.length)]
  return {
    prize,
    stats: {
      ...stats,
      bankroll: stats.bankroll + prize.amount,
      lastWheel: now,
      highWater: Math.max(stats.highWater, stats.bankroll + prize.amount),
      biggestWin: Math.max(stats.biggestWin, prize.amount),
    },
  }
}

const SCRATCH_PAYOUTS = [0, 0, 0, 25, 50, 100, 250, 500, 1000, 2500]

export function scratchTicket(stats: CasinoStats): {
  stats: CasinoStats
  win: number
  error?: string
} {
  const free = stats.freeScratchers > 0
  const cost = 50
  if (!free && stats.bankroll < cost) {
    return { stats, win: 0, error: 'Need a free ticket or $50' }
  }
  const win = SCRATCH_PAYOUTS[Math.floor(Math.random() * SCRATCH_PAYOUTS.length)]
  let next = { ...stats }
  if (free) next.freeScratchers -= 1
  else next.bankroll -= cost
  next.bankroll += win
  if (win > 0) next.biggestWin = Math.max(next.biggestWin, win)
  next.highWater = Math.max(next.highWater, next.bankroll)
  return { stats: next, win }
}

export function convertComps(stats: CasinoStats): {
  stats: CasinoStats
  amount: number
  error?: string
} {
  if (stats.compPoints < 20) {
    return { stats, amount: 0, error: 'Need 20 comp points' }
  }
  const chunks = Math.floor(stats.compPoints / 20)
  const amount = chunks * 100
  const spent = chunks * 20
  return {
    amount,
    stats: {
      ...stats,
      compPoints: stats.compPoints - spent,
      bankroll: stats.bankroll + amount,
      highWater: Math.max(stats.highWater, stats.bankroll + amount),
    },
  }
}
