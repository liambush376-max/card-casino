import type { ReactNode } from 'react'
import { formatMoney } from '../lib/bankroll'

interface Props {
  title: string
  subtitle: string
  bankroll: number
  onBack: () => void
  children: ReactNode
  dock?: ReactNode
  className?: string
}

export function GameShell({
  title,
  subtitle,
  bankroll,
  onBack,
  children,
  dock,
  className = '',
}: Props) {
  return (
    <div className={`table-screen ${className}`}>
      <div className="table-topbar">
        <button type="button" className="btn ghost" onClick={onBack}>
          ← Lobby
        </button>
        <div className="table-title">
          <h2>{title}</h2>
          <span>{subtitle}</span>
        </div>
        <div className="bank-pill">{formatMoney(bankroll)}</div>
      </div>
      {children}
      {dock && <div className="action-dock">{dock}</div>}
    </div>
  )
}
