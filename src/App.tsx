import { useEffect, useState } from 'react'
import { BaccaratTable } from './components/BaccaratTable'
import { BlackjackTable } from './components/BlackjackTable'
import { CashOffice } from './components/CashOffice'
import { CrapsTable } from './components/CrapsTable'
import {
  BigSixWheel,
  BingoSolo,
  CaribbeanStud,
  ChuckALuck,
  CoinFlip,
  HorseRace,
  LetItRideTable,
  PaiGowTable,
  RedDogTable,
  SicBoTable,
  SportsBook,
  ThreeCardPoker,
  UltimateHoldem,
} from './components/games/ExtraGames'
import { HighLowTable } from './components/HighLowTable'
import { KenoTable } from './components/KenoTable'
import { Lobby } from './components/Lobby'
import { MultiplayerHub } from './components/MultiplayerHub'
import { PokerTable } from './components/PokerTable'
import { RouletteTable } from './components/RouletteTable'
import { SlotsTable } from './components/SlotsTable'
import { VideoPokerTable } from './components/VideoPokerTable'
import { WarTable } from './components/WarTable'
import {
  loadStats,
  resetStats,
  saveStats,
  type CasinoStats,
} from './lib/bankroll'
import { isMuted, setMuted } from './lib/sounds'
import type { Screen } from './types'

export default function App() {
  const [screen, setScreen] = useState<Screen>('lobby')
  const [stats, setStats] = useState<CasinoStats>(() => loadStats())
  const [muted, setMutedState] = useState(() => isMuted())

  useEffect(() => {
    saveStats(stats)
  }, [stats])

  const back = () => setScreen('lobby')
  const gameProps = {
    stats,
    onStats: setStats as (next: CasinoStats | ((s: CasinoStats) => CasinoStats)) => void,
    onBack: back,
  }

  return (
    <div className="app-shell">
      {screen === 'lobby' && (
        <Lobby
          stats={stats}
          muted={muted}
          onToggleMute={() => {
            const next = !muted
            setMuted(next)
            setMutedState(next)
          }}
          onPlay={setScreen}
          onReset={() => setStats(resetStats())}
        />
      )}
      {screen === 'cash' && <CashOffice {...gameProps} />}
      {screen === 'multiplayer' && <MultiplayerHub {...gameProps} />}
      {screen === 'blackjack' && <BlackjackTable {...gameProps} />}
      {screen === 'poker' && <PokerTable {...gameProps} />}
      {screen === 'roulette' && <RouletteTable {...gameProps} />}
      {screen === 'baccarat' && <BaccaratTable {...gameProps} />}
      {screen === 'war' && <WarTable {...gameProps} />}
      {screen === 'highlow' && <HighLowTable {...gameProps} />}
      {screen === 'videopoker' && <VideoPokerTable {...gameProps} />}
      {screen === 'keno' && <KenoTable {...gameProps} />}
      {screen === 'craps' && <CrapsTable {...gameProps} />}
      {screen === 'slots' && <SlotsTable {...gameProps} />}
      {screen === 'threecard' && <ThreeCardPoker {...gameProps} />}
      {screen === 'caribbean' && <CaribbeanStud {...gameProps} />}
      {screen === 'sicbo' && <SicBoTable {...gameProps} />}
      {screen === 'bingo' && <BingoSolo {...gameProps} />}
      {screen === 'reddog' && <RedDogTable {...gameProps} />}
      {screen === 'bigsix' && <BigSixWheel {...gameProps} />}
      {screen === 'letitride' && <LetItRideTable {...gameProps} />}
      {screen === 'paigow' && <PaiGowTable {...gameProps} />}
      {screen === 'chuck' && <ChuckALuck {...gameProps} />}
      {screen === 'horserace' && <HorseRace {...gameProps} />}
      {screen === 'sportsbook' && <SportsBook {...gameProps} />}
      {screen === 'ultimate' && <UltimateHoldem {...gameProps} />}
      {screen === 'coinflip' && <CoinFlip {...gameProps} />}
    </div>
  )
}
