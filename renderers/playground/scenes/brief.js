/**
 * A worker's brief at a phone's width (`briefHtml`), following its end (`followHandlers`): every message an agent writes
 * a bubble, its tool calls a trail between them, long paths and commands kept inside the width. Scrolled up, what
 * arrives is counted on the "N new" button; a press, or reaching the end, follows again. Opening a tool call at the end
 * keeps it in view.
 */

import { fail } from '../checks.js'

const SESSION = { id: 'scene-session', callsign: 'ODIN-07', startedAt: Date.UTC(2026, 10, 2, 9) }
const T0 = SESSION.startedAt + 60_000

const DEEP = 'src/services/billing/reconciliation/adapters/legacy-ledger/normalizeInvoiceLineItems.test.ts'

let calls = 0

/** A tool call step. @returns {any} */
const tool = (/** @type {string} */ name, /** @type {string} */ line, /** @type {number} */ at, outcome = 'ok') =>
  ({ t: 'tool', at, id: `call-${++calls}`, tool: name, line, outcome, ms: 40 })

/** A turn of the fixture: a prompt, a message on the way, a run of calls, and its answer. @returns {any} */
const turn = (/** @type {number} */ n) => {
  const at = T0 + n * 60_000
  return {
    startedAt: at,
    prompt: n === 0 ? 'The reconciliation test fails on the legacy ledger. Find out why.' : `Next step ${n}: check the totals again.`,
    session: SESSION.id,
    steps: [
      { t: 'text', at: at + 1000, text: 'Reading the ledger adapter first.' },
      tool('Read', DEEP, at + 2000),
      tool('Bash', 'npx vitest run src/services/billing/reconciliation/adapters/legacy-ledger --reporter=verbose 2>&1 | head -40', at + 3000, n === 0 ? 'error' : 'ok'),
      tool('mcp__plugin_example_tracker__search_issues_by_label_and_milestone', 'billing-rounding', at + 4000),
      { t: 'text', at: at + 5000, text: 'Found it: each line is rounded before summing.' },
      tool('Grep', 'Math.round', at + 6000),
    ],
    answer: 'Fixed: the adapter rounds once, on the total.',
    answeredAt: at + 7000,
  }
}

/** The conversation as read after `n` turns. @returns {any[]} */
const briefs = (/** @type {number} */ n) => [{
  id: 'scene-conversation', at: 0, resumed: false, saved: true, prompt: '', answer: '', earlier: false, session: SESSION,
  turns: Array.from({ length: n }, (_, i) => turn(i)),
}]

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'brief',
  title: 'The Brief',
  about: 'A worker\'s brief at 390 px, following its end: scroll up and add a turn to see "N new"; press it, or scroll to the end, to follow again. Tool calls with long paths and names stay inside the width.',
  size: [390, 560],
  css: `.pane { position: relative; width: min(100%, 390px); height: 520px; display: flex; flex-direction: column; border-radius: var(--main-radius); background: var(--panel); box-shadow: 0 0 0 1px var(--line); }
  .brief { flex: 1; min-height: 0; overflow: auto; padding: 0 var(--sp-m) var(--sp-xl); }`,
  html: () => '<div class="pane"><div class="brief"></div></div>',
  async wire(doc) {
    const { briefCss, briefHtml, briefNewCss, briefNewHtml, followExecutors, FOLLOWING, followHandlers, openTools, saidKeys, watchFollow } = await import('/lib/brief.js')
    const { loop } = await import('/lib/machine.js')
    const { markdownCss, markdownKept } = await import('/lib/markdown.js')
    const { morphPanel } = await import('/lib/view.js')
    doc.head.append(Object.assign(doc.createElement('style'), { textContent: `@layer tower.components {\n${briefCss}\n${briefNewCss}\n${markdownCss}\n}` }))
    const pane = /** @type {HTMLElement} */ (doc.querySelector('.pane'))
    const el = /** @type {HTMLElement} */ (doc.querySelector('.brief'))
    pane.insertAdjacentHTML('beforeend', briefNewHtml(0))
    const pill = /** @type {HTMLElement} */ (pane.querySelector('[data-brief-new]'))
    const follow = loop({ state: FOLLOWING, handlers: followHandlers, execute: followExecutors(el, () => pill) })
    watchFollow(el, follow.dispatch)
    let n = 3
    const draw = () => {
      const read = briefs(n)
      morphPanel(el, briefHtml({ briefs: read, agent: 'Claude Code', callsign: SESSION.callsign, said: markdownKept, promptBy: () => undefined, open: new Set(), openTools: openTools(el), scope: 'scene' }))
      follow.dispatch({ type: 'drawn', said: saidKeys(read) })
    }
    draw()
    pill.addEventListener('click', () => follow.dispatch({ type: 'jump' }))
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(undefined))))
    const state = () => ({ follow: follow.state().t, top: Math.round(el.scrollTop), max: el.scrollHeight - el.clientHeight, pill: pill.hidden ? null : pill.textContent, overflow: el.scrollWidth > el.clientWidth })
    return {
      /** Where the brief is read and what the button says: its state, the scroll, and whether anything is wider than the pane. */
      state,
      /** Checks the brief follows its end with the button hidden and nothing wider than the pane. */
      following: () => {
        const s = state()
        if (s.follow !== 'following' || s.max - s.top > 1 || s.pill !== null || s.overflow) fail('the brief should follow its end, the button hidden, nothing overflowing', s)
        return s
      },
      /** Checks the brief is read above its end, the button saying `n` new. */
      reading: (/** @type {number} */ n) => {
        const s = state()
        if (s.follow !== 'reading' || s.max - s.top < 48 || s.pill !== `${n} new ↓`) fail(`the brief should be read above its end, the button saying ${n} new`, s)
        return s
      },
      /** The centre of the "N new" button, in the frame's pixels. */
      pillAt: () => {
        const b = pill.getBoundingClientRect()
        return [Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2)]
      },
      /** Another turn arrives and is drawn: four messages, three tool calls. */
      add: async () => {
        n++
        draw()
        await frame()
      },
      /** Opens the last tool call, growing the brief outside a draw. */
      openLast: async () => {
        const last = /** @type {HTMLDetailsElement} */ ([...el.querySelectorAll('details.tool')].at(-1))
        last.open = true
        await frame()
      },
      /** Presses the "N new" button. */
      jump: async () => {
        pill.click()
        await frame()
      },
    }
  },
}
