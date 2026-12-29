/**
 * A worker's identity colour drawn in a document (decision `worker-colours`): fitted to the theme the card sits in, as
 * its square and the properties its wash reads (`HUE_CSS` in `hue.ts`).
 */
import type { AddedHue } from './extensions.ts'
import { hueOn, washOf } from './design.ts'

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
