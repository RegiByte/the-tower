/**
 * What every panel shares: drawing html into an element while keeping
 * what is being typed and what has focus, and a worker's tab row. Gathered by `panels.ts`.
 */
import { ago } from './format.ts'
import { morph } from './morph.ts'
import { identityOf } from './press.ts'

/** The text boxes a panel holds, by their attribute: their text lives in the renderer, never in the html. */
export type TextBox = 'pick-text' | 'note-text'

/** What `drawPanel` or `morphPanel` last put in each element, and the panel's root it made: anything else writing the element replaces the root. */
const painted = new WeakMap<HTMLElement, { html: string; root: Element | null }>()

/**
 * Puts `html` in `el` when it differs from what `el` shows, then sets each text box to the renderer's text for it:
 * the box that had focus keeps it, and its caret, and a control that had focus keeps it (`keepingFocus`). A redraw that
 * changes nothing leaves every box as it is. `el` keeps where it was scrolled to (WebKit drops it when the html swapped
 * flips a rule `el` matches through `:has`, as the Changes' file tree flips its size containment), and so does an element
 * that scrolls on its own (`data-keep-scroll="<name>"`, the Changes' file tree).
 */
export function drawPanel(el: HTMLElement, html: string, texts: Partial<Record<TextBox, string>>) {
  const had = document.activeElement
  const box = had instanceof HTMLTextAreaElement && el.contains(had) ? (Object.keys(texts) as TextBox[]).find((b) => had.hasAttribute(`data-${b}`)) : undefined
  const caret = box && [(had as HTMLTextAreaElement).selectionStart, (had as HTMLTextAreaElement).selectionEnd] as const
  keepingFocus(el, () => {
    const was = painted.get(el)
    if (was?.html !== html || was.root !== el.firstElementChild) {
      const scrolled = [...el.querySelectorAll<HTMLElement>('[data-keep-scroll]')].map((s) => [s.dataset.keepScroll!, s.scrollTop] as const)
      const kept = el.scrollTop
      el.innerHTML = html
      el.scrollTop = kept
      for (const [name, top] of scrolled) {
        const again = el.querySelector<HTMLElement>(`[data-keep-scroll="${CSS.escape(name)}"]`)
        if (again) again.scrollTop = top
      }
      painted.set(el, { html, root: el.firstElementChild })
    }
    for (const [b, text] of Object.entries(texts) as [TextBox, string][]) {
      const area = el.querySelector<HTMLTextAreaElement>(`[data-${b}]`)
      if (area && area.value !== text) area.value = text
    }
  })
  const again = box && el.querySelector<HTMLTextAreaElement>(`[data-${box}]`)
  if (!again || again === had) return
  again.focus()
  again.setSelectionRange(...caret!)
}

/**
 * Morphs `html` into `el` when it differs from what `el` shows (`morph`): every node the html still describes stays
 * itself, so a text box keeps its text, its caret and its focus, a control keeps its focus, and what scrolls keeps where
 * it was. A control the morph had to make anew gets focus back by its identity (`keepingFocus`). A box the morph makes
 * anew starts from its html: a caller holding its text sets the box's value after. A redraw that changes nothing leaves
 * `el` as it is. @since 2.19
 */
export function morphPanel(el: HTMLElement, html: string) {
  const was = painted.get(el)
  if (was?.html === html && was.root === el.firstElementChild) return
  keepingFocus(el, () => morph(el, html))
  painted.set(el, { html, root: el.firstElementChild })
}

/**
 * Runs `write`, which may replace the html inside `el`, and gives focus back to the control that had it: itself when
 * `write` put it back in `el` (a view's host the redraw moved), else the one element of the same tag and the same
 * attributes naming what it does (`data-` ones but a tip, a time or a hold, an `href`, a `popovertarget`), so a keyboard
 * keeps its place through a redraw. A control inside an element that builds its own parts (`data-owned`, as a
 * `tower-*` element is) is named by that element's id instead: the one control of its tag in the element of that id.
 * A control nothing names, or that two now match, loses focus.
 */
export function keepingFocus(el: HTMLElement, write: () => void) {
  const had = document.activeElement
  const inside = had && had !== el && el.contains(had) ? had : undefined
  const id = inside && identityOf(inside)
  const owner = inside?.closest('[data-owned][id]')
  const ownerId = owner && owner !== el && el.contains(owner) ? owner.id : undefined
  write()
  if (inside && inside !== document.activeElement && el.contains(inside)) return (inside as HTMLElement).focus({ preventScroll: true })
  if (!inside || el.contains(document.activeElement)) return
  const again = ownerId
    ? (el.querySelector(`[id="${CSS.escape(ownerId)}"]`)?.querySelectorAll<HTMLElement>(inside.localName) ?? [])
    : id === inside.localName ? [] : el.querySelectorAll<HTMLElement>(id!)
  if (again.length === 1) again[0].focus({ preventScroll: true })
}

/** Each tab row's worker, place along its showings and showing selected when it was last drawn. */
const shownStrips = new WeakMap<HTMLElement, { of: string; left: number; on?: string }>()

/**
 * How each `.shown-tabs` strip marks its edges as of its row's latest draw. A draw that changed nothing keeps the same
 * strip, so its scroll and wheel listeners are added once, the first time, and read the marking from here.
 */
const marks = new WeakMap<HTMLElement, () => void>()

/**
 * Keeps a `.tab-row`'s `.shown-tabs` where the viewer left it through a redraw, scrolls a showing newly selected into
 * view, marks the edges past which more showings hide (`more-before`, `more-after`) and turns a mouse wheel over it
 * sideways. A selected showing as wide as the strip fills it unfaded, its controls in full. Call it after each draw of the row, with the id of the worker it is drawn for: another starts at its first.
 */
export function keepShownTabs(row: HTMLElement, of: string) {
  const strip = row.querySelector<HTMLElement>('.shown-tabs')
  if (!strip) return
  const was = shownStrips.get(row)
  const kept = was?.of === of ? was : { of, left: 0 }
  shownStrips.set(row, kept)
  const tabs = [...strip.children]
  const on = tabs.find((t) => t.classList.contains('on'))
  const onKey = on && `${tabs.indexOf(on)}:${on.querySelector('.shown-name')?.textContent}`
  const fills = on instanceof HTMLElement && on.offsetWidth > strip.clientWidth - 2 * parseFloat(getComputedStyle(strip).scrollPaddingLeft)
  const inView = () => Math.abs(on!.getBoundingClientRect().left - strip.getBoundingClientRect().left) < 1
  strip.scrollLeft = kept.left
  if (on && onKey !== kept.on) {
    if (fills) strip.scrollLeft += on.getBoundingClientRect().left - strip.getBoundingClientRect().left
    else on.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  kept.on = onKey
  const mark = () => {
    kept.left = strip.scrollLeft
    const faded = !(fills && inView())
    strip.classList.toggle('more-before', faded && strip.scrollLeft > 0)
    strip.classList.toggle('more-after', faded && strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1)
  }
  const listening = marks.has(strip)
  marks.set(strip, mark)
  mark()
  if (listening) return
  strip.addEventListener('scroll', () => marks.get(strip)!())
  strip.addEventListener('wheel', (e) => {
    if (strip.scrollWidth <= strip.clientWidth || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return
    e.preventDefault()
    strip.scrollLeft += e.deltaY
  }, { passive: false })
}

/**
 * Writes each time under `root` that a view drew as an empty `data-since="<ms>"` element: how long before `now` it was
 * (`ago`). Only a text whose words changed is written: writing even the same one has the page laid out again. Call it
 * after each draw, since a redraw empties them, and every second, `now` standing still while the board is stale.
 * @since 2.89
 */
export function writeSince(root: ParentNode, now: number) {
  for (const el of root.querySelectorAll<HTMLElement>('[data-since]')) {
    const since = ago(now - Number(el.dataset.since))
    if (el.textContent !== since) el.textContent = since
  }
}
