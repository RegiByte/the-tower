/**
 * A worker's identity colour (decision `worker-colours`): an extension's `hue` contribution, whether a card draws its
 * wash, and the rules every renderer adds to draw it. Drawing it in a document's theme is `hue-drawn.ts`'s.
 */
import type { Board, Card } from '../bridge/board.ts'
import type { AddedHue } from './extensions.ts'

/** A card's hue: the first extension's in fold order to add one; none when no extension colours it. @since 2.193 */
export const hueOf = (board: Pick<Board, 'adds'>, card: Pick<Card, 'id'>): AddedHue | undefined => board.adds[`card:${card.id}`]?.hue

/**
 * A card's hue as its worker's head draws it (the page's worker head, which Tower 3D's desk mounts, and the phone's
 * worker header): only when its extension asks for the head too (`head`), since an identity colour is for telling
 * cards apart in a list; none otherwise, and the head is the theme's. @since 2.%NEXT:tower%
 */
export const headHueOf = (board: Pick<Board, 'adds'>, card: Pick<Card, 'id'>): AddedHue | undefined => {
  const hue = hueOf(board, card)
  return hue?.head ? hue : undefined
}

/** Whether a card draws its hue's wash: its extension asks for one, and the card isn't waiting on the user's answer. @since 2.193 */
export const washes = (card: Pick<Card, 'waiting' | 'attention'>, hue: AddedHue | undefined): boolean =>
  hue?.look === 'wash' && !(card.waiting && card.attention === 'needs')

/**
 * Whether the board draws washes: a card carries a hue whose look is `wash`. While it does, every card that needs the
 * user is drawn louder than without washes, hued or not, so it stays the one loud card beside a coral or rose wash.
 * @since 2.193
 */
export const washing = (board: Pick<Board, 'adds'>): boolean => Object.values(board.adds).some((added) => added?.hue?.look === 'wash')

/**
 * The rules a renderer adds for hues. `.hue-text`: text in the hue, a worker's title or callsign, inside an element
 * carrying the hue's properties or carrying `--hue-text` itself (`huedTextHtml`) (since 2.%NEXT:tower%). `.hue-swatch`:
 * the square, deprecated until 3.0 with `swatchHtml`. `.hue-wash`, on an element carrying the hue's properties:
 * the wash, its background at its own lightness with the hue's angle and chroma, laid as an image over its background
 * colour so the element's states keep setting that colour. The element names its background as it is now, hovered or
 * selected included, in `--hue-under` (its panel when it doesn't). @since 2.193
 */
export const HUE_CSS = `.hue-text { color: var(--hue-text); }
.hue-swatch { display: inline-block; flex: none; width: .625em; height: .625em; border-radius: var(--radius-s); background: var(--hue); vertical-align: .05em; margin-inline-end: .4em; }
.hue-wash { --hue-washed: oklch(from var(--hue-under, var(--panel)) l var(--hue-c) var(--hue-h)); background-image: linear-gradient(var(--hue-washed), var(--hue-washed)); }`
