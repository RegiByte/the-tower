/**
 * A worker's identity colour drawn in a document (decision `worker-colours`): fitted to the theme the card sits in, as
 * its title's colour and the properties its wash reads (`HUE_CSS` in `hue.ts`).
 */
import type { AddedHue } from './extensions.ts'
import { hueOn, hueTextOn, washOf } from './design.ts'
import { esc } from './format.ts'
import { perTheme } from './theme-read.ts'

const contexts = new WeakMap<Document, CanvasRenderingContext2D>()

/**
 * A theme's colour as `#rrggbb`, read from the pixel the document's canvas paints with it, so a token written in any
 * syntax the engine parses (hex, `oklch()`, `color-mix()`) reads alike; none for a translucent colour, which takes
 * the colour of what lies under it.
 */
const opaqueHexOf = (doc: Document, colour: string): string | undefined => {
  let ctx = contexts.get(doc)
  if (!ctx) {
    const canvas = Object.assign(doc.createElement('canvas'), { width: 1, height: 1 })
    contexts.set(doc, (ctx = canvas.getContext('2d', { willReadFrequently: true })!))
  }
  ctx.clearRect(0, 0, 1, 1)
  ctx.fillStyle = colour
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
  if (a !== 255) return undefined
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

/**
 * The surfaces a worker's square sits on in the document's theme: the panels a head is drawn on and a card's own, at
 * rest, hovered and selected, read from the theme's tokens as they are now, so a user's theme fits like a bundled one
 * and a theme switched since fits anew. A translucent one (a glassy hover) shows the surface under it, one of the
 * others, so the opaque ones are what the square is fitted to.
 */
const SURFACES = ['--panel', '--panel-2', '--card-surface', '--card-hover', '--selected-fill']

const surfacesIn = perTheme((doc: Document): string[] => {
  const style = getComputedStyle(doc.documentElement)
  return SURFACES.flatMap((token) => opaqueHexOf(doc, style.getPropertyValue(token).trim()) ?? [])
})

/** A hue fitted to a document's surfaces, `fit` once per hue and surfaces, kept in `fitted`. */
const fittedIn = (hue: string, doc: Document, fit: typeof hueOn, fitted: Map<string, string>): string => {
  const surfaces = surfacesIn(doc)
  const key = `${hue}|${surfaces.join('|')}`
  if (!fitted.has(key)) fitted.set(key, fit(hue, surfaces))
  return fitted.get(key)!
}

const marks = new Map<string, string>()
const texts = new Map<string, string>()

/**
 * A hue as the document's theme draws it now, `#rrggbb`: fitted to every surface a worker's card sits on at the
 * contrast a mark that isn't text needs. A renderer draws it again when the scheme, the themes or the viewer's prefs change. @since 2.193
 */
export const drawnHue = (hue: string, doc: Document = document): string => fittedIn(hue, doc, hueOn, marks)

/**
 * A hue as text in the document's theme now, `#rrggbb`: fitted to every surface a worker's card sits on at the contrast
 * text needs, so a worker's title in its colour reads in every theme and scheme. @since 2.203
 */
export const drawnHueText = (hue: string, doc: Document = document): string => fittedIn(hue, doc, hueTextOn, texts)

/**
 * The custom properties a hued element carries: `--hue`, the hue as the document's theme draws it, `--hue-text`, as text
 * (since 2.203), and `--hue-h` and `--hue-c`, its wash's angle and chroma (`washOf`). @since 2.193
 */
export const hueProperties = (hue: string, doc?: Document): Record<HueProperty, string> => {
  const { h, c } = washOf(hue)
  return { '--hue': drawnHue(hue, doc), '--hue-text': drawnHueText(hue, doc), '--hue-h': String(h), '--hue-c': String(c) }
}

/** The custom properties `hueProperties` sets. @since 2.203 */
export type HueProperty = '--hue' | '--hue-text' | '--hue-h' | '--hue-c'

/** The same properties, emptied: what an element that drew a hue sets once its card has none. @since 2.203 */
export const NO_HUE: Record<HueProperty, string> = { '--hue': '', '--hue-text': '', '--hue-h': '', '--hue-c': '' }

/** The style attribute a hued element carries (`hueProperties`); nothing without a hue. @since 2.193 */
export const hueStyle = (hue: AddedHue | undefined, doc?: Document): string =>
  hue
    ? ` style="${Object.entries(hueProperties(hue.hue, doc))
        .map(([name, value]) => `${name}: ${value}`)
        .join('; ')}"`
    : ''

/**
 * A hue's square, before a title or a callsign: hidden from assistive technology, since the name beside it says who it is.
 * @since 2.193
 * @deprecated until 3.0: a worker's colour is its title's (`huedTextHtml`), since a dot beside a worker's name is its status.
 */
export const swatchHtml = (hue: AddedHue | undefined, doc?: Document): string => (hue ? `<span class="hue-swatch" aria-hidden="true"${hueStyle(hue, doc)}></span>` : '')

/**
 * `text` in a worker's colour, as its title or its callsign is drawn where nothing around it carries the hue: fitted to
 * the theme as text (`drawnHueText`). Escaped, and as it is without a hue. @since 2.203
 */
export const huedTextHtml = (hue: AddedHue | undefined, text: string, doc?: Document): string =>
  hue ? `<span class="hue-text" style="--hue-text: ${drawnHueText(hue.hue, doc)}">${esc(text)}</span>` : esc(text)
