import { SUIT_SYMBOL, isRed, type Card } from '../lib/cards'

interface Props {
  card?: Card | null
  faceDown?: boolean
  small?: boolean
  dealDelay?: number
}

export function PlayingCard({
  card,
  faceDown = false,
  small = false,
  dealDelay = 0,
}: Props) {
  const hidden = faceDown || !card
  const red = card ? isRed(card.suit) : false

  return (
    <div
      className={`playing-card ${small ? 'small' : ''} ${hidden ? 'back' : ''} ${red ? 'red' : 'black'}`}
      style={{ animationDelay: `${dealDelay}ms` }}
      aria-label={hidden ? 'Face-down card' : `${card!.rank} of ${card!.suit}`}
    >
      {hidden ? (
        <div className="card-back-pattern" />
      ) : (
        <>
          <div className="card-corner top">
            <span>{card!.rank}</span>
            <span>{SUIT_SYMBOL[card!.suit]}</span>
          </div>
          <div className="card-pip">{SUIT_SYMBOL[card!.suit]}</div>
          <div className="card-corner bottom">
            <span>{card!.rank}</span>
            <span>{SUIT_SYMBOL[card!.suit]}</span>
          </div>
        </>
      )}
    </div>
  )
}
