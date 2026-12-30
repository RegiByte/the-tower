import { mixOklab } from './design.ts'
import type { FromPage, ToPage } from './shelf-page.ts'
import type { Passage } from './passage.ts'
import type { Subject } from './subjects.ts'
import type { Bus, Kit, RegionHandle } from './views.ts'
import type { Where } from './view-passages.ts'

/**
 * Passages marked in a framed document (decision `passage-picks`): a view publishes a `passage` on the bus under the
 * subject the frame draws and puts a mark on it (`bus.mark`), and the view drawing that subject lights its words in
 * the frame with a highlight of its own, beside the pick's, and writes the mark's label in the margin by its first
 * line, the labels on one line joined into one ("1–3"). Where it found each passage is said back on the `document`
 * subject's value (`found`), so what marked it can say a passage is no longer there, or is there twice.
 */

/**
 * Where a marked passage's words are in the frame now: `times`, how many times they are drawn (0 when they are gone),
 * and, where the view reads source lines, the first line of each; the one lit is the one whose first line is the
 * passage's own, else the first. @since 2.180
 */
export type Found = { times: number; lines?: number[] }

/**
 * A document's viewer subject: `of`, the subject drawn; `source`, the absolute path of a shown or shelf file or the
 * document tab's `doc:` home; `found`, where each passage marked on it is drawn now, by the passage's key, and `gone`,
 * set while its file can't be read, deleted or moved (since 2.180). Keyed `document:<source>`.
 */
export const documentSubjectOf = (of: Subject, source: string, found: Record<string, Found> = {}): Subject => ({
  kind: 'document',
  key: `document:${source}`,
  ...(of.project !== undefined && { project: of.project }),
  value: { of, source, found },
})

/** A marked passage as a frame is asked to light it: its key, its words, its first line where it has one, its label, and whether it is pointed at. */
export type Marked = { key: string; quote: string; from?: number; label: string; hot: boolean }

/** Where a lit passage's first line is in the frame's viewport, with the left of the column it is in. */
export type MarkSpot = { key: string; top: number; bottom: number; left: number }

/**
 * Where marks in a frame are lit: `light` finds and lights the passages, answering where it found each; `spots`, where
 * each lit one is now; `reveal`, one scrolled into sight; `close`, the source ended.
 */
export type MarkSource = {
  light(marks: Marked[]): Record<string, Found> | Promise<Record<string, Found>>
  spots(): MarkSpot[]
  reveal(key: string): void
  close(): void
}

const NOTED = 'tower-noted'
const NOTED_HOT = 'tower-noted-hot'

/**
 * A marked passage's look: the accent's 12% tint, 18% while pointed at, and an underline in the accent that keeps it
 * seen where a tint is too faint against the page, as in a forced-colours mode that drops fills.
 */
export const markCss = (accent: string) =>
  `::highlight(${NOTED}) { background-color: color-mix(in oklab, ${accent} 12%, transparent); text-decoration: underline 1.5px ${accent}; text-underline-offset: 3px; }
  ::highlight(${NOTED_HOT}) { background-color: color-mix(in oklab, ${accent} 18%, transparent); text-decoration: underline 1.5px ${accent}; text-underline-offset: 3px; }`

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/**
 * The accent a mark is drawn in on a page's own ground, white or black: the theme's accent, darkened or lightened in
 * steps until its underline stands out from the ground at 3:1, what is asked of anything that tells a thing apart.
 */
const accentOn = (accent: string, ground: '#ffffff' | '#000000') => {
  const toward = ground === '#ffffff' ? '#000000' : '#ffffff'
  for (let p = 100; p > 0; p -= 5) {
    const c = mixOklab(accent, p, toward)
    if (contrast(c, ground) >= 3) return c
  }
  return toward
}

/** Any CSS colour as `#rrggbb`, as a canvas says it back. */
const hexOf = (color: string) => {
  const ctx = document.createElement('canvas').getContext('2d')!
  ctx.fillStyle = color
  return ctx.fillStyle
}

/** Text a selection and the frame both say alike: each run of white space one space. */
const squeeze = (s: string) => s.replace(/\s+/g, ' ').trim()

/** The text drawn in a document, white space squeezed, and for each of its characters the node and offset it was read at. */
export type DrawnText = { doc: Document; text: string; at: [Text, number][] }

/** What `root` draws, read across its text nodes once, white space squeezed as a selection's words are. */
export function drawnText(root: Node): DrawnText {
  const doc = root.ownerDocument ?? (root as Document)
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest('style, script, noscript, template') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  })
  let text = ''
  const at: [Text, number][] = []
  let space = true
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const data = node.data
    for (let i = 0; i < data.length; i++) {
      const white = /\s/.test(data[i])
      if (white && space) continue
      text += white ? ' ' : data[i]
      at.push([node, i])
      space = white
    }
  }
  return { doc, text, at }
}

/**
 * Each place `quote` is drawn, as a range, found in the text `drawnText` read, white space squeezed on both sides: a
 * selection's words and the nodes they came from differ in nothing else.
 */
export function rangesOf({ doc, text, at }: DrawnText, quote: string): Range[] {
  const needle = squeeze(quote)
  if (!needle) return []
  const ranges: Range[] = []
  for (let i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + 1)) {
    const range = doc.createRange()
    const [start, startAt] = at[i]
    const [end, endAt] = at[i + needle.length - 1]
    range.setStart(start, startAt)
    range.setEnd(end, endAt + 1)
    ranges.push(range)
  }
  return ranges
}

type FrameWindow = Window & typeof globalThis

/** The left of the block a range is in that holds the document's column: its article, else the body. */
const columnLeft = (range: Range) => {
  const el = range.startContainer.parentElement
  return (el?.closest('article') ?? el?.ownerDocument.body)?.getBoundingClientRect().left ?? 0
}

/**
 * Marks in a frame the page reaches (`frameSource`'s): found in its document, lit by highlights on its window, and
 * where `where` reads a range's source lines, the one whose first line is the passage's own lit.
 */
export function frameMarks(frame: HTMLIFrameElement, where?: Where): MarkSource {
  const doc = frame.contentDocument!
  const win = frame.contentWindow as FrameWindow
  const accent = getComputedStyle(doc.documentElement).getPropertyValue('--accent').trim() || 'Highlight'
  doc.head.append(Object.assign(doc.createElement('style'), { textContent: markCss(accent) }))
  let lit = new Map<string, Range>()
  return {
    light(marks) {
      const found: Record<string, Found> = {}
      const [cool, hot] = [new win.Highlight(), new win.Highlight()]
      lit = new Map()
      const drawn = drawnText(doc.body)
      for (const m of marks) {
        const ranges = rangesOf(drawn, m.quote)
        const lines = where ? ranges.map((r) => where(doc, r).from) : undefined
        const own = lines && m.from !== undefined ? Math.max(0, lines.indexOf(m.from)) : 0
        found[m.key] = { times: ranges.length, ...(lines && lines.every((l) => l !== undefined) && { lines: lines as number[] }) }
        const range = ranges[own]
        if (!range) continue
        lit.set(m.key, range)
        ;(m.hot ? hot : cool).add(range)
      }
      win.CSS.highlights.set(NOTED, cool)
      win.CSS.highlights.set(NOTED_HOT, hot)
      return found
    },
    spots: () =>
      [...lit].flatMap(([key, range]) => {
        const first = [...range.getClientRects()].find((r) => r.width > 0)
        return first ? [{ key, top: first.top, bottom: first.bottom, left: columnLeft(range) }] : []
      }),
    reveal(key) {
      lit.get(key)?.startContainer.parentElement?.scrollIntoView({ block: 'center' })
    },
    close() {
      win.CSS?.highlights.delete(NOTED)
      win.CSS?.highlights.delete(NOTED_HOT)
    },
  }
}

/**
 * Marks in a page that runs its own scripts, lit by `/frame-picks.js` inside it: told the marks and the accent, it
 * answers where it found each and where each lit one stands, again as the page scrolls or resizes. What it answers is
 * the page's word, as its picks are: it decides only where numbers are drawn. A page draws on its own ground, not the
 * theme's, so the accent is measured against white and black and the page picks by its ground.
 */
export function reportedMarks(frame: HTMLIFrameElement): MarkSource {
  const accent = hexOf(getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())
  const css = { light: markCss(accentOn(accent, '#ffffff')), dark: markCss(accentOn(accent, '#000000')) }
  let spots: MarkSpot[] = []
  let waiting: ((found: Record<string, Found>) => void) | undefined
  let asked = 0
  const heard = (e: MessageEvent) => {
    const msg = e.data as FromPage | undefined
    if (e.source !== frame.contentWindow || msg?.t !== 'marked') return
    spots = msg.spots
    if (msg.asked === asked && waiting) (waiting(msg.found), (waiting = undefined))
  }
  addEventListener('message', heard)
  const send = (msg: ToPage) => frame.contentWindow?.postMessage(msg, '*')
  /** The marks last asked for, asked again as the page loads: one asked before it listened is lost. */
  let last: ToPage | undefined
  const loaded = () => last && send(last)
  frame.addEventListener('load', loaded)
  return {
    light(marks) {
      const ask: ToPage = { t: 'marks', asked: ++asked, css, marks: marks.map(({ key, quote, hot }) => ({ key, quote, hot })) }
      last = ask
      waiting?.({})
      return new Promise((resolve) => ((waiting = resolve), send(ask)))
    },
    spots: () => spots,
    reveal: (key) => send({ t: 'reveal', key }),
    close() {
      removeEventListener('message', heard)
      frame.removeEventListener('load', loaded)
      waiting?.({})
    },
  }
}

/** Labels on one line said once: consecutive numbers as a run ("1–3"), anything else joined ("1, 4"). */
export function mergedLabel(labels: string[]): string {
  const nums = labels.map(Number)
  if (labels.length > 1 && nums.every((n, i) => Number.isInteger(n) && (i === 0 || n === nums[i - 1] + 1))) return `${nums[0]}–${nums.at(-1)}`
  return labels.join(', ')
}

/** Spots whose first lines share a line, top to bottom: each run's labels are drawn as one. */
export function linesOf<T extends { top: number; bottom: number }>(spots: T[]): T[][] {
  const sorted = [...spots].sort((a, b) => a.top - b.top)
  const lines: T[][] = []
  for (const s of sorted) {
    const line = lines.at(-1)
    if (line && s.top < line[0].bottom - 2) line.push(s)
    else lines.push([s])
  }
  return lines
}

export const MARK_RULES = `& .passage-marks { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
  & .passage-mark { position: absolute; min-width: 18px; height: 18px; padding: 0 4px; box-sizing: border-box; display: flex; align-items: center; justify-content: center;
    border: 1px solid var(--accent); border-radius: 9px; background: var(--panel); color: var(--ink); font: 600 var(--fs-xs)/1 var(--ui); font-variant-numeric: tabular-nums; }
  & .passage-mark.hot { background: color-mix(in oklab, var(--accent) 18%, var(--panel)); }`

/** A document's view of its marks, as `markPassages` gives it. */
export type Marks = { found(): Record<string, Found>; reveal(key: string): boolean; visible(on: boolean): void; close(): void }

/** The marks on passages published under `of`, in their order, read from the bus. */
const markedUnder = (bus: Bus, of: string): Marked[] =>
  bus.under(of, 'passage').flatMap((s) => {
    const marks = bus.marks(s.key)
    if (!marks.length) return []
    const p = s.value as Passage
    return [{ key: s.key, quote: p.quote, ...(p.from !== undefined && { from: p.from }), label: marks.map((m) => m.label).join(', '), hot: marks.some((m) => m.hot) }]
  })

/**
 * Lights the passages marked under `of` in `frame` through `source`, as the bus says them, and draws their labels in a
 * layer of `host`, by the column's left edge at each lit passage's first line, on every animation frame while seen.
 * `changed` is told where each is found as that changes. Labels are hidden from assistive tech: what marked a
 * passage says it in its own words.
 */
export function markPassages(frame: HTMLIFrameElement, host: HTMLElement, kit: Pick<Kit, 'bus'>, of: Subject, source: MarkSource, changed: (found: Record<string, Found>) => void): Marks {
  const layer = document.createElement('div')
  layer.className = 'passage-marks'
  layer.setAttribute('aria-hidden', 'true')
  host.append(layer)
  let found: Record<string, Found> = {}
  let marks: Marked[] = []
  let seen = true
  let closed = false
  let tick = 0
  /** What the labels were last drawn from: a frame that moved nothing writes nothing. */
  let drawn = ''

  const draw = () => {
    tick = 0
    const f = frame.getBoundingClientRect()
    const h = host.getBoundingClientRect()
    const [x, y] = [f.left + frame.clientLeft - h.left, f.top + frame.clientTop - h.top]
    const labels = new Map(marks.map((m) => [m.key, m]))
    const lines = linesOf(source.spots().filter((s) => s.bottom > 0 && s.top < frame.clientHeight)).map((line) => ({
      hot: line.some((s) => labels.get(s.key)?.hot),
      label: mergedLabel(line.map((s) => labels.get(s.key)?.label ?? '')),
      top: y + line[0].top + (line[0].bottom - line[0].top - 18) / 2,
      left: x + line[0].left,
    }))
    const now = JSON.stringify([x, lines])
    if (now !== drawn) {
      drawn = now
      const els = lines.map((line) => {
        const el = document.createElement('span')
        el.className = `passage-mark${line.hot ? ' hot' : ''}`
        el.textContent = line.label
        el.style.top = `${line.top}px`
        return el
      })
      layer.replaceChildren(...els)
      els.forEach((el, i) => (el.style.left = `${Math.max(x + 2, lines[i].left - el.offsetWidth - 8)}px`))
    }
    if (seen && marks.length) tick = requestAnimationFrame(draw)
  }
  const follow = () => {
    if (!tick && seen && marks.length) tick = requestAnimationFrame(draw)
    if (!marks.length) ((drawn = ''), layer.replaceChildren())
  }

  let asked = 0
  let queued = 0
  /** Lit again once a frame at most, however many marks changed in it: the foot marks each of its notes in turn. */
  const relight = () => {
    if (!queued) queued = requestAnimationFrame(() => void lightNow())
  }
  const lightNow = async () => {
    queued = 0
    const ask = ++asked
    marks = markedUnder(kit.bus, of.key)
    const now = await source.light(marks)
    if (closed || ask !== asked) return
    if (JSON.stringify(now) !== JSON.stringify(found)) changed((found = now))
    follow()
  }
  const unheard = [kit.bus.on('passage', () => void relight()), kit.bus.onMark('passage', () => void relight())]
  void lightNow()

  return {
    found: () => found,
    reveal(key) {
      if (!marks.some((m) => m.key === key)) return false
      source.reveal(key)
      return true
    },
    visible(on) {
      seen = on
      if (!on && tick) (cancelAnimationFrame(tick), (tick = 0))
      follow()
    },
    close() {
      closed = true
      if (tick) cancelAnimationFrame(tick)
      if (queued) cancelAnimationFrame(queued)
      unheard.forEach((off) => off())
      source.close()
      layer.remove()
    },
  }
}

/**
 * The `document.foot` region of `of`'s document, drawn into `foot`, the subject's `found` following `marks` once they
 * are set: what a view drawing a document with a home asks the kit for. `also` are its other regions on the same
 * subject, updated alike.
 */
export function documentFoot(kit: Pick<Kit, 'region'>, foot: HTMLElement, of: Subject, source: string, also: (subject: Subject) => RegionHandle[] = () => []) {
  let found: Record<string, Found> = {}
  const subject = () => documentSubjectOf(of, source, found)
  const regions = [...also(subject()), kit.region(foot, 'document.foot', subject())]
  return {
    found(now: Record<string, Found>) {
      found = now
      for (const r of regions) r.update(subject())
    },
    update: () => regions.forEach((r) => r.update(subject())),
    close: () => regions.forEach((r) => r.close()),
  }
}

/**
 * The `document.foot` region of a document whose file can't be read now, under what the view says of the read: its
 * subject `gone`, so what gathers about the document (notes on its passages) stays reachable and says the file is gone.
 */
export function goneFoot(kit: Pick<Kit, 'region'>, el: HTMLElement, of: Subject, source: string) {
  const column = document.createElement('div')
  column.className = 'document-gone'
  column.append(...el.childNodes)
  const foot = column.appendChild(document.createElement('div'))
  foot.dataset.documentFoot = ''
  el.append(column)
  const known = documentSubjectOf(of, source)
  const subject = { ...known, value: { ...(known.value as object), gone: true } }
  const region = kit.region(foot, 'document.foot', subject)
  return { update: () => region.update(subject), close: () => region.close() }
}

/** The source of the document a view by type draws: a document tab's `doc:` home, a shown file's path; none for any other. */
export const sourceOf = ({ subject, file }: { subject: Subject; file?: string }): string | undefined =>
  subject.kind === 'doc' ? subject.key : subject.kind === 'shown' ? file : undefined

/**
 * The foot of a view drawing a document, under its frame: room for `document.foot`, none while it holds nothing, a band
 * of the view's own panel whatever colours the page above it brings.
 */
export const FOOT_RULES = `& [data-document-foot] { flex: none; min-width: 0; background: var(--panel); }
  & [data-document-foot]:empty { display: none; }
  & .document-gone { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  & .document-gone > .read-failed { flex: 1; }
  & .read-gone { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--sp-s); padding: var(--sp-xl); text-align: center; }
  & .read-gone p { margin: 0; }
  & .read-gone .path { color: var(--muted); font-size: var(--fs-s); overflow-wrap: anywhere; }`
