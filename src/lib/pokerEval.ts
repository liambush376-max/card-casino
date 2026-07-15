import { type Card, RANK_VALUE } from './cards'

export type HandRankName =
  | 'High Card'
  | 'One Pair'
  | 'Two Pair'
  | 'Three of a Kind'
  | 'Straight'
  | 'Flush'
  | 'Full House'
  | 'Four of a Kind'
  | 'Straight Flush'
  | 'Royal Flush'

export interface EvaluatedHand {
  rank: number
  name: HandRankName
  kickers: number[]
  bestCards: Card[]
}

const RANK_ORDER: HandRankName[] = [
  'High Card',
  'One Pair',
  'Two Pair',
  'Three of a Kind',
  'Straight',
  'Flush',
  'Full House',
  'Four of a Kind',
  'Straight Flush',
  'Royal Flush',
]

function combinations(cards: Card[], k: number): Card[][] {
  const result: Card[][] = []
  const n = cards.length
  const idxs = Array.from({ length: k }, (_, i) => i)

  const push = () => result.push(idxs.map((i) => cards[i]))
  push()

  while (true) {
    let i = k - 1
    while (i >= 0 && idxs[i] === i + n - k) i -= 1
    if (i < 0) break
    idxs[i] += 1
    for (let j = i + 1; j < k; j += 1) idxs[j] = idxs[j - 1] + 1
    push()
  }
  return result
}

function straightHigh(values: number[]): number | null {
  const uniq = [...new Set(values)].sort((a, b) => b - a)
  if (uniq.includes(14)) uniq.push(1) // wheel
  let run = 1
  for (let i = 1; i < uniq.length; i += 1) {
    if (uniq[i] === uniq[i - 1] - 1) {
      run += 1
      if (run >= 5) return uniq[i - 4] === 1 ? 5 : uniq[i - 4]
    } else {
      run = 1
    }
  }
  // also check contiguous 5 from sorted unique without the push trick for A-high
  const normal = [...new Set(values)].sort((a, b) => b - a)
  run = 1
  for (let i = 1; i < normal.length; i += 1) {
    if (normal[i] === normal[i - 1] - 1) {
      run += 1
      if (run >= 5) return normal[i - 4]
    } else run = 1
  }
  // wheel: A,2,3,4,5
  if (
    normal.includes(14) &&
    normal.includes(5) &&
    normal.includes(4) &&
    normal.includes(3) &&
    normal.includes(2)
  ) {
    return 5
  }
  return null
}

function evalFive(cards: Card[]): EvaluatedHand {
  const values = cards.map((c) => RANK_VALUE[c.rank]).sort((a, b) => b - a)
  const suits = cards.map((c) => c.suit)
  const flush = suits.every((s) => s === suits[0])
  const counts = new Map<number, number>()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  const byCount = [...counts.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1]
    return b[0] - a[0]
  })
  const sHigh = straightHigh(values)
  const isStraight = sHigh !== null

  let name: HandRankName = 'High Card'
  let kickers: number[] = values

  if (flush && isStraight) {
    name = sHigh === 14 ? 'Royal Flush' : 'Straight Flush'
    kickers = [sHigh!]
  } else if (byCount[0][1] === 4) {
    name = 'Four of a Kind'
    kickers = [byCount[0][0], byCount[1][0]]
  } else if (byCount[0][1] === 3 && byCount[1]?.[1] === 2) {
    name = 'Full House'
    kickers = [byCount[0][0], byCount[1][0]]
  } else if (flush) {
    name = 'Flush'
    kickers = values
  } else if (isStraight) {
    name = 'Straight'
    kickers = [sHigh!]
  } else if (byCount[0][1] === 3) {
    name = 'Three of a Kind'
    kickers = [byCount[0][0], ...byCount.slice(1).map((x) => x[0])]
  } else if (byCount[0][1] === 2 && byCount[1]?.[1] === 2) {
    name = 'Two Pair'
    const pairs = [byCount[0][0], byCount[1][0]].sort((a, b) => b - a)
    kickers = [...pairs, byCount[2][0]]
  } else if (byCount[0][1] === 2) {
    name = 'One Pair'
    kickers = [byCount[0][0], ...byCount.slice(1).map((x) => x[0])]
  }

  return {
    rank: RANK_ORDER.indexOf(name),
    name,
    kickers,
    bestCards: cards,
  }
}

export function evaluateHand(cards: Card[]): EvaluatedHand {
  if (cards.length < 5) {
    const values = cards
      .map((c) => RANK_VALUE[c.rank])
      .sort((a, b) => b - a)
    return {
      rank: 0,
      name: 'High Card',
      kickers: values,
      bestCards: cards,
    }
  }
  if (cards.length === 5) return evalFive(cards)

  let best: EvaluatedHand | null = null
  for (const five of combinations(cards, 5)) {
    const ev = evalFive(five)
    if (!best || compareHands(ev, best) > 0) best = ev
  }
  return best!
}

export function compareHands(a: EvaluatedHand, b: EvaluatedHand): number {
  if (a.rank !== b.rank) return a.rank - b.rank
  const n = Math.max(a.kickers.length, b.kickers.length)
  for (let i = 0; i < n; i += 1) {
    const d = (a.kickers[i] ?? 0) - (b.kickers[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

export function handStrength(hole: Card[], community: Card[]): number {
  // 0..1 rough equity-ish heuristic for AI
  const all = [...hole, ...community]
  if (all.length < 2) return 0.1
  if (all.length < 5) {
    const v = hole.map((c) => RANK_VALUE[c.rank]).sort((a, b) => b - a)
    let score = v[0] / 14
    if (v[0] === v[1]) score += 0.35
    if (hole[0].suit === hole[1].suit) score += 0.08
    if (Math.abs(v[0] - v[1]) === 1) score += 0.05
    return Math.min(0.95, score * 0.55)
  }
  const ev = evaluateHand(all)
  return Math.min(0.99, 0.12 + ev.rank * 0.1 + (ev.kickers[0] ?? 0) / 140)
}
