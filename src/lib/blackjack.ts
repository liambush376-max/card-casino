import { type Card, createShoe, RANK_VALUE } from './cards'

export type BjPhase =
  | 'betting'
  | 'insurance'
  | 'player'
  | 'dealer'
  | 'settled'

export interface BjHand {
  cards: Card[]
  bet: number
  stood: boolean
  doubled: boolean
  surrendered: boolean
  fromSplit: boolean
  fromSplitAces: boolean
}

export interface BlackjackState {
  shoe: Card[]
  playerHands: BjHand[]
  activeHand: number
  dealer: Card[]
  dealerHoleHidden: boolean
  phase: BjPhase
  message: string
  insuranceBet: number
  lastPayout: number
  canInsurance: boolean
}

export function handValue(cards: Card[]): { total: number; soft: boolean } {
  let total = 0
  let aces = 0
  for (const card of cards) {
    if (card.rank === 'A') {
      aces += 1
      total += 11
    } else if (['K', 'Q', 'J'].includes(card.rank)) {
      total += 10
    } else {
      total += RANK_VALUE[card.rank]
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10
    aces -= 1
  }
  return { total, soft: aces > 0 && total <= 21 }
}

export function isBlackjack(cards: Card[]): boolean {
  return cards.length === 2 && handValue(cards).total === 21
}

export function isBust(cards: Card[]): boolean {
  return handValue(cards).total > 21
}

function draw(state: BlackjackState): Card {
  if (state.shoe.length < 30) {
    state.shoe = createShoe(6)
  }
  const card = state.shoe.pop()
  if (!card) throw new Error('Shoe empty')
  return card
}

export function createBlackjack(bankrollHint = 5000): BlackjackState {
  return {
    shoe: createShoe(6),
    playerHands: [],
    activeHand: 0,
    dealer: [],
    dealerHoleHidden: true,
    phase: 'betting',
    message: `Place your bet — bankroll ready (${bankrollHint.toLocaleString()})`,
    insuranceBet: 0,
    lastPayout: 0,
    canInsurance: false,
  }
}

export function dealBlackjack(state: BlackjackState, bet: number): BlackjackState {
  const next: BlackjackState = {
    ...state,
    playerHands: [
      {
        cards: [],
        bet,
        stood: false,
        doubled: false,
        surrendered: false,
        fromSplit: false,
        fromSplitAces: false,
      },
    ],
    activeHand: 0,
    dealer: [],
    dealerHoleHidden: true,
    insuranceBet: 0,
    lastPayout: 0,
    canInsurance: false,
    phase: 'player',
    message: 'Your move',
  }

  next.playerHands[0].cards.push(draw(next), draw(next))
  next.dealer.push(draw(next), draw(next))

  const playerBJ = isBlackjack(next.playerHands[0].cards)
  const dealerBJ = isBlackjack(next.dealer)

  if (next.dealer[0].rank === 'A') {
    next.phase = 'insurance'
    next.canInsurance = true
    next.message = 'Dealer shows Ace — insurance?'
    return next
  }

  if (playerBJ || dealerBJ) {
    return settleAll({ ...next, dealerHoleHidden: false, phase: 'settled' })
  }

  return next
}

export function declineInsurance(state: BlackjackState): BlackjackState {
  const next = { ...state, canInsurance: false }
  if (isBlackjack(next.dealer)) {
    return settleAll({ ...next, dealerHoleHidden: false, phase: 'settled' })
  }
  if (isBlackjack(next.playerHands[0].cards)) {
    return settleAll({ ...next, dealerHoleHidden: false, phase: 'settled' })
  }
  return { ...next, phase: 'player', message: 'Your move' }
}

export function takeInsurance(state: BlackjackState, bankroll: number): {
  state: BlackjackState
  cost: number
} {
  const cost = Math.floor(state.playerHands[0].bet / 2)
  if (cost > bankroll) {
    return { state: declineInsurance(state), cost: 0 }
  }
  let next: BlackjackState = {
    ...state,
    insuranceBet: cost,
    canInsurance: false,
  }
  if (isBlackjack(next.dealer)) {
    next = settleAll({ ...next, dealerHoleHidden: false, phase: 'settled' })
  } else if (isBlackjack(next.playerHands[0].cards)) {
    next = settleAll({ ...next, dealerHoleHidden: false, phase: 'settled' })
  } else {
    next = { ...next, phase: 'player', message: 'Insurance lost — your move' }
  }
  return { state: next, cost }
}

function advanceHand(state: BlackjackState): BlackjackState {
  let idx = state.activeHand + 1
  while (idx < state.playerHands.length) {
    const hand = state.playerHands[idx]
    if (
      !hand.stood &&
      !hand.surrendered &&
      !isBust(hand.cards) &&
      !(hand.fromSplitAces && hand.cards.length >= 2)
    ) {
      if (handValue(hand.cards).total === 21) {
        hand.stood = true
        idx += 1
        continue
      }
      return {
        ...state,
        activeHand: idx,
        phase: 'player',
        message: `Playing hand ${idx + 1}`,
      }
    }
    idx += 1
  }
  return playDealer(state)
}

export function hit(state: BlackjackState): BlackjackState {
  if (state.phase !== 'player') return state
  const next = structuredClone(state) as BlackjackState
  const hand = next.playerHands[next.activeHand]
  hand.cards.push(draw(next))
  if (isBust(hand.cards) || handValue(hand.cards).total === 21) {
    hand.stood = true
    return advanceHand(next)
  }
  if (hand.fromSplitAces) {
    hand.stood = true
    return advanceHand(next)
  }
  next.message = `Hand ${next.activeHand + 1}: ${handValue(hand.cards).total}`
  return next
}

export function stand(state: BlackjackState): BlackjackState {
  if (state.phase !== 'player') return state
  const next = structuredClone(state) as BlackjackState
  next.playerHands[next.activeHand].stood = true
  return advanceHand(next)
}

export function doubleDown(
  state: BlackjackState,
  bankroll: number,
): { state: BlackjackState; cost: number } {
  if (state.phase !== 'player') return { state, cost: 0 }
  const hand = state.playerHands[state.activeHand]
  if (hand.cards.length !== 2 || hand.doubled || hand.bet > bankroll) {
    return { state, cost: 0 }
  }
  const next = structuredClone(state) as BlackjackState
  const h = next.playerHands[next.activeHand]
  const cost = h.bet
  h.bet *= 2
  h.doubled = true
  h.cards.push(draw(next))
  h.stood = true
  return { state: advanceHand(next), cost }
}

export function canSplit(state: BlackjackState, bankroll: number): boolean {
  if (state.phase !== 'player') return false
  if (state.playerHands.length >= 4) return false
  const hand = state.playerHands[state.activeHand]
  if (hand.cards.length !== 2 || hand.bet > bankroll) return false
  const [a, b] = hand.cards
  const av = a.rank === 'A' ? 11 : Math.min(10, RANK_VALUE[a.rank])
  const bv = b.rank === 'A' ? 11 : Math.min(10, RANK_VALUE[b.rank])
  return av === bv
}

export function split(
  state: BlackjackState,
  bankroll: number,
): { state: BlackjackState; cost: number } {
  if (!canSplit(state, bankroll)) return { state, cost: 0 }
  const next = structuredClone(state) as BlackjackState
  const hand = next.playerHands[next.activeHand]
  const cost = hand.bet
  const second = hand.cards.pop()!
  const splitAces = hand.cards[0].rank === 'A'
  hand.fromSplit = true
  hand.fromSplitAces = splitAces
  const newHand: BjHand = {
    cards: [second],
    bet: hand.bet,
    stood: false,
    doubled: false,
    surrendered: false,
    fromSplit: true,
    fromSplitAces: splitAces,
  }
  next.playerHands.splice(next.activeHand + 1, 0, newHand)
  hand.cards.push(draw(next))
  newHand.cards.push(draw(next))

  if (splitAces) {
    hand.stood = true
    newHand.stood = true
    return { state: advanceHand(next), cost }
  }

  if (handValue(hand.cards).total === 21) hand.stood = true
  next.message = `Split — playing hand ${next.activeHand + 1}`
  if (hand.stood) return { state: advanceHand(next), cost }
  return { state: next, cost }
}

export function surrender(state: BlackjackState): BlackjackState {
  if (state.phase !== 'player') return state
  const hand = state.playerHands[state.activeHand]
  if (hand.cards.length !== 2 || hand.fromSplit) return state
  const next = structuredClone(state) as BlackjackState
  next.playerHands[next.activeHand].surrendered = true
  next.playerHands[next.activeHand].stood = true
  return advanceHand(next)
}

function playDealer(state: BlackjackState): BlackjackState {
  const next = structuredClone(state) as BlackjackState
  next.dealerHoleHidden = false
  next.phase = 'dealer'

  const anyLive = next.playerHands.some(
    (h) => !h.surrendered && !isBust(h.cards),
  )
  if (!anyLive) {
    return settleAll({ ...next, phase: 'settled' })
  }

  let { total, soft } = handValue(next.dealer)
  while (total < 17 || (total === 17 && soft)) {
    next.dealer.push(draw(next))
    ;({ total, soft } = handValue(next.dealer))
  }
  return settleAll({ ...next, phase: 'settled' })
}

export function settleAll(state: BlackjackState): BlackjackState {
  const next = structuredClone(state) as BlackjackState
  next.dealerHoleHidden = false
  next.phase = 'settled'
  const dealerTotal = handValue(next.dealer).total
  const dealerBJ = isBlackjack(next.dealer)
  const dealerBust = dealerTotal > 21
  let payout = 0

  if (next.insuranceBet > 0) {
    payout += dealerBJ ? next.insuranceBet * 3 : 0
  }

  for (const hand of next.playerHands) {
    if (hand.surrendered) {
      payout += Math.floor(hand.bet / 2)
      continue
    }
    const playerBJ = isBlackjack(hand.cards) && !hand.fromSplit
    const playerTotal = handValue(hand.cards).total
    if (playerTotal > 21) continue
    if (playerBJ && !dealerBJ) {
      payout += hand.bet + Math.floor(hand.bet * 1.5)
      continue
    }
    if (dealerBJ && playerBJ) {
      payout += hand.bet
      continue
    }
    if (dealerBJ) continue
    if (dealerBust || playerTotal > dealerTotal) {
      payout += hand.bet * 2
    } else if (playerTotal === dealerTotal) {
      payout += hand.bet
    }
  }

  next.lastPayout = payout
  const net =
    payout -
    next.playerHands.reduce((s, h) => s + h.bet, 0) -
    (dealerBJ ? 0 : next.insuranceBet)

  if (net > 0) next.message = `You win ${net.toLocaleString()}!`
  else if (net === 0) next.message = 'Push — bets returned'
  else next.message = `Dealer wins — you lose ${Math.abs(net).toLocaleString()}`

  return next
}

/** Chips returned to player at settlement (to add back to bankroll). */
export function chipsReturned(state: BlackjackState): number {
  return state.lastPayout
}

/** Net profit for the hand after all wagers (bets + insurance) were paid. */
export function handProfit(state: BlackjackState): number {
  if (state.phase !== 'settled') return 0
  const wagered =
    state.playerHands.reduce((s, h) => s + h.bet, 0) + state.insuranceBet
  return state.lastPayout - wagered
}
