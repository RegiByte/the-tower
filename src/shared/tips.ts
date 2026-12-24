/** Closes the popover open in `dialog`, else asks it to close, unless the browser asks it first: WebKit does on a key pressed in a frame of it, Chrome doesn't. */
const closeUnlessAsked = (dialog: HTMLDialogElement) => {
  let asked = false
  const heard = () => (asked = true)
  dialog.addEventListener('cancel', heard)
  setTimeout(() => {
    dialog.removeEventListener('cancel', heard)
    if (asked || !dialog.open) return
    const popover = [...dialog.querySelectorAll<HTMLElement>(':popover-open:not([popover=manual])')].at(-1)
    if (popover) popover.hidePopover()
    else if (dialog.closedBy !== 'none') dialog.requestClose()
  })
}

/**
 * Passes an Escape pressed in `frame`, a frame of this page's origin, on from the frame's element, so a dialog or
 * popover holding the frame hears it as it does with focus anywhere else in it: a key pressed in a frame never reaches
 * the page. It is passed whether or not something in the frame took it. It follows the frame's document across loads;
 * a frame of another origin passes nothing (its document can't be read). Returns a stop.
 *
 * A modal `<dialog>` closes on no key passed on. When nothing in the page took it, the innermost one holding the frame
 * closes as it does on a key pressed beside the frame: asked first, so one whose `cancel` is prevented stays, and after
 * a popover open in it.
 */
export function passEscapeOut(frame: HTMLIFrameElement): () => void {
  const pass = (k: KeyboardEvent) => {
    if (k.key !== 'Escape') return
    const dialog = frame.closest<HTMLDialogElement>('dialog:modal')
    const untaken = frame.dispatchEvent(new KeyboardEvent('keydown', { key: k.key, code: k.code, bubbles: true, cancelable: true, composed: true }))
    if (untaken && dialog?.open) closeUnlessAsked(dialog)
  }
  let doc: Document | null = null
  const follow = () => {
    doc?.removeEventListener('keydown', pass)
    doc = frame.contentDocument
    doc?.addEventListener('keydown', pass)
  }
  frame.addEventListener('load', follow)
  follow()
  return () => {
    frame.removeEventListener('load', follow)
    doc?.removeEventListener('keydown', pass)
  }
}

/**
 * The tooltip every renderer shows. Any element with `data-tip="<text>"` shows its text, lines kept, in one element in
 * the top layer: on keyboard focus at once (not on the focus a press gives), on hover once the pointer rests on the element with no button held (at once
 * while a tip shows or has just hidden), beside the element and inside the viewport, until the pointer or the focus
 * leaves it, Esc, a press, a scroll or a redraw that removes it. It stands below the element unless only above has room;
 * `data-tip-side="top"` on the element or around it stands it above unless only below has room, away from what lies
 * under (a toolbar over picked text); `data-tip-side` @since 2.51. While a control in the element has its popup open (a
 * combobox's list, a menu button's menu) its tip hides and doesn't show. It fades in and out, at once under reduced motion. A
 * renderer calls `watchTips(document)` once; what it draws later needs only the attribute. `placeBeside` stands any popover by
 * the element that opened it the same way, `closePopoversOnFramePress` closes popovers on a press in a frame, and
 * `passEscapeOut` passes an Escape pressed in a frame on to what holds it.
 */
import { reduced } from './design.ts'

export type Box = { left: number; top: number; width: number; height: number }
export type Size = { width: number; height: number }

/** Space between a tip and its element, and the least between a tip and the viewport's edge. */
const GAP = 6
const MARGIN = 8
/** How long the pointer rests on an element before its tip shows, and how long after a tip hides the next shows at once. */
const INTENT_MS = 350
const WARM_MS = 300

/** A control whose popup is open: a combobox's list, a menu button's menu. */
export const POPUP_OPEN = ':is([role="combobox"], [aria-haspopup]:not([aria-haspopup="false"]))[aria-expanded="true"]'

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi))

/** Where a box of `size` stands by `anchor` at `top` in a viewport of `view`: centred on it, then moved to stay inside the edges. */
const settle = (anchor: Box, size: Size, view: Size, top: number) => {
  const left = anchor.left + anchor.width / 2 - size.width / 2
  return { left: clamp(left, MARGIN, view.width - MARGIN - size.width), top: clamp(top, MARGIN, view.height - MARGIN - size.height) }
}
/** The tops a box of `size` has below `anchor` and above it, and whether each leaves it inside a viewport of `view`. */
const tops = (anchor: Box, size: Size, view: Size) => {
  const below = anchor.top + anchor.height + GAP
  const above = anchor.top - GAP - size.height
  return { below, above, belowFits: below + size.height <= view.height - MARGIN, aboveFits: above >= MARGIN }
}

/** Where a box of `size` stands by `anchor` in a viewport of `view`: below it, or above when only above has room. */
export const placeNear = (anchor: Box, size: Size, view: Size) => {
  const t = tops(anchor, size, view)
  return settle(anchor, size, view, !t.belowFits && t.aboveFits ? t.above : t.below)
}

/** Where a box of `size` stands by `anchor` in a viewport of `view`: above it, or below when only below has room. */
const placeAbove = (anchor: Box, size: Size, view: Size) => {
  const t = tops(anchor, size, view)
  return settle(anchor, size, view, !t.aboveFits && t.belowFits ? t.below : t.above)
}

/** Stands `el`, shown and fixed in place, at `at`, and marks it `data-placed`, which `tipsCss` shows it on. */
const standAt = (el: HTMLElement, at: { left: number; top: number }) => {
  el.style.left = `${at.left}px`
  el.style.top = `${at.top}px`
  el.dataset.placed = ''
}

const viewport = () => ({ width: innerWidth, height: innerHeight })

/** Stands `el`, shown and fixed in place, by `anchor`, and marks it `data-placed`, which `tipsCss` shows it on. */
export function placeBeside(el: HTMLElement, anchor: Element) {
  standAt(el, placeNear(anchor.getBoundingClientRect(), el.getBoundingClientRect(), viewport()))
}

const TIP_SIDES: Record<string, typeof placeNear> = { top: placeAbove, bottom: placeNear }
/**
 * How a tip stands by its element, from `data-tip-side` on the element or the nearest element around it that has one:
 * `top`, above it unless only below has room; `bottom`, or none, below it unless only above has room.
 */
const tipPlacement = (el: HTMLElement) => {
  const side = el.closest<HTMLElement>('[data-tip-side]')?.dataset.tipSide ?? 'bottom'
  if (!Object.hasOwn(TIP_SIDES, side)) throw new Error(`data-tip-side="${side}" is no side a tip stands on: write top or bottom`)
  return TIP_SIDES[side]
}

/** A popover that stands by `anchor()` each time it opens, hidden until it does. */
export function placeOnOpen(el: HTMLElement, anchor: () => Element) {
  el.dataset.placeable = ''
  el.addEventListener('toggle', (e) => ((e as ToggleEvent).newState === 'open' ? placeBeside(el, anchor()) : delete el.dataset.placed))
}

/**
 * Closes `win`'s open popovers on a press inside one of its frames, as light dismiss does on a press anywhere else:
 * a press in a frame never reaches the page, but focus moving into the frame blurs the window, even in WebKit, which
 * runs no listener in a frame that can't run scripts. A popover holding the focused frame stays open.
 */
export function closePopoversOnFramePress(win: Window) {
  const doc = win.document
  win.addEventListener('blur', () => setTimeout(() => {
    if (doc.activeElement?.tagName !== 'IFRAME') return
    for (let open; (open = doc.querySelector<HTMLElement>(':popover-open:not([popover=manual], :has(:focus))'));) open.hidePopover()
  }))
}

/**
 * The tip's look, from the design's tokens: ink paper in either scheme. It fades in growing slightly, and back out:
 * `display` and `overlay` transition discretely, so a hidden tip stays in the top layer until its fade ends (in browsers
 * without `overlay`, it leaves the top layer as it starts fading). A placed popover hides until it is placed.
 */
export const tipsCss = `
.tower-tip { position: fixed; inset: auto; margin: 0; max-width: min(20rem, calc(100vw - 16px)); padding: var(--sp-s) var(--sp-m); border: 0; border-radius: var(--radius-card);
  background: var(--ink); color: var(--panel); box-shadow: 0 0 0 1px color-mix(in oklab, var(--panel) 30%, transparent), var(--shadow); font: var(--fs-s)/1.45 var(--ui); font-weight: 400; letter-spacing: 0; text-transform: none;
  white-space: pre-line; overflow-wrap: anywhere; pointer-events: none; overflow: visible;
  opacity: 0; scale: 0.97;
  transition: opacity 120ms ease-out, scale 120ms ease-out, display 120ms allow-discrete, overlay 120ms allow-discrete; }
.tower-tip:popover-open { opacity: 1; scale: 1; }
@starting-style { .tower-tip:popover-open { opacity: 0; scale: 0.97; } }
${reduced('.tower-tip', 'transition: none; scale: 1;')}
.tower-tip:not([data-placed]), [popover][data-placeable]:not([data-placed]) { visibility: hidden; }
`

/** Shows each `data-tip` of `doc` in one tooltip. */
export function watchTips(doc: Document) {
  doc.head.append(Object.assign(doc.createElement('style'), { textContent: `@layer tower.design {\n${tipsCss}\n}` }))
  const tip = Object.assign(doc.createElement('div'), { className: 'tower-tip', id: 'tower-tip' })
  tip.setAttribute('popover', 'manual')
  tip.setAttribute('role', 'tooltip')
  doc.body.append(tip)
  let shown: HTMLElement | undefined
  let pending: ReturnType<typeof setTimeout> | undefined
  /** The element whose tip shows once the pointer has rested on it. */
  let waiting: HTMLElement | undefined
  let warmUntil = 0
  /**
   * Whether `el` or anything in it has its popup open: the tip would stand over it. A disclosure's `aria-expanded`, a
   * fold or a tray, opens no popup, and its tip still shows.
   */
  const expanded = (el: HTMLElement) => el.matches(POPUP_OPEN) || el.querySelector(POPUP_OPEN) !== null
  /**
   * A redraw may take the element away while its tip shows: the tip goes with it, as it does when a popup in it opens. A
   * morph that keeps the element strips the `aria-describedby` its html lacks, and it is put back where it is missing,
   * so the observer's own write ends there.
   */
  const redrawn = new MutationObserver(() => {
    if (!shown) return
    if (!shown.isConnected || expanded(shown)) hide()
    else if (shown.getAttribute('aria-describedby') !== tip.id) shown.setAttribute('aria-describedby', tip.id)
  })

  const show = (el: HTMLElement) => {
    clearTimeout(pending)
    if (expanded(el)) return hide()
    if (shown) shown.removeAttribute('aria-describedby')
    else redrawn.observe(doc.body, { childList: true, subtree: true, attributeFilter: ['aria-describedby', 'aria-expanded'] })
    shown = el
    waiting = undefined
    tip.textContent = el.dataset.tip ?? ''
    if (!tip.matches(':popover-open')) tip.showPopover()
    standAt(tip, tipPlacement(el)(el.getBoundingClientRect(), tip.getBoundingClientRect(), viewport()))
    el.setAttribute('aria-describedby', tip.id)
  }
  const showSoon = (el: HTMLElement) => {
    if (shown || performance.now() < warmUntil) return show(el)
    clearTimeout(pending)
    waiting = el
    pending = setTimeout(() => el.isConnected && show(el), INTENT_MS)
  }
  const hide = () => {
    clearTimeout(pending)
    waiting = undefined
    if (!shown) return
    shown.removeAttribute('aria-describedby')
    shown = undefined
    redrawn.disconnect()
    warmUntil = performance.now() + WARM_MS
    tip.hidePopover()
  }
  const tipped = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>('[data-tip]') : null)

  doc.addEventListener('pointerover', (e) => {
    const el = tipped(e.target)
    if (el === shown || (!shown && el?.contains(e.relatedTarget as Node | null))) return
    if (el && !e.buttons) showSoon(el)
    else hide()
  })
  doc.addEventListener('pointerout', (e) => e.relatedTarget === null && hide())
  /**
   * Whether a press came since the last key or focus: the focus it gives shows no tip, though a text field it focuses
   * matches `:focus-visible`. A key clears it, so the focus a Tab gives after a press that focused nothing still does.
   */
  let pressed = false
  /**
   * Whether a key came since the last press: focus a script moves on a key, as a menu's arrow keys do, is keyboard focus
   * too, which WebKit doesn't mark `:focus-visible`.
   */
  let keyed = false
  doc.addEventListener('focusin', (e) => {
    const byPress = pressed
    pressed = false
    const el = tipped(e.target)
    if (el && !byPress && (keyed || (e.target as Element).matches(':focus-visible'))) show(el)
  })
  /** Focus leaving the element the tip is for hides it; focus moving elsewhere, as a menu's items take it under the pointer, doesn't. */
  doc.addEventListener('focusout', (e) => {
    const el = tipped(e.target)
    if (el && (el === shown || el === waiting)) hide()
  })
  doc.addEventListener('pointerdown', () => ((pressed = true), (keyed = false), hide()), true)
  doc.addEventListener('scroll', hide, true)
  doc.addEventListener('keydown', (e) => ((pressed = false), (keyed = true), e.key === 'Escape' && hide()), true)
}
