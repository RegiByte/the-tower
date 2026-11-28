import { fail } from '../checks.js'

/**
 * Toasts (`toaster`): what the tower says in passing, stacked at the foot of the window, one told again counted, one
 * with an action held longer. The scene tells them as it is drawn and holds them as a pointer resting on the stack
 * does, so they stay on screen while it is shown; once they have all left (a pointer passed over and away), it tells
 * them again.
 */

const TOLD = [
  ['AHAB-47 went home'],
  ['AHAB-47 went home'],
  ['The config kept its theme: a key it reads changed meanwhile'],
  ['HOLMES-26 let go', 'Undo'],
]

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'toasts',
  title: 'Toasts',
  about: 'Toasts stack at the foot of the window: one told twice is counted, one with an action is held longer. Each closes by itself unless the pointer or the focus rests on the stack; here they are held as a resting pointer holds them, and told again once all have left.',
  size: [420, 260],
  html: () => '<div id="toasts"></div>',
  async wire(doc, win) {
    const { toaster, toastsCss } = await import('/lib/chrome.js')
    doc.head.append(Object.assign(doc.createElement('style'), { textContent: `@layer tower.design {\n${toastsCss}\n}` }))
    const stack = /** @type {HTMLElement} */ (doc.getElementById('toasts'))
    const toast = toaster(stack)
    const tell = () => {
      for (const [msg, label] of TOLD) toast(msg, label ? { label, run: () => {} } : undefined)
      stack.dispatchEvent(new PointerEvent('pointerenter'))
    }
    new MutationObserver(() => stack.children.length || tell()).observe(stack, { childList: true })
    tell()

    /** The panel's colour as the design resolves it, what the action's button is drawn on. */
    const panel2 = () => {
      const probe = doc.body.appendChild(Object.assign(doc.createElement('i'), { style: 'background: var(--panel-2)' }))
      const color = win.getComputedStyle(probe).backgroundColor
      probe.remove()
      return color
    }
    return {
      /**
       * Checks a plain toast and one with an action stand in the window, each the topmost thing at its centre, the
       * action's button drawn from what `/lib` serves (on the panel, with a border), and answers what they say.
       */
      visible: () => {
        const toasts = /** @type {HTMLElement[]} */ ([...doc.querySelectorAll('.toast')])
        const seen = toasts.map((t) => {
          const r = t.getBoundingClientRect()
          const inside = r.width > 0 && r.height > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= win.innerHeight && r.right <= win.innerWidth
          const on = doc.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          return { text: t.textContent?.trim(), shown: inside && !!on && t.contains(on), action: !!t.querySelector('[data-toast-action]') }
        })
        if (!seen.some((t) => t.shown && !t.action) || !seen.some((t) => t.shown && t.action)) fail('a plain toast and one with an action should stand in the window', seen)
        const button = /** @type {HTMLElement} */ (doc.querySelector('[data-toast-action]'))
        const look = win.getComputedStyle(button)
        const drawn = { background: look.backgroundColor, panel2: panel2(), border: look.borderTopWidth, cursor: look.cursor }
        if (drawn.background !== drawn.panel2 || drawn.border !== '1px' || drawn.cursor !== 'pointer') fail("the toast's action should be drawn from what /lib serves", drawn)
        return seen.map((t) => t.text)
      },
    }
  },
}
