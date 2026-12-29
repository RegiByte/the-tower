/**
 * A worker's identity colour (decision `worker-titles`), as every renderer draws it: an extension's `hue` contribution,
 * fitted to the theme the card sits in, a small square before its title and, when the extension asks, a pastel wash
 * over the card that a card needing the user never draws.
 */
import type { Board, Card } from '../bridge/board.ts'
import type { AddedHue } from './extensions.ts'
import { hueOn, WASH_MIX } from './design.ts'

/** A card's hue: the first extension's in fold order to add one; none when no extension colours it. @since 2.%NEXT:tower% */
export const hueOf = (board: Pick<Board, 'adds'>, card: Pick<Card, 'id'>): AddedHue | undefined => board.adds[`card:${card.id}`]?.hue

/** Whether a card draws its hue's wash: its extension asks for one, and the card isn't waiting on the user's answer. @since 2.%NEXT:tower% */
export const washes = (card: Pick<Card, 'waiting' | 'attention'>, hue: AddedHue | undefined): boolean =>
  hue?.look === 'wash' && !(card.waiting && card.attention === 'needs')

/**
 * The surfaces a card sits on in the document's theme, as `#rrggbb`: its panel and the panel-2 it takes when selected,
 * read from the theme's own tokens, so a user's theme fits like a bundled one.
 */
const surfacesIn = (doc: Document): string[] => {
  const style = getComputedStyle(doc.documentElement)
  const ctx = doc.createElement('canvas').getContext('2d')!
  return ['--panel', '--panel-2'].map((token) => {
    ctx.fillStyle = '#000000'
    ctx.fillStyle = style.getPropertyValue(token).trim()
    return ctx.fillStyle
  })
}

const fitted = new Map<string, string>()

/**
 * A hue as the document's theme draws it, `#rrggbb`: fitted to the card's panel and panel-2 at the contrast a mark that
 * isn't text needs. @since 2.%NEXT:tower%
 */
export const drawnHue = (hue: string, doc: Document = document): string => {
  const surfaces = surfacesIn(doc)
  const key = `${hue}|${surfaces.join('|')}`
  if (!fitted.has(key)) fitted.set(key, hueOn(hue, surfaces))
  return fitted.get(key)!
}

/** The style attribute a hued element carries: `--hue`, the hue as the document's theme draws it. @since 2.%NEXT:tower% */
export const hueStyle = (hue: AddedHue | undefined, doc?: Document): string => (hue ? ` style="--hue: ${drawnHue(hue.hue, doc)}"` : '')

/** A hue's square, before a title: hidden from assistive technology, since the title beside it says who it is. @since 2.%NEXT:tower% */
export const swatchHtml = (hue: AddedHue | undefined, doc?: Document): string =>
  hue ? `<span class="hue-swatch" aria-hidden="true"${hueStyle(hue, doc)}></span>` : ''

/**
 * The rules a renderer adds for hues: `.hue-swatch`, the square; `.hue-wash`, on an element carrying `--hue`, the wash
 * laid over its own background, whatever that is (its panel, hovered, selected). @since 2.%NEXT:tower%
 */
export const HUE_CSS = `.hue-swatch { display: inline-block; flex: none; width: .625em; height: .625em; border-radius: var(--radius-s); background: var(--hue); vertical-align: .05em; margin-inline-end: .4em; }
.hue-wash { background-image: linear-gradient(color-mix(in oklab, var(--hue) ${WASH_MIX}%, transparent), color-mix(in oklab, var(--hue) ${WASH_MIX}%, transparent)); }`
