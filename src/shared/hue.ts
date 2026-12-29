/**
 * A worker's identity colour (decision `worker-colours`), as every renderer draws it: an extension's `hue` contribution,
 * fitted to the theme the card sits in, a small square before its title and, when the extension asks, a pastel wash
 * over the card that a card needing the user never draws.
 */
import type { Board, Card } from '../bridge/board.ts'
import type { AddedHue } from './extensions.ts'
import { hueOn, washOf } from './design.ts'

/** A card's hue: the first extension's in fold order to add one; none when no extension colours it. @since 2.%NEXT:tower% */
export const hueOf = (board: Pick<Board, 'adds'>, card: Pick<Card, 'id'>): AddedHue | undefined => board.adds[`card:${card.id}`]?.hue

/** Whether a card draws its hue's wash: its extension asks for one, and the card isn't waiting on the user's answer. @since 2.%NEXT:tower% */
export const washes = (card: Pick<Card, 'waiting' | 'attention'>, hue: AddedHue | undefined): boolean =>
  hue?.look === 'wash' && !(card.waiting && card.attention === 'needs')

/**
 * Whether the board draws washes: a card carries a hue whose look is `wash`. While it does, every card that needs the
 * user is drawn louder than without washes, hued or not, so it stays the one loud card beside a coral or rose wash.
 * @since 2.%NEXT:tower%
 */
export const washing = (board: Pick<Board, 'adds'>): boolean => Object.values(board.adds).some((added) => added?.hue?.look === 'wash')

const contexts = new WeakMap<Document, CanvasRenderingContext2D>()

/** A CSS colour as `#rrggbb`, as the document's canvas parses it, so a token written in any colour syntax reads alike. */
const hexIn = (doc: Document, colour: string): string => {
  let ctx = contexts.get(doc)
  if (!ctx) contexts.set(doc, (ctx = doc.createElement('canvas').getContext('2d')!))
  ctx.fillStyle = '#000000'
  ctx.fillStyle = colour
  return ctx.fillStyle
}

/**
 * The surfaces a card sits on in the document's theme: its panel and the panel-2 it takes when selected, read from the
 * theme's own tokens as they are now, so a user's theme fits like a bundled one and a theme switched since fits anew.
 */
const surfacesIn = (doc: Document): string[] => {
  const style = getComputedStyle(doc.documentElement)
  return ['--panel', '--panel-2'].map((token) => hexIn(doc, style.getPropertyValue(token).trim()))
}

const fitted = new Map<string, string>()

/**
 * A hue as the document's theme draws it now, `#rrggbb`: fitted to the card's panel and panel-2 at the contrast a mark
 * that isn't text needs. A renderer draws it again when the scheme, the themes or the viewer's prefs change. @since 2.%NEXT:tower%
 */
export const drawnHue = (hue: string, doc: Document = document): string => {
  const surfaces = surfacesIn(doc)
  const key = `${hue}|${surfaces.join('|')}`
  if (!fitted.has(key)) fitted.set(key, hueOn(hue, surfaces))
  return fitted.get(key)!
}

/**
 * The custom properties a hued element carries: `--hue`, the hue as the document's theme draws it, and `--hue-h` and
 * `--hue-c`, its wash's angle and chroma (`washOf`). @since 2.%NEXT:tower%
 */
export const hueProperties = (hue: string, doc?: Document): Record<'--hue' | '--hue-h' | '--hue-c', string> => {
  const { h, c } = washOf(hue)
  return { '--hue': drawnHue(hue, doc), '--hue-h': String(h), '--hue-c': String(c) }
}

/** The style attribute a hued element carries (`hueProperties`); nothing without a hue. @since 2.%NEXT:tower% */
export const hueStyle = (hue: AddedHue | undefined, doc?: Document): string =>
  hue
    ? ` style="${Object.entries(hueProperties(hue.hue, doc))
        .map(([name, value]) => `${name}: ${value}`)
        .join('; ')}"`
    : ''

/** A hue's square, before a title or a callsign: hidden from assistive technology, since the name beside it says who it is. @since 2.%NEXT:tower% */
export const swatchHtml = (hue: AddedHue | undefined, doc?: Document): string => (hue ? `<span class="hue-swatch" aria-hidden="true"${hueStyle(hue, doc)}></span>` : '')

/**
 * The rules a renderer adds for hues. `.hue-swatch`: the square. `.hue-wash`, on an element carrying the hue's properties:
 * the wash, its background at its own lightness with the hue's angle and chroma, laid as an image over its background
 * colour so the element's states keep setting that colour. The element names its background as it is now, hovered or
 * selected included, in `--hue-under` (its panel when it doesn't). @since 2.%NEXT:tower%
 */
export const HUE_CSS = `.hue-swatch { display: inline-block; flex: none; width: .625em; height: .625em; border-radius: var(--radius-s); background: var(--hue); vertical-align: .05em; margin-inline-end: .4em; }
.hue-wash { --hue-washed: oklch(from var(--hue-under, var(--panel)) l var(--hue-c) var(--hue-h)); background-image: linear-gradient(var(--hue-washed), var(--hue-washed)); }`
