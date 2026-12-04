/**
 * Toasts: a few words about what just happened, stacked at the bottom of the page, the newest last. Each leaves after
 * `TOAST_MS`, or `ACTION_TOAST_MS` when it carries an action, and none leaves while the pointer or the focus is on the
 * stack; past `TOAST_MAX`, the oldest leaves first. A toast told again while the same one shows (`sameToast`) is not
 * stacked twice: the one showing moves to the end with its time anew, its action the newest, and counts the times
 * (`×2`). An action is one button that follows up what the toast tells (Resume after a kill, Undo after a delete):
 * pressing it closes the toast and runs it. The stack is a polite live region, so a screen reader says each toast as it
 * comes. A notice (`noticer`) stands in the same stack until it is closed, a closable one (`closableNoticer`) by its
 * reader's × too. Every toast in the stack is as wide as the widest, so their
 * edges and their actions line up. On a narrow screen (a phone's) a toast's words stand on a row of their own, its
 * buttons below, so they aren't squeezed into a column beside them.
 */

import { ICON } from './icons.ts'

export type ToastAction = { label: string; run: () => unknown }

export const TOAST_MS = 4000
export const ACTION_TOAST_MS = 8000
export const TOAST_MAX = 4

/** What a toast tells: its words and its action's label, all that a reader sees of it. */
export type Told = { msg: string; action?: string }

type Shown = Told & { count: number; left: number; since: number; timer?: ReturnType<typeof setTimeout> }

/** Whether two toasts tell the same: the same words with the same action, or both without one. */
export const sameToast = (a: Told, b: Told) => a.msg === b.msg && a.action === b.action

/** How a toast told `count` times says so, empty when told once. */
export const toldTimes = (count: number) => (count > 1 ? `×${count}` : '')

/** Turns `stack`, an empty element of the page, into its toasts, answering the function that shows one. */
export function toaster(stack: HTMLElement) {
  stack.classList.add('toasts')
  stack.setAttribute('role', 'status')
  const shown = new Map<HTMLElement, Shown>()
  const held = { pointer: false, focus: false }
  const close = (el: HTMLElement) => {
    clearTimeout(shown.get(el)?.timer)
    shown.delete(el)
    el.remove()
    if (!shown.size) held.pointer = false
    hold('focus', stack.contains(document.activeElement))
  }
  const run = (el: HTMLElement, s: Shown) => ((s.since = Date.now()), (s.timer = setTimeout(() => close(el), s.left)))
  const pause = (s: Shown) => (clearTimeout(s.timer), (s.left -= Date.now() - s.since))
  const hold = (how: keyof typeof held, on: boolean) => {
    const was = held.pointer || held.focus
    held[how] = on
    const now = held.pointer || held.focus
    if (now !== was) shown.forEach((s, el) => (now ? pause(s) : run(el, s)))
  }
  stack.addEventListener('pointerenter', () => hold('pointer', true))
  stack.addEventListener('pointerleave', () => hold('pointer', false))
  stack.addEventListener('focusin', () => hold('focus', true))
  stack.addEventListener('focusout', (e) => hold('focus', stack.contains(e.relatedTarget as Node | null)))

  const act = (el: HTMLElement, action?: ToastAction) => {
    el.querySelector('button')?.remove()
    if (!action) return
    const button = Object.assign(document.createElement('button'), { textContent: action.label })
    button.dataset.toastAction = action.label
    button.onclick = () => (close(el), action.run())
    el.append(button)
  }
  const fresh = (told: Told, action?: ToastAction) => {
    const el = document.createElement('div')
    el.className = 'toast'
    el.append(Object.assign(document.createElement('span'), { textContent: told.msg }), Object.assign(document.createElement('span'), { className: 'toast-count' }))
    act(el, action)
    const s: Shown = { ...told, count: 0, left: 0, since: 0 }
    return [el, s] as const
  }

  return (msg: string, action?: ToastAction) => {
    const told: Told = { msg, action: action?.label }
    const same = [...shown].find(([, s]) => sameToast(s, told))
    const [el, s] = same ?? fresh(told, action)
    if (same) (clearTimeout(s.timer), shown.delete(el), act(el, action))
    s.count += 1
    s.left = action ? ACTION_TOAST_MS : TOAST_MS
    el.querySelector('.toast-count')!.textContent = toldTimes(s.count)
    stack.append(el)
    shown.set(el, s)
    if (!(held.pointer || held.focus)) run(el, s)
    while (shown.size > TOAST_MAX) close(shown.keys().next().value!)
  }
}

/**
 * A notice: a toast that stays while what it tells goes on (Listening, with Stop), standing in the stack above the
 * toasts that leave, until `close`. `say` tells it anew; its action's button runs the action and leaves the notice
 * standing, for whoever opened it to close. @since 1.128
 */
export type Notice = { say(msg: string): void; close(): void }

/** A notice's element in `stack`, below the notices standing there, above the toasts. */
const standNotice = (stack: HTMLElement, msg: string, action?: ToastAction) => {
  const el = document.createElement('div')
  el.className = 'toast notice'
  const words = Object.assign(document.createElement('span'), { textContent: msg })
  el.append(words)
  if (action) {
    const button = Object.assign(document.createElement('button'), { textContent: action.label })
    button.dataset.toastAction = action.label
    button.onclick = () => void action.run()
    el.append(button)
  }
  const after = [...stack.children].findLast((c) => c.classList.contains('notice'))
  if (after) after.after(el)
  else stack.prepend(el)
  return { el, words }
}

/** Turns `stack`, the element `toaster` was given, into a stack that holds notices too, answering the function that opens one. */
export function noticer(stack: HTMLElement) {
  return (msg: string, action?: ToastAction): Notice => {
    const { el, words } = standNotice(stack, msg, action)
    return { say: (next) => void (words.textContent = next), close: () => el.remove() }
  }
}

/**
 * Turns `stack` into one that holds notices the reader closes: each ends in a × that closes it and calls `closed`,
 * while its action's button leaves it standing, as a notice's does. @since 1.144
 */
export function closableNoticer(stack: HTMLElement) {
  return (msg: string, action: ToastAction | undefined, closed: () => void): Notice => {
    const { el, words } = standNotice(stack, msg, action)
    const close = Object.assign(document.createElement('button'), { className: 'icon-btn toast-close', innerHTML: ICON.close })
    close.setAttribute('aria-label', 'Close')
    close.onclick = () => (el.remove(), closed())
    el.append(close)
    return { say: (next) => void (words.textContent = next), close: () => el.remove() }
  }
}

/**
 * The stack's look, from the design's tokens. Its action's button takes a look of its own only where a renderer has no
 * button style: that rule weighs nothing (`:where`), so any rule a renderer or a theme gives its buttons draws over it.
 */
export const toastsCss = `
.toasts { position: fixed; left: 50%; bottom: 20px; translate: -50% 0; z-index: 20; display: flex; flex-direction: column; align-items: stretch; gap: var(--sp-s);
  width: max-content; max-width: 90vw; pointer-events: none; }
.toasts .toast { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-l); max-width: 100%; padding: var(--sp-m) var(--sp-xl); background: var(--panel); color: var(--ink);
  border: 1px solid var(--line); border-left: 4px solid var(--ink); border-radius: var(--radius-card); box-shadow: var(--shadow); pointer-events: auto; }
.toasts .toast > span:first-child { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.toasts .toast-count { flex: none; color: var(--muted); font-variant-numeric: tabular-nums; }
.toasts .toast-count:empty { display: none; }
.toasts .toast button { flex: none; }
.toasts .toast button:not(.icon-btn):has(+ .toast-close) { margin-inline-end: auto; }
:where(.toasts .toast button:not(.icon-btn)) { font: inherit; font-weight: 700; font-size: var(--fs-m); color: var(--ink); background: var(--panel-2); border: 1px solid var(--line);
  border-radius: var(--radius-control); padding: var(--button-pad); cursor: pointer; transition: border-color .15s ease-out, background .15s ease-out; }
:where(.toasts .toast button:not(.icon-btn):hover) { border-color: var(--deco); }
:where(.toasts .toast button:not(.icon-btn):focus-visible) { outline: 2px solid var(--accent); outline-offset: 1px; }
.toasts .toast .toast-close { margin-inline: calc(-1 * var(--sp-m)); }
@media (max-width: 600px) { .toasts .toast:has(> button:not(.icon-btn)) > span:first-child { flex-basis: 100%; } }
`
