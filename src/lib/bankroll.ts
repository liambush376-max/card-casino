const STORAGE_KEY = 'card-casino-bankroll-v2'
const STARTING_BANKROLL = 5_000

export interface CasinoStats {
  bankroll: number
  highWater: number
  biggestWin: number
  loanDebt: number
  lastDailyClaim: number
  lastBailout: number
  lastWheel: number
  freeScratchers: number
  compPoints: number
  blackjackHands: number
  blackjackWins: number
  pokerHands: number
  pokerWins: number
  rouletteSpins: number
  rouletteWins: number
  baccaratHands: number
  baccaratWins: number
  warHands: number
  warWins: number
  highLowHands: number
  highLowWins: number
  videoPokerHands: number
  videoPokerWins: number
  kenoRounds: number
  kenoWins: number
  crapsRounds: number
  crapsWins: number
  slotsSpins: number
  slotsWins: number
  /** Generic counters for expanded catalog games */
  extraPlays: Record<string, number>
  extraWins: Record<string, number>
}

const DEFAULT_STATS: CasinoStats = {
  bankroll: STARTING_BANKROLL,
  highWater: STARTING_BANKROLL,
  biggestWin: 0,
  loanDebt: 0,
  lastDailyClaim: 0,
  lastBailout: 0,
  lastWheel: 0,
  freeScratchers: 1,
  compPoints: 0,
  blackjackHands: 0,
  blackjackWins: 0,
  pokerHands: 0,
  pokerWins: 0,
  rouletteSpins: 0,
  rouletteWins: 0,
  baccaratHands: 0,
  baccaratWins: 0,
  warHands: 0,
  warWins: 0,
  highLowHands: 0,
  highLowWins: 0,
  videoPokerHands: 0,
  videoPokerWins: 0,
  kenoRounds: 0,
  kenoWins: 0,
  crapsRounds: 0,
  crapsWins: 0,
  slotsSpins: 0,
  slotsWins: 0,
  extraPlays: {},
  extraWins: {},
}

export const STARTING_CHIPS = STARTING_BANKROLL
export const DAY_MS = 24 * 60 * 60 * 1000
export const BAILOUT_COOLDOWN_MS = 10 * 60 * 1000
export const WHEEL_COOLDOWN_MS = 30 * 60 * 1000
export const BROKE_THRESHOLD = 25
export const BAILOUT_AMOUNT = 750
export const DAILY_BONUS = 1_000
export const DAILY_BONUS_BROKE = 2_500
export const MAX_LOAN = 3_000

export function loadStats(): CasinoStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      // migrate v1 if present
      const v1 = localStorage.getItem('card-casino-bankroll-v1')
      if (v1) {
        const parsed = JSON.parse(v1) as Partial<CasinoStats>
        return { ...DEFAULT_STATS, ...parsed }
      }
      return { ...DEFAULT_STATS }
    }
    const parsed = JSON.parse(raw) as Partial<CasinoStats>
    return { ...DEFAULT_STATS, ...parsed }
  } catch {
    return { ...DEFAULT_STATS }
  }
}

export function saveStats(stats: CasinoStats): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(stats))
}

export function resetStats(): CasinoStats {
  const fresh = { ...DEFAULT_STATS }
  saveStats(fresh)
  return fresh
}

export function softRescue(stats: CasinoStats): CasinoStats {
  const next = {
    ...stats,
    bankroll: Math.max(stats.bankroll, STARTING_BANKROLL),
    loanDebt: 0,
    freeScratchers: stats.freeScratchers + 2,
  }
  next.highWater = Math.max(next.highWater, next.bankroll)
  return next
}

export function applyWin(stats: CasinoStats, profit: number): CasinoStats {
  const next = { ...stats }
  if (profit > 0) {
    next.biggestWin = Math.max(next.biggestWin, profit)
    next.compPoints += Math.floor(profit / 50)
  }
  next.highWater = Math.max(next.highWater, next.bankroll)
  return next
}

export function credit(
  stats: CasinoStats,
  amount: number,
  opts?: { repayLoan?: boolean },
): CasinoStats {
  let next = { ...stats, bankroll: stats.bankroll + amount }
  if (opts?.repayLoan && next.loanDebt > 0 && amount > 0) {
    const pay = Math.min(next.loanDebt, Math.floor(amount * 0.2))
    next.loanDebt -= pay
    next.bankroll -= pay
  }
  next.highWater = Math.max(next.highWater, next.bankroll)
  return next
}

export function formatMoney(amount: number): string {
  return `$${Math.max(0, Math.round(amount)).toLocaleString('en-US')}`
}

export function formatCountdown(ms: number): string {
  if (ms <= 0) return 'Ready'
  const total = Math.ceil(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  if (m >= 60) {
    const h = Math.floor(m / 60)
    const rm = m % 60
    return `${h}h ${rm}m`
  }
  return `${m}:${String(s).padStart(2, '0')}`
}

export const CHIP_VALUES = [5, 25, 100, 500, 1000] as const
export type ChipValue = (typeof CHIP_VALUES)[number]
