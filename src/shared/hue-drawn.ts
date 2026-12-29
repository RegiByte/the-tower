/**
 * A worker's identity colour drawn in a document (decision `worker-colours`): fitted to the theme the card sits in, as
 * its square and the properties its wash reads (`HUE_CSS` in `hue.ts`).
 */
import type { AddedHue } from './extensions.ts'
import { hueOn, washOf } from './design.ts'

const contexts = new WeakMap<Document, CanvasRenderingContext2D>()

/**
 * A theme's colour token as `#rrggbb`, read from the pixel the document's canvas paints with it, so a token written in
 * any syntax the engine parses (hex, `oklch()`, `color-mix()`) reads alike. A surface a card sits on is opaque: a
 * translucent one has no single colour to fit against, so it is refused, naming the token.
 */
const hexOf = (doc: Document, token: string, colour: string): string => {
  let ctx = contexts.get(doc)
  if (!ctx) {
    const canvas = Object.assign(doc.createElement('canvas'), { width: 1, height: 1 })
    contexts.set(doc, (ctx = canvas.getContext('2d', { willReadFrequently: true })!))
  }
  ctx.clearRect(0, 0, 1, 1)
  ctx.fillStyle = colour
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
  if (a !== 255) throw new Error(`The theme's ${token} is translucent (${colour}): a worker's colour is fitted to an opaque surface, so give ${token} an opaque colour`)
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

/**
 * The surfaces a worker's square sits on in the document's theme: the panels a head is drawn on and a card's own, at
 * rest, hovered and selected, read from the theme's tokens as they are now, so a user's theme fits like a bundled one
 * and a theme switched since fits anew.
 */
const SURFACES = ['--panel', '--panel-2', '--card-surface', '--card-hover', '--selected-fill']

const surfacesIn = (doc: Document): string[] => {
  const style = getComputedStyle(doc.documentElement)
  return SURFACES.map((token) => hexOf(doc, token, style.getPropertyValue(token).trim()))
}

const fitted = new Map<string, string>()

/**
 * A hue as the document's theme draws it now, `#rrggbb`: fitted to every surface a worker's square sits on at the
 * contrast a mark that isn't text needs. A renderer draws it again when the scheme, the themes or the viewer's prefs change. @since 2.%NEXT:tower%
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
