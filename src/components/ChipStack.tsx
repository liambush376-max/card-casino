import { CHIP_VALUES, type ChipValue } from '../lib/bankroll'

const CHIP_CLASS: Record<ChipValue, string> = {
  5: 'chip-white',
  25: 'chip-red',
  100: 'chip-blue',
  500: 'chip-purple',
  1000: 'chip-black',
}

interface SelectorProps {
  selected: number
  onAdd: (value: ChipValue) => void
  onClear: () => void
  disabled?: boolean
  max: number
}

export function ChipSelector({
  selected,
  onAdd,
  onClear,
  disabled,
  max,
}: SelectorProps) {
  return (
    <div className="chip-selector">
      <div className="chip-row">
        {CHIP_VALUES.map((value) => (
          <button
            key={value}
            type="button"
            className={`chip ${CHIP_CLASS[value]}`}
            disabled={disabled || value > max}
            onClick={() => onAdd(value)}
            title={`$${value}`}
          >
            <span>{value >= 1000 ? `${value / 1000}K` : value}</span>
          </button>
        ))}
      </div>
      <div className="bet-readout">
        <span>Bet</span>
        <strong>${selected.toLocaleString()}</strong>
        <button type="button" className="btn ghost" onClick={onClear} disabled={disabled || selected === 0}>
          Clear
        </button>
      </div>
    </div>
  )
}

export function Chip({ value }: { value: ChipValue }) {
  return (
    <div className={`chip ${CHIP_CLASS[value]} static`}>
      <span>{value >= 1000 ? `${value / 1000}K` : value}</span>
    </div>
  )
}
