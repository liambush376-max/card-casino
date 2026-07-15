import { useState } from 'react'
import { applyWin, formatMoney, type CasinoStats } from '../../lib/bankroll'
import {
  createDeck,
  RANK_VALUE,
  shuffle,
  type Card,
} from '../../lib/cards'
import { evaluateHand } from '../../lib/pokerEval'
import { sounds } from '../../lib/sounds'
import { ChipSelector } from '../ChipStack'
import { GameShell } from '../GameShell'
import { PlayingCard } from '../PlayingCard'

type Updater = (next: CasinoStats | ((s: CasinoStats) => CasinoStats)) => void

type Base = {
  stats: CasinoStats
  onStats: Updater
  onBack: () => void
}

function track(s: CasinoStats, key: string, win: boolean, profit: number) {
  const plays = { ...(s.extraPlays ?? {}) }
  const wins = { ...(s.extraWins ?? {}) }
  plays[key] = (plays[key] ?? 0) + 1
  if (win) wins[key] = (wins[key] ?? 0) + 1
  return applyWin({ ...s, extraPlays: plays, extraWins: wins }, Math.max(0, profit))
}

function BetDock({
  bet,
  setBet,
  bankroll,
  onPlay,
  label = 'Play',
  disabled,
}: {
  bet: number
  setBet: (n: number) => void
  bankroll: number
  onPlay: () => void
  label?: string
  disabled?: boolean
}) {
  return (
    <>
      <ChipSelector
        selected={bet}
        max={bankroll}
        onAdd={(v) => setBet(Math.min(bankroll, bet + v))}
        onClear={() => setBet(0)}
      />
      <button
        type="button"
        className="btn primary large"
        disabled={disabled || bet < 5 || bet > bankroll}
        onClick={onPlay}
      >
        {label}
      </button>
    </>
  )
}

/* ---------- Three Card Poker ---------- */
function evaluateThree(cards: Card[]): { rank: number; name: string; kickers: number[] } {
  const values = cards.map((c) => RANK_VALUE[c.rank]).sort((a, b) => b - a)
  const suits = cards.map((c) => c.suit)
  const flush = suits[0] === suits[1] && suits[1] === suits[2]
  const uniq = [...new Set(values)]
  const straight =
    (uniq.length === 3 && values[0] - values[2] === 2) ||
    (values[0] === 14 && values[1] === 3 && values[2] === 2)
  const counts = new Map<number, number>()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  const trips = [...counts.values()].some((n) => n === 3)
  const pair = [...counts.values()].some((n) => n === 2)
  if (straight && flush) return { rank: 6, name: 'Straight Flush', kickers: values }
  if (trips) return { rank: 5, name: 'Three of a Kind', kickers: values }
  if (straight) return { rank: 4, name: 'Straight', kickers: values }
  if (flush) return { rank: 3, name: 'Flush', kickers: values }
  if (pair) {
    const p = [...counts.entries()].find(([, n]) => n === 2)![0]
    return { rank: 2, name: 'One Pair', kickers: [p, ...values.filter((v) => v !== p)] }
  }
  return { rank: 1, name: 'High Card', kickers: values }
}

function compare3(a: Card[], b: Card[]) {
  const ea = evaluateThree(a)
  const eb = evaluateThree(b)
  if (ea.rank !== eb.rank) return ea.rank - eb.rank
  for (let i = 0; i < ea.kickers.length; i += 1) {
    const d = (ea.kickers[i] ?? 0) - (eb.kickers[i] ?? 0)
    if (d) return d
  }
  return 0
}

function pairPlusPay(cards: Card[]) {
  const ev = evaluateThree(cards)
  if (ev.name === 'Straight Flush') return 40
  if (ev.name === 'Three of a Kind') return 30
  if (ev.name === 'Straight') return 6
  if (ev.name === 'Flush') return 3
  if (ev.name === 'One Pair') return 1
  return 0
}

function dealerQualifiesThree(cards: Card[]) {
  return evaluateThree(cards).kickers[0] >= 12
}

export function ThreeCardPoker({ stats, onStats, onBack }: Base) {
  const [bet, setBet] = useState(25)
  const [pairPlus, setPairPlus] = useState(false)
  const [player, setPlayer] = useState<Card[]>([])
  const [dealer, setDealer] = useState<Card[]>([])
  const [phase, setPhase] = useState<'bet' | 'decide' | 'done'>('bet')
  const [msg, setMsg] = useState('Ante + optional Pair Plus')

  function deal() {
    const deck = shuffle(createDeck())
    setPlayer(deck.slice(0, 3))
    setDealer(deck.slice(3, 6))
    setPhase('decide')
    onStats((s) => ({
      ...s,
      bankroll: s.bankroll - bet - (pairPlus ? bet : 0),
    }))
    setMsg('Play (1x ante) or Fold')
    sounds.deal()
  }

  function finish(play: boolean) {
    const ante = bet
    let returned = 0
    if (pairPlus) returned += bet * pairPlusPay(player)
    if (!play) {
      setMsg(`Fold — Pair Plus ${formatMoney(returned)}`)
      onStats((s) =>
        track(
          { ...s, bankroll: s.bankroll + returned },
          'threecard',
          returned > 0,
          returned - ante - (pairPlus ? ante : 0),
        ),
      )
      setPhase('done')
      return
    }
    onStats((s) => ({ ...s, bankroll: s.bankroll - ante }))
    const dq = dealerQualifiesThree(dealer)
    const cmp = compare3(player, dealer)
    if (!dq) {
      returned += ante * 2
      setMsg('Dealer does not qualify — ante pays')
    } else if (cmp > 0) {
      returned += ante * 4
      setMsg('You win ante + play!')
    } else if (cmp === 0) {
      returned += ante * 2
      setMsg('Push')
    } else {
      setMsg('Dealer wins')
    }
    const stake = ante * (pairPlus ? 3 : 2)
    onStats((s) =>
      track(
        { ...s, bankroll: s.bankroll + returned },
        'threecard',
        returned > 0,
        returned - stake,
      ),
    )
    setPhase('done')
    if (returned > ante) sounds.win()
    else sounds.lose()
  }

  return (
    <GameShell
      title="Three Card Poker"
      subtitle="Ante / Play · Pair Plus"
      bankroll={stats.bankroll}
      onBack={onBack}
      dock={
        phase === 'bet' || phase === 'done' ? (
          <>
            <label className="check-row">
              <input
                type="checkbox"
                checked={pairPlus}
                onChange={(e) => setPairPlus(e.target.checked)}
              />
              Pair Plus side bet
            </label>
            <BetDock bet={bet} setBet={setBet} bankroll={stats.bankroll} onPlay={deal} label="Deal" />
          </>
        ) : (
          <div className="action-row">
            <button type="button" className="btn danger" onClick={() => finish(false)}>
              Fold
            </button>
            <button type="button" className="btn primary" onClick={() => finish(true)}>
              Play
            </button>
          </div>
        )
      }
    >
      <div className="felt mini-felt">
        <HandRow label="Dealer" cards={phase === 'bet' ? [] : dealer} hide={phase === 'decide'} />
        <p className="felt-banner">{msg}</p>
        <HandRow label="You" cards={player} />
      </div>
    </GameShell>
  )
}

function HandRow({ label, cards, hide }: { label: string; cards: Card[]; hide?: boolean }) {
  return (
    <div>
      <div className="zone-label">{label}</div>
      <div className="card-row center-row">
        {cards.map((c) => (
          <PlayingCard key={c.id} card={c} faceDown={hide} />
        ))}
      </div>
    </div>
  )
}

/* ---------- Caribbean Stud ---------- */
export function CaribbeanStud({ stats, onStats, onBack }: Base) {
  const [bet, setBet] = useState(25)
  const [player, setPlayer] = useState<Card[]>([])
  const [dealer, setDealer] = useState<Card[]>([])
  const [phase, setPhase] = useState<'bet' | 'decide' | 'done'>('bet')
  const [msg, setMsg] = useState('Ante, then Call 2x or Fold')

  function deal() {
    const deck = shuffle(createDeck())
    setPlayer(deck.slice(0, 5))
    setDealer(deck.slice(5, 10))
    onStats((s) => ({ ...s, bankroll: s.bankroll - bet }))
    setPhase('decide')
    setMsg('Call (2× ante) or Fold')
    sounds.deal()
  }

  function finish(call: boolean) {
    if (!call) {
      setMsg('Fold')
      onStats((s) => track(s, 'caribbean', false, -bet))
      setPhase('done')
      sounds.fold()
      return
    }
    onStats((s) => ({ ...s, bankroll: s.bankroll - bet * 2 }))
    const d = evaluateHand(dealer)
    const p = evaluateHand(player)
    const qualifies =
      d.rank >= 1 ||
      (dealer.some((c) => c.rank === 'A') && dealer.some((c) => c.rank === 'K'))
    let returned = 0
    if (!qualifies) {
      returned = bet * 2 // ante even money, call push → return call
      setMsg('Dealer does not qualify')
    } else {
      const cmp = p.rank - d.rank || p.kickers[0] - d.kickers[0]
      if (cmp > 0) {
        const bonus: Record<number, number> = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 7, 7: 20, 8: 50, 9: 100 }
        const mult = bonus[p.rank] ?? 1
        returned = bet * 2 + bet * 2 * mult
        setMsg(`${p.name} beats dealer!`)
      } else if (cmp === 0) {
        returned = bet * 3
        setMsg('Push')
      } else setMsg('Dealer wins')
    }
    onStats((s) =>
      track({ ...s, bankroll: s.bankroll + returned }, 'caribbean', returned > bet * 3, returned - bet * 3),
    )
    setPhase('done')
    sounds.win()
  }

  return (
    <GameShell title="Caribbean Stud" subtitle="5-card stud vs dealer" bankroll={stats.bankroll} onBack={onBack} dock={
      phase === 'bet' || phase === 'done' ? (
        <BetDock bet={bet} setBet={setBet} bankroll={stats.bankroll} onPlay={() => { setPhase('bet'); deal() }} label="Deal" />
      ) : (
        <div className="action-row">
          <button type="button" className="btn danger" onClick={() => finish(false)}>Fold</button>
          <button type="button" className="btn primary" onClick={() => finish(true)}>Call 2×</button>
        </div>
      )
    }>
      <div className="felt mini-felt">
        <HandRow label="Dealer" cards={dealer} hide={phase === 'decide'} />
        <p className="felt-banner">{msg}</p>
        <HandRow label="You" cards={player} />
      </div>
    </GameShell>
  )
}

/* ---------- Sic Bo ---------- */
export function SicBoTable({ stats, onStats, onBack }: Base) {
  const [bet, setBet] = useState(25)
  const [pick, setPick] = useState<'big' | 'small' | 'triple'>('big')
  const [dice, setDice] = useState<[number, number, number] | null>(null)
  const [msg, setMsg] = useState('Big / Small / Any Triple')

  function roll() {
    const d: [number, number, number] = [
      1 + Math.floor(Math.random() * 6),
      1 + Math.floor(Math.random() * 6),
      1 + Math.floor(Math.random() * 6),
    ]
    setDice(d)
    const sum = d[0] + d[1] + d[2]
    const triple = d[0] === d[1] && d[1] === d[2]
    let won = 0
    if (pick === 'triple' && triple) won = bet * 30
    else if (pick === 'big' && !triple && sum >= 11) won = bet * 2
    else if (pick === 'small' && !triple && sum <= 10) won = bet * 2
    onStats((s) =>
      track({ ...s, bankroll: s.bankroll - bet + won }, 'sicbo', won > 0, won - bet),
    )
    setMsg(won ? `Sum ${sum} — win ${formatMoney(won)}` : `Sum ${sum} — lose`)
    if (won) sounds.win()
    else sounds.lose()
  }

  return (
    <GameShell title="Sic Bo" subtitle="Three dice · Asian classic" bankroll={stats.bankroll} onBack={onBack} dock={
      <>
        <div className="bet-kinds">
          {(['big', 'small', 'triple'] as const).map((k) => (
            <button key={k} type="button" className={`btn ${pick === k ? 'primary' : ''}`} onClick={() => setPick(k)}>
              {k}
            </button>
          ))}
        </div>
        <BetDock bet={bet} setBet={setBet} bankroll={stats.bankroll} onPlay={roll} label="Roll" />
      </>
    }>
      <div className="felt mini-felt">
        <div className="dice-row">
          {dice ? dice.map((n, i) => <div key={i} className="die">{n}</div>) : <div className="board-placeholder">Three dice</div>}
        </div>
        <p className="felt-banner">{msg}</p>
      </div>
    </GameShell>
  )
}

/* ---------- Solo Bingo ---------- */
export function BingoSolo({ stats, onStats, onBack }: Base) {
  const [bet, setBet] = useState(25)
  const [card, setCard] = useState<number[]>([])
  const [drawn, setDrawn] = useState<number[]>([])
  const [msg, setMsg] = useState('Buy a card, then auto-draw 40 balls')

  function buy() {
    const nums: number[] = []
    while (nums.length < 24) {
      const n = 1 + Math.floor(Math.random() * 75)
      if (!nums.includes(n)) nums.push(n)
    }
    const c = [...nums.slice(0, 12), 0, ...nums.slice(12)]
    setCard(c)
    onStats((s) => ({ ...s, bankroll: s.bankroll - bet }))
    const balls: number[] = []
    const pool = Array.from({ length: 75 }, (_, i) => i + 1)
    while (balls.length < 40) {
      const i = Math.floor(Math.random() * pool.length)
      balls.push(pool.splice(i, 1)[0])
    }
    setDrawn(balls)
    const marked = new Set([...balls, 0])
    const lines = [
      [0, 1, 2, 3, 4], [5, 6, 7, 8, 9], [10, 11, 12, 13, 14], [15, 16, 17, 18, 19], [20, 21, 22, 23, 24],
      [0, 5, 10, 15, 20], [1, 6, 11, 16, 21], [2, 7, 12, 17, 22], [3, 8, 13, 18, 23], [4, 9, 14, 19, 24],
      [0, 6, 12, 18, 24], [4, 8, 12, 16, 20],
    ]
    const hit = lines.some((line) => line.every((i) => marked.has(c[i])))
    const won = hit ? bet * 10 : 0
    onStats((s) => track({ ...s, bankroll: s.bankroll + won }, 'bingo', hit, won - bet))
    setMsg(hit ? `BINGO! Pays ${formatMoney(won)}` : 'No bingo this time')
    if (hit) sounds.win()
    else sounds.lose()
  }

  return (
    <GameShell title="Bingo" subtitle="75-ball · 40-draw card" bankroll={stats.bankroll} onBack={onBack} dock={
      <BetDock bet={bet} setBet={setBet} bankroll={stats.bankroll} onPlay={buy} label="Buy Card" />
    }>
      <div className="felt mini-felt">
        <p className="felt-banner">{msg}</p>
        <div className="bingo-card">
          {(card.length ? card : Array.from({ length: 25 }, (_, i) => i)).map((n, i) => (
            <div key={i} className={`bingo-cell ${card.length && (drawn.includes(n) || n === 0) ? 'hit' : ''}`}>
              {card.length ? (n === 0 ? '★' : n) : '·'}
            </div>
          ))}
        </div>
      </div>
    </GameShell>
  )
}

/* ---------- Red Dog ---------- */
export function RedDogTable({ stats, onStats, onBack }: Base) {
  const [bet, setBet] = useState(25)
  const [left, setLeft] = useState<Card | null>(null)
  const [right, setRight] = useState<Card | null>(null)
  const [mid, setMid] = useState<Card | null>(null)
  const [phase, setPhase] = useState<'bet' | 'raise' | 'done'>('bet')
  const [msg, setMsg] = useState('Like Acey-Deucey with raise')
  const [raiseOn, setRaiseOn] = useState(false)

  function deal() {
    const deck = shuffle(createDeck())
    const a = deck[0]
    const b = deck[1]
    const lo = RANK_VALUE[a.rank] <= RANK_VALUE[b.rank] ? a : b
    const hi = lo === a ? b : a
    setLeft(lo)
    setRight(hi)
    setMid(null)
    onStats((s) => ({ ...s, bankroll: s.bankroll - bet }))
    const spread = RANK_VALUE[hi.rank] - RANK_VALUE[lo.rank] - 1
    if (spread <= 0) {
      setMsg('No spread — lose')
      onStats((s) => track(s, 'reddog', false, -bet))
      setPhase('done')
      return
    }
    setPhase('raise')
    setMsg(`Spread ${spread} — raise equal or call`)
    sounds.deal()
  }

  function resolve(raise: boolean) {
    const deck = shuffle(createDeck())
    const card = deck[0]
    setMid(card)
    setRaiseOn(raise)
    if (raise) onStats((s) => ({ ...s, bankroll: s.bankroll - bet }))
    const lo = RANK_VALUE[left!.rank]
    const hi = RANK_VALUE[right!.rank]
    const m = RANK_VALUE[card.rank]
    const spread = hi - lo - 1
    const stake = raise ? bet * 2 : bet
    let returned = 0
    if (m > lo && m < hi) {
      const mult = spread === 1 ? 5 : spread === 2 ? 4 : spread === 3 ? 2 : 1
      returned = stake + stake * mult
      setMsg(`Hit! ${mult}:1`)
    } else setMsg('Miss')
    onStats((s) =>
      track({ ...s, bankroll: s.bankroll + returned }, 'reddog', returned > 0, returned - stake),
    )
    setPhase('done')
    if (returned) sounds.win()
    else sounds.lose()
  }

  return (
    <GameShell title="Red Dog" subtitle="Raise the spread" bankroll={stats.bankroll} onBack={onBack} dock={
      phase === 'bet' || phase === 'done' ? (
        <BetDock bet={bet} setBet={setBet} bankroll={stats.bankroll} onPlay={deal} label="Deal" />
      ) : (
        <div className="action-row">
          <button type="button" className="btn" onClick={() => resolve(false)}>Call</button>
          <button type="button" className="btn primary" disabled={stats.bankroll < bet} onClick={() => resolve(true)}>Raise</button>
        </div>
      )
    }>
      <div className="felt mini-felt">
        <div className="card-row center-row">
          {left && <PlayingCard card={left} />}
          {mid ? <PlayingCard card={mid} /> : <div className="card-ghost mystery">?</div>}
          {right && <PlayingCard card={right} />}
        </div>
        <p className="felt-banner">{msg}{raiseOn ? ' (raised)' : ''}</p>
      </div>
    </GameShell>
  )
}

/* ---------- Big Six ---------- */
export function BigSixWheel({ stats, onStats, onBack }: Base) {
  const slots = [
    { label: '1', mult: 1, w: 24 },
    { label: '2', mult: 2, w: 15 },
    { label: '5', mult: 5, w: 8 },
    { label: '10', mult: 10, w: 4 },
    { label: '20', mult: 20, w: 2 },
    { label: 'JOKER', mult: 40, w: 1 },
    { label: 'LOGO', mult: 40, w: 1 },
  ]
  const [bet, setBet] = useState(25)
  const [pick, setPick] = useState('1')
  const [land, setLand] = useState<string | null>(null)
  const [msg, setMsg] = useState('Money Wheel / Big Six')

  function spin() {
    const bag: string[] = []
    for (const s of slots) for (let i = 0; i < s.w; i += 1) bag.push(s.label)
    const hit = bag[Math.floor(Math.random() * bag.length)]
    setLand(hit)
    const mult = slots.find((s) => s.label === hit)?.mult ?? 0
    const won = pick === hit ? bet * (mult + 1) : 0
    onStats((s) => track({ ...s, bankroll: s.bankroll - bet + won }, 'bigsix', won > 0, won - bet))
    setMsg(won ? `${hit} — win ${formatMoney(won)}` : `${hit} — miss`)
    if (won) sounds.win()
    else sounds.lose()
  }

  return (
    <GameShell title="Big Six" subtitle="Money Wheel" bankroll={stats.bankroll} onBack={onBack} dock={
      <>
        <div className="bet-kinds">
          {slots.map((s) => (
            <button key={s.label} type="button" className={`btn ${pick === s.label ? 'primary' : ''}`} onClick={() => setPick(s.label)}>
              {s.label} ({s.mult}:1)
            </button>
          ))}
        </div>
        <BetDock bet={bet} setBet={setBet} bankroll={stats.bankroll} onPlay={spin} label="Spin" />
      </>
    }>
      <div className="felt mini-felt">
        <div className="roulette-ball">{land ?? '🎡'}</div>
        <p className="felt-banner">{msg}</p>
      </div>
    </GameShell>
  )
}

/* ---------- Let It Ride ---------- */
export function LetItRideTable({ stats, onStats, onBack }: Base) {
  const [bet, setBet] = useState(15)
  const [cards, setCards] = useState<Card[]>([])
  const [community, setCommunity] = useState<Card[]>([])
  const [phase, setPhase] = useState<'bet' | 'p1' | 'p2' | 'done'>('bet')
  const [active, setActive] = useState([true, true, true])
  const [msg, setMsg] = useState('3 equal bets — pull back twice')

  function deal() {
    const deck = shuffle(createDeck())
    setCards(deck.slice(0, 3))
    setCommunity(deck.slice(3, 5))
    setActive([true, true, true])
    onStats((s) => ({ ...s, bankroll: s.bankroll - bet * 3 }))
    setPhase('p1')
    setMsg('Pull bet #1 or Let It Ride')
    sounds.deal()
  }

  function decide(pull: boolean) {
    if (phase === 'p1') {
      if (pull) {
        setActive((a) => [false, a[1], a[2]])
        onStats((s) => ({ ...s, bankroll: s.bankroll + bet }))
      }
      setPhase('p2')
      setMsg('4th card shown — pull #2 or ride')
      return
    }
    if (phase === 'p2') {
      if (pull) {
        setActive((a) => [a[0], false, a[2]])
        onStats((s) => ({ ...s, bankroll: s.bankroll + bet }))
      }
      const hand = evaluateHand([...cards, ...community])
      const pay: Record<string, number> = {
        'Royal Flush': 1000, 'Straight Flush': 200, 'Four of a Kind': 50,
        'Full House': 11, Flush: 8, Straight: 5, 'Three of a Kind': 3, 'Two Pair': 2, 'One Pair': 1,
      }
      let mult = pay[hand.name] ?? 0
      if (hand.name === 'One Pair') {
        const ranks = [...cards, ...community].map((c) => c.rank)
        const ok = ['10', 'J', 'Q', 'K', 'A'].some((r) => ranks.filter((x) => x === r).length >= 2)
        if (!ok) mult = 0
      }
      const units = (pull ? [active[0], false, true] : [...active]).filter(Boolean).length
      const won = bet * units * (mult > 0 ? mult + 1 : 0)
      onStats((s) =>
        track({ ...s, bankroll: s.bankroll + won }, 'letitride', won > 0, won - bet * units),
      )
      setMsg(`${hand.name} · ${units} bets · ${won ? formatMoney(won) : 'lose'}`)
      setPhase('done')
      if (won) sounds.win()
      else sounds.lose()
    }
  }

  const shownCommunity = phase === 'p1' ? community.slice(0, 1) : community

  return (
    <GameShell title="Let It Ride" subtitle="Pull bets as cards come" bankroll={stats.bankroll} onBack={onBack} dock={
      phase === 'bet' || phase === 'done' ? (
        <BetDock bet={bet} setBet={setBet} bankroll={stats.bankroll} onPlay={deal} label="Deal (3× bet)" disabled={bet * 3 > stats.bankroll} />
      ) : (
        <div className="action-row">
          <button type="button" className="btn" onClick={() => decide(true)}>Pull Bet</button>
          <button type="button" className="btn primary" onClick={() => decide(false)}>Let It Ride</button>
        </div>
      )
    }>
      <div className="felt mini-felt">
        <div className="card-row center-row">
          {shownCommunity.map((c) => <PlayingCard key={c.id} card={c} />)}
          {phase === 'p1' && <div className="card-ghost" />}
        </div>
        <p className="felt-banner">{msg}</p>
        <div className="card-row center-row">
          {cards.map((c) => <PlayingCard key={c.id} card={c} />)}
        </div>
      </div>
    </GameShell>
  )
}

/* ---------- Pai Gow (simplified) ---------- */
export function PaiGowTable({ stats, onStats, onBack }: Base) {
  const [bet, setBet] = useState(25)
  const [seven, setSeven] = useState<Card[]>([])
  const [high, setHigh] = useState<Card[]>([])
  const [low, setLow] = useState<Card[]>([])
  const [dealerH, setDealerH] = useState<Card[]>([])
  const [dealerL, setDealerL] = useState<Card[]>([])
  const [phase, setPhase] = useState<'bet' | 'set' | 'done'>('bet')
  const [msg, setMsg] = useState('Set 5-card high + 2-card low')

  function deal() {
    const deck = shuffle(createDeck())
    setSeven(deck.slice(0, 7))
    setHigh([])
    setLow([])
    const d = deck.slice(7, 14)
    // dealer house way: top 5 by eval remaining 2
    const dh = d.slice(0, 5)
    const dl = d.slice(5)
    setDealerH(dh)
    setDealerL(dl)
    onStats((s) => ({ ...s, bankroll: s.bankroll - bet }))
    setPhase('set')
    setMsg('Pick 2 cards for the low hand')
    sounds.deal()
  }

  function toggle(card: Card) {
    if (phase !== 'set') return
    if (low.find((c) => c.id === card.id)) {
      setLow(low.filter((c) => c.id !== card.id))
      return
    }
    if (low.length >= 2) return
    setLow([...low, card])
  }

  function lock() {
    if (low.length !== 2) return
    const h = seven.filter((c) => !low.some((l) => l.id === c.id))
    setHigh(h)
    const pHigh = evaluateHand(h)
    const dHigh = evaluateHand(dealerH)
    const pLow = RANK_VALUE[low[0].rank] + RANK_VALUE[low[1].rank]
    const dLow = RANK_VALUE[dealerL[0].rank] + RANK_VALUE[dealerL[1].rank]
    const highWin = pHigh.rank > dHigh.rank || (pHigh.rank === dHigh.rank && pHigh.kickers[0] > dHigh.kickers[0])
    const lowWin = pLow > dLow
    let returned = 0
    if (highWin && lowWin) {
      returned = bet + Math.floor(bet * 0.95)
      setMsg('You win both hands!')
    } else if (!highWin && !lowWin) {
      setMsg('Dealer wins both')
    } else {
      returned = bet
      setMsg('Split — push')
    }
    onStats((s) =>
      track({ ...s, bankroll: s.bankroll + returned }, 'paigow', returned > bet, returned - bet),
    )
    setPhase('done')
    if (returned > bet) sounds.win()
    else if (returned === 0) sounds.lose()
  }

  return (
    <GameShell title="Pai Gow Poker" subtitle="7 cards · high & low" bankroll={stats.bankroll} onBack={onBack} dock={
      phase === 'bet' || phase === 'done' ? (
        <BetDock bet={bet} setBet={setBet} bankroll={stats.bankroll} onPlay={deal} label="Deal" />
      ) : (
        <button type="button" className="btn primary large" disabled={low.length !== 2} onClick={lock}>
          Lock Hands
        </button>
      )
    }>
      <div className="felt mini-felt">
        <p className="felt-banner">{msg}</p>
        <div className="card-row center-row wrap">
          {seven.map((c) => (
            <button key={c.id} type="button" className={`vp-card ${low.some((l) => l.id === c.id) ? 'held' : ''}`} onClick={() => toggle(c)}>
              <PlayingCard card={c} small />
            </button>
          ))}
        </div>
        {phase === 'done' && (
          <p className="hint">Dealer high {evaluateHand(dealerH).name} · your high {high.length ? evaluateHand(high).name : '—'}</p>
        )}
      </div>
    </GameShell>
  )
}

/* ---------- Chuck-a-Luck ---------- */
export function ChuckALuck({ stats, onStats, onBack }: Base) {
  const [bet, setBet] = useState(25)
  const [face, setFace] = useState(6)
  const [dice, setDice] = useState<number[]>([])
  const [msg, setMsg] = useState('Pick a face · birdcage dice')

  function play() {
    const d = [1, 1, 1].map(() => 1 + Math.floor(Math.random() * 6))
    setDice(d)
    const hits = d.filter((x) => x === face).length
    const won = hits === 0 ? 0 : bet * (hits + 1)
    onStats((s) => track({ ...s, bankroll: s.bankroll - bet + won }, 'chuck', won > 0, won - bet))
    setMsg(hits ? `${hits} hit(s) — ${formatMoney(won)}` : 'No hits')
    if (won) sounds.win()
    else sounds.lose()
  }

  return (
    <GameShell title="Chuck-a-Luck" subtitle="Birdcage · triple dice" bankroll={stats.bankroll} onBack={onBack} dock={
      <>
        <div className="bet-kinds">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <button key={n} type="button" className={`btn ${face === n ? 'primary' : ''}`} onClick={() => setFace(n)}>{n}</button>
          ))}
        </div>
        <BetDock bet={bet} setBet={setBet} bankroll={stats.bankroll} onPlay={play} label="Roll" />
      </>
    }>
      <div className="felt mini-felt">
        <div className="dice-row">{dice.map((n, i) => <div key={i} className="die">{n}</div>)}</div>
        <p className="felt-banner">{msg}</p>
      </div>
    </GameShell>
  )
}

/* ---------- Horse Race ---------- */
export function HorseRace({ stats, onStats, onBack }: Base) {
  const horses = ['Thunder', 'Silver', 'Comet', 'Daisy', 'Blaze', 'Nudge']
  const [bet, setBet] = useState(25)
  const [pick, setPick] = useState(0)
  const [pos, setPos] = useState(horses.map(() => 0))
  const [racing, setRacing] = useState(false)
  const [msg, setMsg] = useState('Pick a horse · first to 20')

  function race() {
    if (racing) return
    onStats((s) => ({ ...s, bankroll: s.bankroll - bet }))
    setRacing(true)
    setPos(horses.map(() => 0))
    sounds.chip()
    let p = horses.map(() => 0)
    const timer = window.setInterval(() => {
      const i = Math.floor(Math.random() * horses.length)
      p = p.map((v, idx) => (idx === i ? v + 1 + Math.floor(Math.random() * 2) : v))
      setPos([...p])
      if (p.some((v) => v >= 20)) {
        window.clearInterval(timer)
        const winner = p.indexOf(Math.max(...p))
        const won = winner === pick ? bet * 5 : 0
        onStats((s) => track({ ...s, bankroll: s.bankroll + won }, 'horserace', won > 0, won - bet))
        setMsg(`${horses[winner]} wins!${won ? ` You collect ${formatMoney(won)}` : ''}`)
        setRacing(false)
        if (won) sounds.win()
        else sounds.lose()
      }
    }, 120)
  }

  return (
    <GameShell title="Horse Race" subtitle="Pari-mutuel sprint" bankroll={stats.bankroll} onBack={onBack} dock={
      <>
        <div className="bet-kinds">
          {horses.map((h, i) => (
            <button key={h} type="button" className={`btn ${pick === i ? 'primary' : ''}`} onClick={() => setPick(i)} disabled={racing}>
              {h}
            </button>
          ))}
        </div>
        <BetDock bet={bet} setBet={setBet} bankroll={stats.bankroll} onPlay={race} label="Race" disabled={racing} />
      </>
    }>
      <div className="felt mini-felt horse-track">
        {horses.map((h, i) => (
          <div key={h} className="horse-lane">
            <span>{h}</span>
            <div className="track"><div className="horse" style={{ left: `${(pos[i] / 20) * 100}%` }}>🐎</div></div>
          </div>
        ))}
        <p className="felt-banner">{msg}</p>
      </div>
    </GameShell>
  )
}

/* ---------- Sports Book ---------- */
export function SportsBook({ stats, onStats, onBack }: Base) {
  const props = [
    { id: 'a', text: 'Home team covers -3.5', odds: 1.91 },
    { id: 'b', text: 'Over 48.5 points', odds: 1.87 },
    { id: 'c', text: 'Player scores anytime', odds: 2.4 },
    { id: 'd', text: 'Under 2.5 goals', odds: 2.1 },
    { id: 'e', text: 'Fight goes the distance', odds: 1.7 },
  ]
  const [bet, setBet] = useState(25)
  const [pick, setPick] = useState('a')
  const [msg, setMsg] = useState('Place a prop — quick settle')

  function place() {
    const prop = props.find((p) => p.id === pick)!
    const win = Math.random() < 1 / prop.odds
    const won = win ? Math.floor(bet * prop.odds) : 0
    onStats((s) => track({ ...s, bankroll: s.bankroll - bet + won }, 'sportsbook', win, won - bet))
    setMsg(win ? `Hit! ${prop.text} pays ${formatMoney(won)}` : `Miss — ${prop.text}`)
    if (win) sounds.win()
    else sounds.lose()
  }

  return (
    <GameShell title="Sports Book" subtitle="Simulated props" bankroll={stats.bankroll} onBack={onBack} dock={
      <BetDock bet={bet} setBet={setBet} bankroll={stats.bankroll} onPlay={place} label="Place Bet" />
    }>
      <div className="felt mini-felt">
        <div className="sports-list">
          {props.map((p) => (
            <button key={p.id} type="button" className={`sports-row ${pick === p.id ? 'active' : ''}`} onClick={() => setPick(p.id)}>
              <span>{p.text}</span>
              <em>{p.odds.toFixed(2)}</em>
            </button>
          ))}
        </div>
        <p className="felt-banner">{msg}</p>
      </div>
    </GameShell>
  )
}

/* ---------- Ultimate Texas Hold'em (vs dealer) ---------- */
export function UltimateHoldem({ stats, onStats, onBack }: Base) {
  const [bet, setBet] = useState(25)
  const [hole, setHole] = useState<Card[]>([])
  const [board, setBoard] = useState<Card[]>([])
  const [dealer, setDealer] = useState<Card[]>([])
  const [phase, setPhase] = useState<'bet' | 'pre' | 'flop' | 'river' | 'done'>('bet')
  const [msg, setMsg] = useState('Ante + Blind · raise 4x/3x/1x')

  function deal() {
    const deck = shuffle(createDeck())
    setHole(deck.slice(0, 2))
    setDealer(deck.slice(2, 4))
    setBoard(deck.slice(4, 9))
    onStats((s) => ({ ...s, bankroll: s.bankroll - bet * 2 }))
    setPhase('pre')
    setMsg('Raise 4× or Check')
    sounds.deal()
  }

  function raise(mult: number) {
    onStats((s) => ({ ...s, bankroll: s.bankroll - bet * mult }))
    showdown(mult)
  }

  function check() {
    if (phase === 'pre') {
      setPhase('flop')
      setMsg('Flop — raise 3× or Check')
    } else if (phase === 'flop') {
      setPhase('river')
      setMsg('River — raise 1× or Fold')
    }
  }

  function showdown(playMult: number) {
    const p = evaluateHand([...hole, ...board])
    const d = evaluateHand([...dealer, ...board])
    const dealerQual = d.rank >= 1 // pair or better
    let returned = 0
    if (playMult === 0) {
      setMsg('Fold')
      onStats((s) => track(s, 'ultimate', false, -bet * 2))
      setPhase('done')
      return
    }
    const cmp = p.rank - d.rank || p.kickers[0] - d.kickers[0]
    if (!dealerQual) {
      returned = bet * 2 + bet * playMult // ante pays, play push, blind by rules often push
      setMsg('Dealer misses qualify')
    } else if (cmp > 0) {
      returned = bet * 2 + bet * playMult * 2 + bet // blind 1:1 simplified
      setMsg(`You win with ${p.name}`)
    } else if (cmp === 0) {
      returned = bet * 2 + bet * playMult
      setMsg('Push')
    } else setMsg(`Dealer ${d.name} wins`)
    const stake = bet * (2 + playMult)
    onStats((s) =>
      track({ ...s, bankroll: s.bankroll + returned }, 'ultimate', returned > stake, returned - stake),
    )
    setPhase('done')
    if (returned > stake) sounds.win()
    else sounds.lose()
  }

  const shown =
    phase === 'pre' ? [] : phase === 'flop' ? board.slice(0, 3) : board

  return (
    <GameShell title="Ultimate Hold'em" subtitle="Vs dealer · raise your play" bankroll={stats.bankroll} onBack={onBack} dock={
      phase === 'bet' || phase === 'done' ? (
        <BetDock bet={bet} setBet={setBet} bankroll={stats.bankroll} onPlay={deal} label="Deal" disabled={bet * 2 > stats.bankroll} />
      ) : phase === 'pre' ? (
        <div className="action-row">
          <button type="button" className="btn primary" onClick={() => raise(4)}>Raise 4×</button>
          <button type="button" className="btn" onClick={check}>Check</button>
        </div>
      ) : phase === 'flop' ? (
        <div className="action-row">
          <button type="button" className="btn primary" onClick={() => raise(3)}>Raise 3×</button>
          <button type="button" className="btn" onClick={check}>Check</button>
        </div>
      ) : (
        <div className="action-row">
          <button type="button" className="btn primary" onClick={() => raise(1)}>Raise 1×</button>
          <button type="button" className="btn danger" onClick={() => showdown(0)}>Fold</button>
        </div>
      )
    }>
      <div className="felt mini-felt">
        <div className="card-row center-row">
          {shown.map((c) => <PlayingCard key={c.id} card={c} />)}
        </div>
        <p className="felt-banner">{msg}</p>
        <div className="card-row center-row">
          {hole.map((c) => <PlayingCard key={c.id} card={c} />)}
        </div>
        {phase === 'done' && (
          <div className="card-row center-row">
            {dealer.map((c) => <PlayingCard key={c.id} card={c} small />)}
          </div>
        )}
      </div>
    </GameShell>
  )
}

/* ---------- Coin Flip ---------- */
export function CoinFlip({ stats, onStats, onBack }: Base) {
  const [bet, setBet] = useState(25)
  const [side, setSide] = useState<'heads' | 'tails'>('heads')
  const [msg, setMsg] = useState('Call it in the air')
  const [face, setFace] = useState<'H' | 'T' | '?'>('?')

  function flip() {
    const land = Math.random() < 0.5 ? 'heads' : 'tails'
    setFace(land === 'heads' ? 'H' : 'T')
    const won = land === side ? bet * 2 : 0
    onStats((s) => track({ ...s, bankroll: s.bankroll - bet + won }, 'coinflip', won > 0, won - bet))
    setMsg(won ? `${land} — you win!` : `${land} — lose`)
    if (won) sounds.win()
    else sounds.lose()
  }

  return (
    <GameShell title="Coin Flip" subtitle="Even money · high volatility snack" bankroll={stats.bankroll} onBack={onBack} dock={
      <>
        <div className="bet-kinds">
          <button type="button" className={`btn ${side === 'heads' ? 'primary' : ''}`} onClick={() => setSide('heads')}>Heads</button>
          <button type="button" className={`btn ${side === 'tails' ? 'primary' : ''}`} onClick={() => setSide('tails')}>Tails</button>
        </div>
        <BetDock bet={bet} setBet={setBet} bankroll={stats.bankroll} onPlay={flip} label="Flip" />
      </>
    }>
      <div className="felt mini-felt">
        <div className="roulette-ball">{face}</div>
        <p className="felt-banner">{msg}</p>
      </div>
    </GameShell>
  )
}
