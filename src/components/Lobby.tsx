import { useState } from 'react'
import { BROKE_THRESHOLD, formatMoney, type CasinoStats } from '../lib/bankroll'
import type { GameCategory, Screen } from '../types'

type GameDef = {
  id: Screen
  category: GameCategory
  eyebrow: string
  title: string
  blurb: string[]
  accent: string
  stat: (s: CasinoStats) => string
}

const GAMES: GameDef[] = [
  { id: 'blackjack', category: 'tables', eyebrow: 'Classic', title: 'Blackjack', blurb: ['6-deck shoe', 'Split · Double · Ins'], accent: 'blackjack-card', stat: (s) => `${s.blackjackHands} hands` },
  { id: 'poker', category: 'tables', eyebrow: 'No-Limit', title: "Hold'em", blurb: ['4 AI seats', 'Full streets'], accent: 'poker-card', stat: (s) => `${s.pokerHands} hands` },
  { id: 'ultimate', category: 'tables', eyebrow: 'Vs Dealer', title: "Ultimate Hold'em", blurb: ['Raise 4x/3x/1x', 'Blind + ante'], accent: 'ultimate-card', stat: (s) => `${s.extraPlays?.ultimate ?? 0} hands` },
  { id: 'threecard', category: 'cards', eyebrow: 'Stud', title: 'Three Card Poker', blurb: ['Ante/Play', 'Pair Plus'], accent: 'tcp-card', stat: (s) => `${s.extraPlays?.threecard ?? 0} hands` },
  { id: 'caribbean', category: 'cards', eyebrow: 'Stud', title: 'Caribbean Stud', blurb: ['5-card vs dealer', 'Call 2×'], accent: 'caribbean-card', stat: (s) => `${s.extraPlays?.caribbean ?? 0} hands` },
  { id: 'letitride', category: 'cards', eyebrow: 'Machine', title: 'Let It Ride', blurb: ['3 bets', 'Pull twice'], accent: 'lir-card', stat: (s) => `${s.extraPlays?.letitride ?? 0} hands` },
  { id: 'paigow', category: 'cards', eyebrow: 'Asian', title: 'Pai Gow Poker', blurb: ['7 cards', 'High & low'], accent: 'paigow-card', stat: (s) => `${s.extraPlays?.paigow ?? 0} hands` },
  { id: 'baccarat', category: 'cards', eyebrow: 'Shoe', title: 'Baccarat', blurb: ['P/B/Tie', 'Tableau'], accent: 'baccarat-card', stat: (s) => `${s.baccaratHands} hands` },
  { id: 'war', category: 'cards', eyebrow: 'Duel', title: 'Casino War', blurb: ['High card', 'Go to war'], accent: 'war-card', stat: (s) => `${s.warHands} wars` },
  { id: 'highlow', category: 'cards', eyebrow: 'Spread', title: 'High-Low', blurb: ['Acey-Deucey', 'Up to 5:1'], accent: 'highlow-card', stat: (s) => `${s.highLowHands} deals` },
  { id: 'reddog', category: 'cards', eyebrow: 'Spread', title: 'Red Dog', blurb: ['Raise spreads', 'Classic'], accent: 'reddog-card', stat: (s) => `${s.extraPlays?.reddog ?? 0} deals` },
  { id: 'videopoker', category: 'machines', eyebrow: 'Video', title: 'Video Poker', blurb: ['Jacks or Better', 'Royal 800:1'], accent: 'videopoker-card', stat: (s) => `${s.videoPokerHands} hands` },
  { id: 'slots', category: 'machines', eyebrow: 'Reels', title: 'Lucky Slots', blurb: ['Triple reel', 'Diamonds'], accent: 'slots-card', stat: (s) => `${s.slotsSpins} spins` },
  { id: 'keno', category: 'machines', eyebrow: 'Board', title: 'Keno', blurb: ['Pick 8', 'Draw 20'], accent: 'keno-card', stat: (s) => `${s.kenoRounds} draws` },
  { id: 'bingo', category: 'machines', eyebrow: 'Hall', title: 'Bingo', blurb: ['75-ball', 'Card prizes'], accent: 'bingo-card', stat: (s) => `${s.extraPlays?.bingo ?? 0} cards` },
  { id: 'roulette', category: 'wheels', eyebrow: 'Wheel', title: 'Roulette', blurb: ['European', '35:1 top'], accent: 'roulette-card', stat: (s) => `${s.rouletteSpins} spins` },
  { id: 'bigsix', category: 'wheels', eyebrow: 'Wheel', title: 'Big Six', blurb: ['Money wheel', 'Joker/Logo'], accent: 'bigsix-card', stat: (s) => `${s.extraPlays?.bigsix ?? 0} spins` },
  { id: 'coinflip', category: 'wheels', eyebrow: 'Quick', title: 'Coin Flip', blurb: ['Even money', 'Instant'], accent: 'coin-card', stat: (s) => `${s.extraPlays?.coinflip ?? 0} flips` },
  { id: 'craps', category: 'dice', eyebrow: 'Dice', title: 'Craps', blurb: ['Pass line', 'Point'], accent: 'craps-card', stat: (s) => `${s.crapsRounds} shoots` },
  { id: 'sicbo', category: 'dice', eyebrow: 'Dice', title: 'Sic Bo', blurb: ['Big/Small', 'Triples'], accent: 'sicbo-card', stat: (s) => `${s.extraPlays?.sicbo ?? 0} rolls` },
  { id: 'chuck', category: 'dice', eyebrow: 'Cage', title: 'Chuck-a-Luck', blurb: ['Pick a face', '3 dice'], accent: 'chuck-card', stat: (s) => `${s.extraPlays?.chuck ?? 0} rolls` },
  { id: 'horserace', category: 'specialty', eyebrow: 'Track', title: 'Horse Race', blurb: ['6 horses', '5:1 winner'], accent: 'horse-card', stat: (s) => `${s.extraPlays?.horserace ?? 0} races` },
  { id: 'sportsbook', category: 'specialty', eyebrow: 'Book', title: 'Sports Book', blurb: ['Prop bets', 'Live odds'], accent: 'sports-card', stat: (s) => `${s.extraPlays?.sportsbook ?? 0} tickets` },
]

const CATEGORIES: { id: GameCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'tables', label: 'Tables' },
  { id: 'cards', label: 'Cards' },
  { id: 'wheels', label: 'Wheels' },
  { id: 'dice', label: 'Dice' },
  { id: 'machines', label: 'Machines' },
  { id: 'specialty', label: 'Specialty' },
]

interface Props {
  stats: CasinoStats
  onPlay: (screen: Screen) => void
  onReset: () => void
  muted: boolean
  onToggleMute: () => void
}

export function Lobby({ stats, onPlay, onReset, muted, onToggleMute }: Props) {
  const broke = stats.bankroll < BROKE_THRESHOLD
  const [filter, setFilter] = useState<GameCategory | 'all'>('all')
  const list = filter === 'all' ? GAMES : GAMES.filter((g) => g.category === filter)

  return (
    <div className="lobby">
      <div className="lobby-bg" />
      <header className="lobby-header">
        <div>
          <p className="eyebrow">Welcome to</p>
          <h1>Card Casino</h1>
          <p className="tagline">
            {GAMES.length}+ games, multiplayer rooms, and a Cash Office that never leaves you stranded.
          </p>
        </div>
        <div className="lobby-actions">
          <button type="button" className="btn ghost" onClick={onToggleMute}>
            {muted ? 'Sound Off' : 'Sound On'}
          </button>
          <button type="button" className="btn ghost" onClick={onReset}>
            Reset Career
          </button>
        </div>
      </header>

      {broke && (
        <div className="broke-banner lobby-broke">
          Low on chips? Grab a bailout or spin the fortune wheel.
          <button type="button" className="btn primary" onClick={() => onPlay('cash')}>
            Get Chips
          </button>
        </div>
      )}

      <section className="bankroll-panel">
        <div>
          <span>Bankroll</span>
          <strong>{formatMoney(stats.bankroll)}</strong>
        </div>
        <div>
          <span>High Water</span>
          <strong>{formatMoney(stats.highWater)}</strong>
        </div>
        <div>
          <span>Comps / Debt</span>
          <strong>
            {stats.compPoints} pts
            {stats.loanDebt > 0 ? ` · −${formatMoney(stats.loanDebt)}` : ''}
          </strong>
        </div>
      </section>

      <section className="feature-row">
        <button type="button" className="feature-tile mp-tile" onClick={() => onPlay('multiplayer')}>
          <p className="eyebrow">Live</p>
          <h2>Multiplayer Lounge</h2>
          <p>Host or join rooms for Party Poker, Blackjack, Roulette &amp; Bingo across browser tabs.</p>
        </button>
        <button type="button" className="feature-tile cash-tile" onClick={() => onPlay('cash')}>
          <p className="eyebrow">Vault</p>
          <h2>Cash Office</h2>
          <p>Daily bonus, bailouts, loans, scratchers, fortune wheel, comps &amp; soft rescue.</p>
        </button>
      </section>

      <div className="filter-row">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`btn ${filter === c.id ? 'primary' : 'ghost'}`}
            onClick={() => setFilter(c.id)}
          >
            {c.label}
          </button>
        ))}
      </div>

      <section className="game-grid big-grid">
        {list.map((game) => (
          <article key={game.id} className={`game-card ${game.accent}`}>
            <div className="game-card-glow" />
            <p className="eyebrow">{game.eyebrow}</p>
            <h2>{game.title}</h2>
            <ul>
              {game.blurb.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <div className="game-meta">
              <span>{game.stat(stats)}</span>
            </div>
            <button type="button" className="btn primary wide" onClick={() => onPlay(game.id)}>
              Play
            </button>
          </article>
        ))}
      </section>

      <footer className="lobby-footer">
        <p>
          Entertainment chips only · {GAMES.length} single-player titles · 4 multiplayer modes · open
          another tab to party up
        </p>
      </footer>
    </div>
  )
}
