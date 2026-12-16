import type { Handlers, StateEffect } from './loop.ts'

/**
 * Where a viewer reads a drawn brief: following its end, which each draw and anything growing in it keeps in view, or
 * reading above it, the end let go, counting the messages drawn since (prompts and every message an agent or a peer
 * wrote, never tool calls). Scrolling toward the top, away from the end, lets go; reaching it again, or pressing the "N new" button,
 * follows. The machine is `followHandlers` on `loop.ts`; `watchFollow` feeds it a scroller's facts and
 * `followExecutors` does what it calls for. @since 2.56
 */
export type Follow =
  | { t: 'following'; last: string | undefined }
  | { t: 'reading'; last: string | undefined; seen: string | undefined; n: number }

/** A brief not drawn yet: it follows its end once drawn. @since 2.56 */
export const FOLLOWING: Follow = { t: 'following', last: undefined }

/**
 * What moves a brief's following of its end.
 *
 * `drawn`: the brief was drawn, with the keys of its messages in reading order (`saidKeys` of `/lib/brief.js`). `scrolled`: the scroller
 * scrolled, ending at the end or not, toward the top (`up`: the viewer, since growing content never scrolls up) or not. `grew`: the scroller or its content changed size outside a draw (a tool call
 * opened, an image loaded, the foot grew). `jump`: follow from the end now (the button pressed, another brief shown). @since 2.56
 */
export type FollowEvent =
  | { type: 'drawn'; said: readonly string[] }
  | { type: 'scrolled'; atEnd: boolean; up: boolean }
  | { type: 'grew' }
  | { type: 'jump' }

/** What following calls for. `pin`: scroll to the end. `pill`: the "N new" button says `n`, hidden at 0. @since 2.56 */
export type FollowEffect = StateEffect<Follow> | { type: 'pin' } | { type: 'pill'; n: number }

/** How near its end, in pixels, a viewer reads for the brief to count as read at its end. */
const AT_END = 48

/** The messages after `seen` in `said`, all of them when `seen` isn't among them. */
const newAfter = (said: readonly string[], seen: string | undefined) => said.length - 1 - (seen === undefined ? -1 : said.lastIndexOf(seen))

const followed = (last: string | undefined): FollowEffect[] => [{ type: 'state', state: { t: 'following', last } }, { type: 'pin' }, { type: 'pill', n: 0 }]

/** The machine of a brief's following of its end, for `loop` of `/lib/machine.js`. @since 2.56 */
export const followHandlers: Handlers<Follow, FollowEvent, FollowEffect> = {
  drawn: (s, { said }) => {
    const last = said.at(-1)
    if (s.t === 'following') return [{ type: 'state', state: { t: 'following', last } }, { type: 'pin' }]
    const n = newAfter(said, s.seen)
    return [{ type: 'state', state: { ...s, last, n } }, ...(n === s.n ? [] : [{ type: 'pill' as const, n }])]
  },
  scrolled: (s, { atEnd, up }) => {
    if (s.t === 'following' && !atEnd) return up ? [{ type: 'state', state: { t: 'reading', last: s.last, seen: s.last, n: 0 } }] : [{ type: 'pin' }]
    if (s.t === 'reading' && atEnd) return [{ type: 'state', state: { t: 'following', last: s.last } }, { type: 'pill', n: 0 }]
    return []
  },
  grew: (s) => (s.t === 'following' ? [{ type: 'pin' }] : []),
  jump: (s) => followed(s.last),
}

/** Whether `scroller` shows its end, within `AT_END`. */
const atEnd = (scroller: HTMLElement) => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < AT_END

/**
 * Feeds a brief's machine the facts of `scroller`, the element that scrolls it: each scroll, and each change of size of
 * the scroller or of what it holds, however it was drawn (morphed, or replaced whole). Answers the function that stops. @since 2.56
 */
export function watchFollow(scroller: HTMLElement, dispatch: (event: FollowEvent) => void): () => void {
  let was = scroller.scrollTop
  let height = scroller.clientHeight
  const scrolled = () => {
    const top = scroller.scrollTop
    // A scroller given more room moves up by itself to stay full: that is not the viewer scrolling.
    const up = top < was && scroller.clientHeight === height
    was = top
    height = scroller.clientHeight
    dispatch({ type: 'scrolled', atEnd: atEnd(scroller), up })
  }
  scroller.addEventListener('scroll', scrolled, { passive: true })
  const sizes = new ResizeObserver(() => dispatch({ type: 'grew' }))
  const observe = () => {
    sizes.disconnect()
    sizes.observe(scroller)
    for (const child of scroller.children) sizes.observe(child)
  }
  const children = new MutationObserver(observe)
  children.observe(scroller, { childList: true })
  observe()
  return () => {
    scroller.removeEventListener('scroll', scrolled)
    sizes.disconnect()
    children.disconnect()
  }
}

/** What a brief's machine calls for, done on `scroller` and its "N new" button `pill` (`briefNewHtml`). @since 2.56 */
export const followExecutors = (scroller: HTMLElement, pill: () => HTMLElement | null) => ({
  pin: () => void (scroller.scrollTop = scroller.scrollHeight),
  pill: ({ n }: { n: number }) => {
    const el = pill()
    if (!el) return
    el.hidden = n === 0
    el.textContent = briefNewWords(n)
    el.ariaLabel = briefNewLabel(n)
  },
})

const briefNewWords = (n: number) => `${n} new ↓`

const briefNewLabel = (n: number) => `${n} new ${n === 1 ? 'message' : 'messages'}: jump to the latest`

/** The "N new" button, hidden while `n` is 0: drawn over the bottom of the brief's scroller, in a positioned box around it; a press is `jump`. @since 2.56 */
export const briefNewHtml = (n: number) =>
  `<button type="button" class="brief-new" data-brief-new aria-label="${briefNewLabel(n)}"${n === 0 ? ' hidden' : ''}>${briefNewWords(n)}</button>`

/** The "N new" button's look: bottom centre of the box holding the scroller, 44 px tall on a coarse pointer. @since 2.56 */
export const briefNewCss = `.brief-new { position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%); z-index: 3; display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 16px; border: 0; border-radius: 999px; background: var(--offered); color: var(--on-offered); font: 700 var(--fs-s)/1 var(--ui); white-space: nowrap; box-shadow: var(--shadow-pop); cursor: pointer; }
.brief-new[hidden] { display: none; }
.brief-new::after { content: ''; position: absolute; inset: -4px; }
.brief-new:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@media (pointer: coarse) { .brief-new { height: 44px; padding: 0 20px; } }`
