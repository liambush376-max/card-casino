import { type Card, createDeck, shuffle } from './cards'
import { compareHands, evaluateHand, handStrength } from './pokerEval'

export type PokerStreet = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown'
export type PokerActionType = 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'allin'

export interface PokerPlayer {
  id: string
  name: string
  avatar: string
  chips: number
  hole: Card[]
  bet: number
  totalBet: number
  folded: boolean
  allIn: boolean
  isHuman: boolean
  isDealer: boolean
  personality: 'tight' | 'loose' | 'aggressive' | 'maniac'
}

export interface PokerLog {
  text: string
  tone?: 'neutral' | 'win' | 'loss' | 'action'
}

export interface PokerState {
  players: PokerPlayer[]
  deck: Card[]
  community: Card[]
  pot: number
  street: PokerStreet
  dealerIndex: number
  currentIndex: number
  streetBet: number
  minRaise: number
  smallBlind: number
  bigBlind: number
  handNumber: number
  acting: boolean
  winners: string[]
  message: string
  log: PokerLog[]
  lastAggressive: number | null
  playersToAct: number
  roundOver: boolean
}

const AI_ROSTER = [
  { name: 'Vera', avatar: '♠️', personality: 'tight' as const },
  { name: 'Knox', avatar: '🟥', personality: 'aggressive' as const },
  { name: 'Mira', avatar: '💎', personality: 'loose' as const },
  { name: 'Rex', avatar: '♣️', personality: 'maniac' as const },
]

export function createPokerTable(humanChips: number): PokerState {
  const startChips = Math.max(500, Math.min(humanChips, 10_000))
  const players: PokerPlayer[] = [
    {
      id: 'you',
      name: 'You',
      avatar: '⭐',
      chips: startChips,
      hole: [],
      bet: 0,
      totalBet: 0,
      folded: false,
      allIn: false,
      isHuman: true,
      isDealer: false,
      personality: 'loose',
    },
    ...AI_ROSTER.map((ai, i) => ({
      id: `ai-${i}`,
      name: ai.name,
      avatar: ai.avatar,
      chips: 3_000 + i * 400,
      hole: [] as Card[],
      bet: 0,
      totalBet: 0,
      folded: false,
      allIn: false,
      isHuman: false,
      isDealer: false,
      personality: ai.personality,
    })),
  ]

  return {
    players,
    deck: [],
    community: [],
    pot: 0,
    street: 'preflop',
    dealerIndex: 0,
    currentIndex: 0,
    streetBet: 0,
    minRaise: 50,
    smallBlind: 25,
    bigBlind: 50,
    handNumber: 0,
    acting: false,
    winners: [],
    message: 'Welcome to Texas Hold\'em — press Deal to start',
    log: [{ text: 'Table open. Good luck.' }],
    lastAggressive: null,
    playersToAct: 0,
    roundOver: false,
  }
}

function activeInHand(state: PokerState): PokerPlayer[] {
  return state.players.filter((p) => !p.folded)
}

function nextSeat(state: PokerState, from: number): number {
  let i = (from + 1) % state.players.length
  for (let n = 0; n < state.players.length; n += 1) {
    const p = state.players[i]
    if (!p.folded && !p.allIn && p.chips > 0) return i
    i = (i + 1) % state.players.length
  }
  return from
}

function postBlind(state: PokerState, index: number, amount: number): void {
  const p = state.players[index]
  const pay = Math.min(p.chips, amount)
  p.chips -= pay
  p.bet += pay
  p.totalBet += pay
  state.pot += pay
  if (p.chips === 0) p.allIn = true
}

export function startHand(state: PokerState): PokerState {
  const next = structuredClone(state) as PokerState
  const broke = next.players.filter((p) => p.chips <= 0 && !p.isHuman)
  for (const p of broke) {
    p.chips = 2_500
    next.log.unshift({ text: `${p.name} rebuys for $2,500`, tone: 'neutral' })
  }

  if (next.players[0].chips <= 0) {
    next.message = 'You are busted — add chips from the lobby'
    next.roundOver = true
    return next
  }

  next.handNumber += 1
  next.deck = shuffle(createDeck())
  next.community = []
  next.pot = 0
  next.street = 'preflop'
  next.winners = []
  next.roundOver = false
  next.minRaise = next.bigBlind
  next.streetBet = next.bigBlind
  next.lastAggressive = null

  next.dealerIndex = (next.dealerIndex + 1) % next.players.length
  next.players.forEach((p, i) => {
    p.hole = []
    p.bet = 0
    p.totalBet = 0
    p.folded = false
    p.allIn = false
    p.isDealer = i === next.dealerIndex
  })

  const sb = nextSeat(next, next.dealerIndex)
  const bb = nextSeat(next, sb)
  postBlind(next, sb, next.smallBlind)
  postBlind(next, bb, next.bigBlind)

  for (let r = 0; r < 2; r += 1) {
    for (let i = 0; i < next.players.length; i += 1) {
      const seat = (next.dealerIndex + 1 + i) % next.players.length
      next.players[seat].hole.push(next.deck.pop()!)
    }
  }

  next.currentIndex = nextSeat(next, bb)
  next.playersToAct = next.players.filter((p) => !p.folded && !p.allIn).length
  next.acting = next.players[next.currentIndex].isHuman
  next.message = next.acting
    ? 'Your action'
    : `${next.players[next.currentIndex].name} is acting…`
  next.log.unshift({
    text: `Hand #${next.handNumber} — blinds ${next.smallBlind}/${next.bigBlind}`,
    tone: 'neutral',
  })
  return next
}

function toCall(state: PokerState, player: PokerPlayer): number {
  return Math.max(0, state.streetBet - player.bet)
}

export function legalActions(state: PokerState): {
  canCheck: boolean
  canCall: boolean
  callAmount: number
  canBet: boolean
  canRaise: boolean
  minRaiseTo: number
  maxRaiseTo: number
} {
  const p = state.players[state.currentIndex]
  const callAmount = toCall(state, p)
  const canCheck = callAmount === 0
  const canCall = callAmount > 0 && p.chips > 0
  const canBet = state.streetBet === 0 && p.chips > 0
  const minRaiseTo = state.streetBet + state.minRaise
  const maxRaiseTo = p.chips + p.bet
  const canRaise = p.chips > callAmount && maxRaiseTo > state.streetBet
  return {
    canCheck,
    canCall,
    callAmount: Math.min(callAmount, p.chips),
    canBet,
    canRaise,
    minRaiseTo: Math.min(minRaiseTo, maxRaiseTo),
    maxRaiseTo,
  }
}

function everyoneMatched(state: PokerState): boolean {
  const need = state.players.filter((p) => !p.folded && !p.allIn)
  if (need.length === 0) return true
  return need.every((p) => p.bet === state.streetBet)
}

function advanceStreet(state: PokerState): PokerState {
  const next = structuredClone(state) as PokerState
  next.players.forEach((p) => {
    p.bet = 0
  })
  next.streetBet = 0
  next.minRaise = next.bigBlind
  next.lastAggressive = null

  if (next.street === 'preflop') {
    next.street = 'flop'
    next.community.push(next.deck.pop()!, next.deck.pop()!, next.deck.pop()!)
    next.log.unshift({ text: `Flop: ${next.community.map((c) => c.rank + c.suit[0]).join(' ')}` })
  } else if (next.street === 'flop') {
    next.street = 'turn'
    next.community.push(next.deck.pop()!)
    next.log.unshift({ text: `Turn: ${next.community[3].rank}${next.community[3].suit[0]}` })
  } else if (next.street === 'turn') {
    next.street = 'river'
    next.community.push(next.deck.pop()!)
    next.log.unshift({ text: `River: ${next.community[4].rank}${next.community[4].suit[0]}` })
  } else {
    return showdown(next)
  }

  // first to act: left of dealer
  next.currentIndex = nextSeat(next, next.dealerIndex)
  const actors = next.players.filter((p) => !p.folded && !p.allIn)
  if (actors.length <= 1) {
    // run out board if needed
    while (next.community.length < 5) {
      next.community.push(next.deck.pop()!)
    }
    return showdown(next)
  }
  next.playersToAct = actors.length
  next.acting = next.players[next.currentIndex].isHuman
  next.message = next.acting
    ? `${next.street.toUpperCase()} — your action`
    : `${next.street.toUpperCase()} — ${next.players[next.currentIndex].name} acts`
  return next
}

function showdown(state: PokerState): PokerState {
  const next = structuredClone(state) as PokerState
  next.street = 'showdown'
  next.acting = false
  next.roundOver = true

  while (next.community.length < 5) {
    next.community.push(next.deck.pop()!)
  }

  const contenders = activeInHand(next)
  if (contenders.length === 1) {
    const w = contenders[0]
    w.chips += next.pot
    next.winners = [w.id]
    next.message = `${w.name} wins $${next.pot.toLocaleString()}`
    next.log.unshift({ text: next.message, tone: w.isHuman ? 'win' : 'loss' })
    next.pot = 0
    return next
  }

  const ranked = contenders.map((p) => ({
    player: p,
    hand: evaluateHand([...p.hole, ...next.community]),
  }))
  ranked.sort((a, b) => compareHands(b.hand, a.hand))
  const best = ranked[0].hand
  const winners = ranked.filter((r) => compareHands(r.hand, best) === 0)
  const share = Math.floor(next.pot / winners.length)
  let remainder = next.pot - share * winners.length
  next.winners = winners.map((w) => w.player.id)
  for (const w of winners) {
    const extra = remainder > 0 ? 1 : 0
    remainder -= extra
    w.player.chips += share + extra
  }
  const potWon = next.pot
  const names = winners
    .map((w) => `${w.player.name} (${w.hand.name})`)
    .join(', ')
  next.message =
    winners.length > 1
      ? `Split pot — ${names} share $${potWon.toLocaleString()}`
      : `${names} wins $${potWon.toLocaleString()}`
  next.log.unshift({
    text: next.message,
    tone: winners.some((w) => w.player.isHuman) ? 'win' : 'loss',
  })
  next.pot = 0
  return next
}

function afterAction(state: PokerState): PokerState {
  const alive = activeInHand(state)
  if (alive.length === 1) {
    return showdown(state)
  }

  const actors = state.players.filter((p) => !p.folded && !p.allIn)
  if (actors.length === 0 || (actors.length <= 1 && everyoneMatched(state))) {
    // all-in runout
    const next = structuredClone(state) as PokerState
    while (next.community.length < 5) next.community.push(next.deck.pop()!)
    return showdown(next)
  }

  if (everyoneMatched(state) && state.playersToAct <= 0) {
    return advanceStreet(state)
  }

  const nextIdx = nextSeat(state, state.currentIndex)
  // safety: if we looped without anyone needing act
  if (everyoneMatched(state) && state.lastAggressive === null && state.streetBet === 0) {
    // checks around
  }

  const next = structuredClone(state) as PokerState
  next.currentIndex = nextIdx
  next.acting = next.players[nextIdx].isHuman
  next.message = next.acting
    ? 'Your action'
    : `${next.players[nextIdx].name} is acting…`
  return next
}

export function applyAction(
  state: PokerState,
  action: PokerActionType,
  raiseTo = 0,
): PokerState {
  if (state.roundOver || state.street === 'showdown') return state
  const next = structuredClone(state) as PokerState
  const p = next.players[next.currentIndex]
  const call = toCall(next, p)

  if (action === 'fold') {
    p.folded = true
    next.log.unshift({ text: `${p.name} folds`, tone: 'action' })
    next.playersToAct = Math.max(0, next.playersToAct - 1)
    return afterAction(next)
  }

  if (action === 'check') {
    if (call > 0) return state
    next.log.unshift({ text: `${p.name} checks`, tone: 'action' })
    next.playersToAct = Math.max(0, next.playersToAct - 1)
    return afterAction(next)
  }

  if (action === 'call') {
    const pay = Math.min(p.chips, call)
    p.chips -= pay
    p.bet += pay
    p.totalBet += pay
    next.pot += pay
    if (p.chips === 0) p.allIn = true
    next.log.unshift({
      text: p.allIn ? `${p.name} calls all-in ($${pay})` : `${p.name} calls $${pay}`,
      tone: 'action',
    })
    next.playersToAct = Math.max(0, next.playersToAct - 1)
    return afterAction(next)
  }

  // bet / raise / allin
  let target = raiseTo
  if (action === 'allin') target = p.chips + p.bet
  if (action === 'bet' && next.streetBet === 0) {
    target = Math.max(next.bigBlind, raiseTo)
  }
  if (action === 'raise') {
    target = Math.max(next.streetBet + next.minRaise, raiseTo)
  }

  target = Math.min(target, p.chips + p.bet)
  const pay = target - p.bet
  if (pay <= 0) return state

  const raiseSize = target - next.streetBet
  if (target > next.streetBet) {
    next.minRaise = Math.max(next.minRaise, raiseSize)
    next.streetBet = target
    next.lastAggressive = next.currentIndex
    // everyone else needs to respond
    next.playersToAct = next.players.filter(
      (x) => !x.folded && !x.allIn && x.id !== p.id,
    ).length
  } else {
    next.playersToAct = Math.max(0, next.playersToAct - 1)
  }

  p.chips -= pay
  p.bet += pay
  p.totalBet += pay
  next.pot += pay
  if (p.chips === 0) p.allIn = true

  const label =
    action === 'allin' || p.allIn
      ? `${p.name} shoves all-in ($${target})`
      : next.streetBet === target && call === 0
        ? `${p.name} bets $${pay}`
        : `${p.name} raises to $${target}`
  next.log.unshift({ text: label, tone: 'action' })
  return afterAction(next)
}

export function chooseAiAction(state: PokerState): {
  action: PokerActionType
  raiseTo?: number
} {
  const p = state.players[state.currentIndex]
  const legal = legalActions(state)
  const strength = handStrength(p.hole, state.community)
  const potOdds = legal.callAmount / (state.pot + legal.callAmount + 1)
  const aggression =
    p.personality === 'maniac'
      ? 0.35
      : p.personality === 'aggressive'
        ? 0.22
        : p.personality === 'loose'
          ? 0.12
          : 0.06

  const threshold =
    p.personality === 'tight' ? 0.42 : p.personality === 'loose' ? 0.28 : 0.34

  // fold trash vs big bets
  if (legal.canCall && strength < threshold - 0.15 && legal.callAmount > p.chips * 0.15) {
    if (Math.random() > aggression) return { action: 'fold' }
  }

  if (strength < potOdds - 0.05 && legal.canCall && strength < 0.45) {
    if (Math.random() > aggression + 0.1) return { action: 'fold' }
  }

  // strong hand — raise / bet
  if (strength > 0.62 || (strength > 0.5 && Math.random() < aggression + 0.2)) {
    if (legal.canRaise || legal.canBet) {
      const mult = strength > 0.8 ? 0.85 : 0.55
      const to = Math.floor(
        Math.min(
          legal.maxRaiseTo,
          Math.max(legal.minRaiseTo, state.pot * mult + state.streetBet),
        ),
      )
      if (to >= p.chips + p.bet && strength > 0.7) return { action: 'allin' }
      return { action: legal.canBet ? 'bet' : 'raise', raiseTo: to }
    }
  }

  // bluff occasionally
  if (Math.random() < aggression * 0.45 && (legal.canBet || legal.canRaise)) {
    const to = Math.min(
      legal.maxRaiseTo,
      Math.max(legal.minRaiseTo, Math.floor(state.pot * 0.6) + state.streetBet),
    )
    return { action: legal.canBet ? 'bet' : 'raise', raiseTo: to }
  }

  if (legal.canCheck) return { action: 'check' }
  if (legal.canCall && (strength >= potOdds || legal.callAmount <= state.bigBlind * 2)) {
    return { action: 'call' }
  }
  if (legal.canCall && Math.random() < aggression) return { action: 'call' }
  return legal.canCheck ? { action: 'check' } : { action: 'fold' }
}

export function humanStack(state: PokerState): number {
  return state.players.find((p) => p.isHuman)?.chips ?? 0
}
