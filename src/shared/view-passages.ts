import { passageKey } from './view-host.ts'
import { typedInto } from './keymap.ts'
import { loop, timers } from './loop.ts'
import { PICK_HANDLERS, PICK_START, type PickEffect, type PickEvent, type PickState } from './picks.ts'
import type { FromPage, ToPage } from './shelf-page.ts'
import { passageSubject, type Passage } from './passage.ts'
import type { Subject } from './subjects.ts'
import type { Kit, RegionHandle } from './views.ts'
import { linesPicked, SOURCE_MARK, type SourceLines } from './source-lines.ts'

/**
 * Text picked in a framed file, as a `passage` of the subject the frame draws (decision `passage-picks`), for any view
 * that frames one: `tower/document`'s sections, `tower/text`'s file and `tower/html`'s page. What is picked comes from
 * a `PickSource`: the frame's own selection, read from the page in a frame where nothing runs (`frameSource`), or the
 * page's report of it, sent by `/frame-picks.js` from a page that runs its own scripts (`reportedSource`). Each
 * animation frame while the view is seen, the source is read and the pick machine (`picks.ts`) told what it read; what acts on the pick
 * held (`passage.acts`) is drawn in a popover at it, in the page's own document: over the passage, or under it where
 * there is no room above.
 */

/** Where a range is in what a view draws: its words and its source lines. */
export type Where = (doc: Document, range: Range) => Picked

/** What a pick says of itself: all of a passage but whose and where the file is, which the subject drawn says. @since 2.190 */
export type Picked = Omit<Passage, 'of' | 'project' | 'card' | 'file'>

/**
 * Where a pick is in the frame's viewport: the box around it, and `first`, where its first line starts and ends, which
 * what acts on it opens beside. `right` and `first` @since 2.49
 */
export type Spot = { top: number; bottom: number; left: number; right: number; first: { left: number; right: number } }

/**
 * Where picks come from: `sig`, the selection's signature now, none while nothing is picked; `take`, the selection as
 * it is now as a pick of the subject it is in (`of`), and where it stands as the frame or the page scrolls; `light` and `unlight`, the pick taken
 * shown in the frame and not; `clear`, the frame's selection let go; `close`, the source ended. `listen`, where the
 * source hears a selection start, calls `wake` then, and its picks are read only while one is made or held; a source
 * without it is read on every animation frame while seen, as a frame where nothing runs is heard by no listener.
 */
export type PickSource = {
  listen?(wake: () => void): () => void
  sig(): string | undefined
  take(): { of: Subject; picked: Picked; rect(): Spot } | undefined
  light(): void
  unlight(): void
  clear(): void
  close(): void
}

/** The widest the toolbar over a pick grows before its buttons wrap to a second row. */
export const TOOLBAR_WRAP_PX = 340

/**
 * The look of the popover over a pick, inside the view: a toolbar's buttons 28px square, close to its edge, at most
 * `TOOLBAR_WRAP_PX` wide; a view opened from it at most 520px wide.
 */
export const PASSAGE_RULES = `& .passage-pop [data-tower-popover="body"] { padding: 3px; }
  & .passage-pop tower-toolbar .icon-btn { min-width: 28px; min-height: 28px; }
  & .passage-pop tower-toolbar { max-width: ${TOOLBAR_WRAP_PX}px; }
  & .passage-pop .view-root { width: min(520px, calc(100vw - 32px)); }`

/**
 * The name the frame's highlight registry keeps the held passage under, and its look in the frame: the selection's
 * too, so a pick reads the same while it is being made and once held, with the focus in the box. Chrome paints a
 * selection whose frame lost the focus over the highlight, in its own dark grey, unless the page styles it.
 */
const HIGHLIGHT = 'tower-passage'
const HIGHLIGHT_CSS = `::highlight(${HIGHLIGHT}), ::selection { background-color: color-mix(in oklab, var(--accent) 40%, transparent); }`

type FrameWindow = Window & typeof globalThis

/** Where a passage's worker and file are: the subject the frame draws, a showing or a file of a checkout. */
function passageFrom(of: Subject): Pick<Passage, 'of' | 'project' | 'card' | 'file'> {
  const v = of.value as { card?: string; kind?: string; target?: string; file?: string }
  const file = of.kind === 'shown' && v.kind === 'file' ? v.target : of.kind === 'file' ? v.file : undefined
  return { of: of.key, ...(of.project !== undefined && { project: of.project }), ...(v.card !== undefined && { card: v.card }), ...(file !== undefined && { file }) }
}

/** Each node a selection's ends are in, by a number of this page's: a signature is a string. */
const nodeIds = new WeakMap<Node, number>()
let lastNodeId = 0
const nodeId = (node: Node) => nodeIds.get(node) ?? (nodeIds.set(node, ++lastNodeId), lastNodeId)

/** A selection's signature, as the pick machine (`picks.ts`) is told it: its ends; none while it is collapsed or outside the body. */
function selectionSig(doc: Document): string | undefined {
  const selection = doc.getSelection()
  if (!selection?.rangeCount || selection.isCollapsed || !doc.body.contains(selection.getRangeAt(0).commonAncestorContainer)) return undefined
  return `${nodeId(selection.anchorNode!)}:${selection.anchorOffset}:${nodeId(selection.focusNode!)}:${selection.focusOffset}`
}

/** The characters of `within`'s text before a point in it: where a range's end falls in the text a frame draws. */
export function offsetIn(within: Node, node: Node, offset: number): number {
  const before = within.ownerDocument!.createRange()
  before.setStart(within, 0)
  before.setEnd(node, offset)
  return before.toString().length
}

/**
 * Where `range` is in its frame's viewport: around the lines it holds words on. A range that starts at the end of a
 * line holds a rect of no width there, on a line with nothing picked, which is left out.
 */
function spotOf(range: Range): Spot {
  const lines = [...range.getClientRects()].filter((r) => r.width > 0)
  const all = lines.length ? lines : [range.getBoundingClientRect()]
  const first = all[0]!
  const start = { top: first.top, bottom: first.bottom, left: first.left, right: first.right }
  const box = all.reduce((b, r) => ({ top: Math.min(b.top, r.top), bottom: Math.max(b.bottom, r.bottom), left: Math.min(b.left, r.left), right: Math.max(b.right, r.right) }), start)
  return { ...box, first: { left: first.left, right: first.right } }
}

/**
 * The selection of `frame`'s document, drawn, read from the page: a frame where nothing runs and that the page can
 * reach (`allow-same-origin`). The view says where a range is (`where`); the pick is lit by a highlight registered on
 * the frame's window, not by an element written into the document.
 */
export function frameSource(frame: HTMLIFrameElement, where: Where, of: Subject): PickSource {
  const doc = frame.contentDocument!
  const win = frame.contentWindow as FrameWindow
  doc.head.append(Object.assign(doc.createElement('style'), { textContent: HIGHLIGHT_CSS }))
  /** The last selection read and whether it holds words, read once for each selection: a long one is long to read. */
  let read: { sig: string; words: boolean } | undefined
  let taken: Range | undefined
  return {
    sig() {
      const sig = selectionSig(doc)
      if (sig !== undefined && sig !== read?.sig) read = { sig, words: doc.getSelection()!.toString().trim() !== '' }
      return sig !== undefined && read!.words ? sig : undefined
    },
    take() {
      const selection = doc.getSelection()!
      if (!selection.rangeCount || selection.isCollapsed) return undefined
      const range = (taken = selection.getRangeAt(0).cloneRange())
      return { of, picked: where(doc, range), rect: () => spotOf(range) }
    },
    light: () => void win.CSS.highlights.set(HIGHLIGHT, new win.Highlight(taken!)),
    unlight: () => void win.CSS.highlights.delete(HIGHLIGHT),
    clear() {
      const selection = doc.getSelection()
      if (selection && !selection.isCollapsed) selection.removeAllRanges()
    },
    close() {},
  }
}

/**
 * The selection of a page that runs its own scripts, as `/frame-picks.js` reports it from inside: heard only from
 * `frame`'s window, and only from the document the frame holds at its first load, which alone is given the token its
 * reports must carry (`picks`): a page that sends the frame elsewhere before its own load ends hands that to the
 * document it sent it to, as its own choice. Any later load (a link followed, a script sending the frame elsewhere, a
 * reload) ends it: what the frame holds then may be any site's, and it never has the token. A new selection is heard
 * only while the frame holds the focus, as a pick made by hand does, so a page's script can't open the box over
 * what the user is doing elsewhere; one heard without it lets go of what was heard, so a pick still settling
 * when the user clicks away doesn't open. The one held is followed as it moves or ends wherever the focus is. The words are the page's word: a
 * script in it could report others than those selected, or another heading for their `place`. The page's own selection
 * shows the pick; letting it go sends `unpick`.
 */
export function reportedSource(frame: HTMLIFrameElement, of: Subject): PickSource {
  const token = crypto.randomUUID()
  let loads = 0
  let report: Extract<FromPage, { t: 'pick' }> | undefined
  const loaded = () => {
    loads++
    if (loads > 1) return void (report = undefined)
    const picks: ToPage = { t: 'picks', token }
    frame.contentWindow?.postMessage(picks, '*')
  }
  const focused = () => document.activeElement === frame && document.hasFocus()
  const heard = (e: MessageEvent) => {
    const msg = e.data as FromPage | undefined
    if (e.source !== frame.contentWindow || loads !== 1 || msg?.t !== 'pick' || msg.token !== token) return
    if (msg.sig === undefined) return void (report = undefined)
    report = msg.sig === report?.sig || focused() ? msg : undefined
  }
  frame.addEventListener('load', loaded)
  addEventListener('message', heard)
  return {
    sig: () => report?.sig,
    take() {
      if (!report) return undefined
      const { sig, quote, place } = report
      /** Where the pick stands: as the page last said, while its selection is still the one taken. */
      let rect: Spot = report.rect!
      const now = () => {
        const latest = report
        if (latest && latest.sig === sig) rect = latest.rect!
        return rect
      }
      return { of, picked: { quote: quote!, ...(place && { place }) }, rect: now }
    },
    light() {},
    unlight() {},
    clear() {
      report = undefined
      const unpick: ToPage = { t: 'unpick' }
      frame.contentWindow?.postMessage(unpick, '*')
    },
    close() {
      frame.removeEventListener('load', loaded)
      removeEventListener('message', heard)
    },
  }
}

/** The elements around `el` that scroll it, nearest first. */
function scrollersOf(el: Element): Element[] {
  const above = el.parentElement
  if (!above) return []
  const { overflowY } = getComputedStyle(above)
  return overflowY === 'visible' || overflowY === 'clip' ? scrollersOf(above) : [above, ...scrollersOf(above)]
}

/** Picks in a frame, with what acts on the one held in a popover at it. */
export type Picks = { visible(on: boolean): void; update(): void; close(): void }

/** The gap between a passage and the popover at it. */
const GAP_PX = 8

/** The id of each popover a frame's picks open in: one each, so the page's ids don't collide. */
let popovers = 0

/** A `<tower-popover>` as this module drives it. */
type Popover = HTMLElement & { open: boolean; body: HTMLElement; openAt(anchor: { getBoundingClientRect(): DOMRect }): Promise<unknown> }

/**
 * Follows what `source` says is picked in `frame`, a framed file or an element of the page, as passages of the subject
 * the source names, with what acts on the one held (`passage.acts`)
 * in a `<tower-popover>` appended to `host` and opened in the top layer at the passage: over its first line, where it
 * starts, or under it where there is no room above. The popover follows the passage as the frame scrolls, and stands
 * aside while the passage is out of the frame's sight and while a new selection is moving; one the focus going into
 * the frame closed opens again while the selection stands, what it holds as it was. It never takes the focus as it opens, so the selection keeps it. Escape, a press on
 * the page outside it, the selection collapsing and a bubbling `done` from what it holds let the pick go.
 * `visible(false)` stops reading and puts the popover aside until `visible(true)`; `update` hands the region the board
 * as it stands; `close` lets the pick go and ends it, the source with it. Keys reach the toolbar from the frame's
 * document, or for an element of the page from the page, outside the popover. @since 2.190
 */
export function pickPassages(frame: HTMLElement, host: HTMLElement, kit: Kit, source: PickSource): Picks {
  const pop = document.createElement('tower-popover') as Popover
  pop.id = `passage-picks-${++popovers}`
  for (const [name, value] of Object.entries({ class: 'passage-pop', label: 'on the passage picked', side: 'top', align: 'start', offset: String(GAP_PX), 'initial-focus': 'none', 'data-owned': 'children' })) pop.setAttribute(name, value)
  host.append(pop)
  const framed = frame instanceof HTMLIFrameElement
  const keys = framed ? frame.contentDocument : document
  const key = (e: Event) => {
    const press = e as KeyboardEvent
    const heard = framed ? document.activeElement === frame : !pop.contains(press.target as Node)
    if (!press.defaultPrevented && heard && passageKey(frame, press, typedInto(press))) press.preventDefault()
  }
  keys?.addEventListener('keydown', key)
  const acts = document.createElement('div')
  pop.body.append(acts)

  /** The passage held, its subject and the region on it: none while nothing is picked. */
  let held: { subject: Subject; region: RegionHandle } | undefined
  /** Where the passage held was last, in the frame's viewport: read on every animation frame the popover is open. */
  let spot: Spot = { top: 0, bottom: 0, left: 0, right: 0, first: { left: 0, right: 0 } }
  let where: (() => Spot) | undefined
  /** Whether the popover stands aside until the next pick: a new selection is moving. */
  let aside = false
  let seen = true

  /** The passage's first line in the page's viewport, its height the passage's: what the popover opens beside. */
  const anchor = {
    getBoundingClientRect() {
      const f = frame.getBoundingClientRect()
      const [x, y] = framed ? [f.left + frame.clientLeft, f.top + frame.clientTop] : [0, 0]
      return new DOMRect(x + spot.first.left, y + spot.top, spot.first.right - spot.first.left, spot.bottom - spot.top)
    },
  }

  /**
   * The frame and what scrolls it: the passage is in sight where it is inside them all. Found on the first passage
   * picked, since finding them styles every ancestor, and a view that mounts picks is often left with none picked.
   */
  let found: Element[] | undefined
  const clips = () => (found ??= [frame, ...scrollersOf(frame)])
  const inSight = (at: DOMRect) =>
    clips().every((el) => {
      const r = el.getBoundingClientRect()
      return at.bottom > r.top && at.top < r.bottom
    })

  /** How tall the popover was when last seen open: its side is picked before it opens. */
  let tall = 40
  /** Whether the page is pressed by touch alone. */
  const touchOnly = matchMedia('(hover: none) and (pointer: coarse)')
  /**
   * Over the passage where the room above it holds the popover, else under it; its buttons' tips stand on that side
   * too, off the passage. The room is inside the frame; for a toolbar on a touch screen, up to the viewport's top:
   * iOS Safari opens its own menu under a selection, which would cover the toolbar there. A view opened from it stands
   * in the frame's room, the menu gone with the press.
   */
  const side = (at: DOMRect) => {
    if (pop.open) tall = pop.body.getBoundingClientRect().height + 2
    const top = touchOnly.matches && !acts.querySelector('.view-root') ? 0 : Math.max(...clips().map((el) => el.getBoundingClientRect().top))
    const want = at.top - GAP_PX - tall >= top ? 'top' : 'bottom'
    if (pop.getAttribute('side') !== want) pop.setAttribute('side', want)
    if (pop.dataset.tipSide !== want) pop.dataset.tipSide = want
  }

  /** The popover open while a passage is held, seen, not put aside, in sight, and the region has something to draw. */
  const place = () => {
    if (where) spot = where()
    const at = anchor.getBoundingClientRect()
    const want = !!held && seen && !aside && !acts.hidden && inSight(at)
    if (want) side(at)
    if (want === pop.open) return
    if (want) {
      frame.setAttribute('aria-details', pop.id)
      void pop.openAt(anchor)
    } else {
      frame.removeAttribute('aria-details')
      pop.open = false
    }
  }

  const picks = loop<PickState, PickEvent, PickEffect>({
    state: PICK_START,
    handlers: PICK_HANDLERS,
    execute: {
      ...timers<PickEvent>(),
      pick() {
        const taken = source.take()
        if (!taken) return picks.dispatch({ type: 'drop' })
        const subject = passageSubject({ ...passageFrom(taken.of), ...taken.picked })
        held?.region.close()
        held = { subject, region: kit.region(acts, 'passage.acts', subject) }
        where = taken.rect
        aside = false
        source.light()
        place()
      },
      moving() {
        aside = true
        place()
      },
      drop() {
        held?.region.close()
        held = undefined
        where = undefined
        aside = false
        place()
        source.unlight()
        source.clear()
      },
    },
  })
  pop.addEventListener('done', (e) => (e.stopPropagation(), picks.dispatch({ type: 'drop' })))
  /**
   * A tap on a toolbar's button presses it as the tap ends. iOS Safari ends a tap in the page while the frame holds its
   * selection's handles by dismissing them: the page hears the touch start and the mouse's press and release, but no
   * click. The button is pressed on that release, and the click iOS sends on it after, when it does, is swallowed.
   */
  let tapping: HTMLElement | undefined
  let tapped: HTMLElement | undefined
  pop.addEventListener('pointerdown', (e) => {
    tapped = undefined
    tapping = e.pointerType === 'touch' ? ((e.target as Element).closest<HTMLElement>('tower-toolbar button') ?? undefined) : undefined
  })
  pop.addEventListener('mouseup', (e) => {
    const button = tapping
    tapping = undefined
    if (!button?.contains(e.target as Node)) return
    tapped = button
    button.click()
  })
  pop.addEventListener(
    'click',
    (e) => {
      if (!e.isTrusted || !tapped?.contains(e.target as Node)) return
      tapped = undefined
      e.stopImmediatePropagation()
    },
    true,
  )
  /**
   * Closed by the SDK: Escape and a press outside let the pick go. Any other close (the focus going into the frame, as
   * a press on its scrollbar takes it) leaves the pick held, and the next frame opens the popover again where the
   * selection still stands, what it holds as it was; a press that collapses the selection or starts a new one lets
   * the pick go or puts it aside first.
   */
  pop.addEventListener('openchange', (e) => {
    const { value, reason } = (e as CustomEvent<{ value: boolean; reason: string }>).detail
    if (value || e.target !== pop) return
    frame.removeAttribute('aria-details')
    if (reason === 'escape-key' || reason === 'outside-press') picks.dispatch({ type: 'drop' })
  })
  /** A press anywhere on the page but the popover lets the pick go; one in the frame does, by collapsing the selection. */
  const pressedOutside = (e: PointerEvent) => void (held && !pop.contains(e.target as Node) && picks.dispatch({ type: 'drop' }))
  document.addEventListener('pointerdown', pressedOutside, true)

  /**
   * Each animation frame while read: the selection as the source says it now, and the popover where its passage is.
   * While the focus is in the popover the selection is left unread: on the page it is the page's one selection, which
   * a field there takes as it is focused, and the passage stays held while the user writes about it. A source that
   * hears selections start is read until nothing is picked or held, then woken by the next.
   */
  let tick = 0
  const look = () => {
    if (!pop.contains(document.activeElement)) picks.dispatch({ type: 'seen', sig: source.sig() })
    place()
    tick = source.listen && picks.state().t === 'none' ? 0 : requestAnimationFrame(look)
  }
  const wake = () => void (seen && !tick && (tick = requestAnimationFrame(look)))
  const unlisten = source.listen?.(wake)
  wake()

  return {
    visible(on) {
      if (on === seen) return
      seen = on
      if (on) wake()
      else {
        cancelAnimationFrame(tick)
        tick = 0
      }
      place()
    },
    update: () => held?.region.update(held.subject),
    close() {
      cancelAnimationFrame(tick)
      unlisten?.()
      picks.dispatch({ type: 'drop' })
      document.removeEventListener('pointerdown', pressedOutside, true)
      keys?.removeEventListener('keydown', key)
      source.close()
      pop.remove()
    },
  }
}

/** How many page sources this page made: each scopes its look to its own element. */
let pageSources = 0

/**
 * The page's own selection inside `within`, an element of the page drawing text a view publishes as subjects (Messages'
 * messages): `at` says what a range is a pick of, the subject whose text holds it all and where it is there, or none for
 * a range across two or outside any. The pick is lit by a highlight registered on the page's window, and the selection
 * and the highlight inside `within` look as in a frame. @since 2.190
 */
export function pageSource(within: HTMLElement, at: (range: Range) => { of: Subject; picked: Picked } | undefined): PickSource {
  const id = String(++pageSources)
  within.dataset.picks = id
  const style = Object.assign(document.createElement('style'), { textContent: `@scope ([data-picks="${id}"]) { ${HIGHLIGHT_CSS} }` })
  document.head.append(style)
  /** The last selection read and what it is a pick of, read once for each selection. */
  let read: { sig: string; pick?: { of: Subject; picked: Picked } } | undefined
  let taken: Range | undefined
  const range = () => {
    const selection = document.getSelection()
    return selection?.rangeCount && !selection.isCollapsed ? selection.getRangeAt(0) : undefined
  }
  return {
    listen(wake) {
      document.addEventListener('selectionchange', wake)
      return () => document.removeEventListener('selectionchange', wake)
    },
    sig() {
      const sig = selectionSig(document)
      const now = sig === undefined ? undefined : range()
      if (sig === undefined || !now || !within.contains(now.commonAncestorContainer)) return undefined
      if (sig !== read?.sig) read = { sig, ...(now.toString().trim() !== '' && { pick: at(now) }) }
      return read.pick ? sig : undefined
    },
    take() {
      const now = range()
      const pick = now && within.contains(now.commonAncestorContainer) ? at(now) : undefined
      if (!now || !pick) return undefined
      const kept = (taken = now.cloneRange())
      return { ...pick, rect: () => spotOf(kept) }
    },
    light: () => void CSS.highlights.set(HIGHLIGHT, new Highlight(taken!)),
    unlight: () => void CSS.highlights.delete(HIGHLIGHT),
    clear() {
      const now = range()
      if (now && within.contains(now.commonAncestorContainer)) document.getSelection()!.removeAllRanges()
    },
    close() {
      style.remove()
      delete within.dataset.picks
    },
  }
}

/**
 * The source lines `range` spans, read from the marks before each block inside `root` (`linesPicked`): those
 * `sectionsHtml` writes in a document, and `markdownLined` and `markdownMentionsLined` in a message. None where no
 * mark is at or before it. @since 2.190
 */
export function sourceLinesIn(root: Element, range: Range): SourceLines | undefined {
  const before: SourceLines[] = []
  const within: SourceLines[] = []
  const marks = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_COMMENT)
  for (let mark = marks.nextNode(); mark; mark = marks.nextNode()) {
    const found = SOURCE_MARK.exec(mark.nodeValue ?? '')
    if (!found) continue
    const at = range.comparePoint(mark, 0)
    if (at > 0) break
    ;(at < 0 ? before : within).push({ from: Number(found[1]), to: Number(found[2]) })
  }
  return linesPicked(before, within)
}
