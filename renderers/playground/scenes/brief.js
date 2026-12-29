/**
 * A worker's brief at a phone's width (`foldedBriefHtml`), following its end (`followHandlers`): one stream of runs, each
 * author's under its avatar, the worker's tool calls in a row folded to one line that says what failed, long paths and
 * commands kept inside the width, and words past ten lines folded to their start (`measureNewFolds`). Scrolled up, what
 * arrives is counted on the "N new" button; a press, or reaching the end, follows again. Opening a tool call at the end
 * keeps it in view. The session it resumed is folded at the top, drawn as its summary alone until opened: the scene
 * draws again on the fold's `toggle`, as a renderer does, so opening it draws its turns, the last one stopped on an error said
 * in words, and closing it lets them go. What the worker showed in a row is one box, a line each with its icon and
 * name: a button where a tap opens it (the files), its name alone where the renderer opens none (the address).
 */

import { fail } from '../checks.js'

const SESSION = { id: 'scene-session', callsign: 'ODIN-07', startedAt: Date.UTC(2026, 10, 2, 9) }
/** The session ODIN-07 ran as before it was resumed. */
const EARLIER = { id: 'scene-earlier', callsign: 'ODIN-07', startedAt: Date.UTC(2026, 10, 1, 15) }

const DEEP = 'src/services/billing/reconciliation/adapters/legacy-ledger/normalizeInvoiceLineItems.test.ts'

let calls = 0

/** Words long enough to fold past ten lines: the first prompt folds; the first answer, the worker's own, stays whole. */
const LONG = ['Fixed: the adapter rounds once, on the total.', '', ...Array.from({ length: 14 }, (_, i) => `- Line item ${i + 1} is now summed before it is rounded, so the ledger and the invoice agree.`)].join('\n')

/** A tool call step. @returns {any} */
const tool = (/** @type {string} */ name, /** @type {string} */ line, /** @type {number} */ at, outcome = 'ok', /** @type {string | undefined} */ arg = undefined) =>
  ({ t: 'tool', at, id: `call-${++calls}`, tool: name, line, ...(arg && { arg }), outcome, ms: 40 })

/** What a turn showed: a note or a page by turn, and an address on the second. @returns {any[]} */
const shown = (/** @type {number} */ n, /** @type {number} */ at) => [
  n % 2 ? { t: 'shown', at, kind: 'file', target: '/work/notes/ledger-rounding-investigation-with-a-long-name.md' } : { t: 'shown', at, kind: 'file', target: '/work/report/index.html', title: 'Reconciliation report' },
  ...(n === 1 ? [{ t: 'shown', at: at + 100, kind: 'url', target: 'http://127.0.0.1:5173/invoices' }] : []),
]

/** What began the third turn: a background task's end, drawn as a quiet line. */
const TASK = '<task-notification>\n<task-id>b3f1c2a9</task-id>\n<status>completed</status>\n<summary>Background command "Run the ledger suite" completed (exit code 0)</summary>\n</task-notification>'

/**
 * A turn of the fixture: a prompt, a message on the way, a run of calls, what it showed, and its answer; the third
 * begun by a background task's end. @returns {any}
 */
const turn = (/** @type {number} */ n, session = SESSION) => {
  const at = session.startedAt + 60_000 + n * 60_000
  return {
    startedAt: at,
    prompt: n === 0 ? `The reconciliation test fails on the legacy ledger. Find out why.\n\n${LONG}` : n === 2 ? TASK : `Next step ${n}: check the totals again.`,
    ...(n === 2 && session === SESSION && { origin: 'task' }),
    session: session.id,
    steps: [
      { t: 'text', at: at + 1000, text: 'Reading the ledger adapter first.' },
      tool('Read', DEEP, at + 2000),
      tool('Bash', 'Run the legacy ledger tests', at + 3000, n === 0 ? 'error' : 'ok', 'npx vitest run src/services/billing/reconciliation/adapters/legacy-ledger --reporter=verbose 2>&1 | head -40'),
      tool('mcp__plugin_example_tracker__search_issues_by_label_and_milestone', 'billing-rounding', at + 4000),
      { t: 'text', at: at + 5000, text: 'Found it: each line is rounded before summing.' },
      tool('Grep', 'Math.round', at + 6000),
      tool('Bash', 'tower show', at + 6400),
      ...shown(n, at + 6500),
      { t: 'text', at: at + 6800, text: 'Wrote it up beside you.' },
    ],
    answer: n === 0 ? LONG : 'Fixed: the adapter rounds once, on the total.',
    answeredAt: at + 7000,
  }
}

/** A turn that failed partway: no answer, and the error in its runtime's words. @returns {any} */
const failed = (/** @type {number} */ n, session = SESSION) => {
  const { answer: _, answeredAt: __, ...cut } = turn(n, session)
  return { ...cut, error: '{"error":{"type":"rate_limit_exceeded","message":"The model is rate limited: try again in a minute."}}' }
}

/** The conversations as read after `n` turns: the session's, then the earlier one's, with two. @returns {any[]} */
const briefs = (/** @type {number} */ n) => [{
  id: 'scene-conversation', at: 0, resumed: false, saved: true, prompt: '', answer: '', earlier: false, session: SESSION,
  turns: Array.from({ length: n }, (_, i) => turn(i)),
}, {
  id: 'scene-earlier-conversation', at: 0, resumed: false, saved: true, prompt: '', answer: '', earlier: false, session: EARLIER,
  turns: [turn(0, EARLIER), failed(1, EARLIER)],
}]

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'brief',
  title: 'The Brief',
  about: 'A worker\'s brief at 390 px as a stream, following its end: scroll up and add a turn to see "N new"; press it, or scroll to the end, to follow again. Tool calls fold to a line per run that says what failed; open, long paths and names stay inside the width. The first prompt folds past ten lines; the first answer, as long, stays whole, since the worker\'s own words never fold. What the worker showed in a row is one box, a button where it opens. The third turn begins on a background task\'s end, a quiet line that opens its text in place.',
  size: [390, 560],
  css: `.pane { position: relative; width: min(100%, 390px); height: 520px; display: flex; flex-direction: column; border-radius: var(--main-radius); background: var(--panel); box-shadow: 0 0 0 1px var(--line); }
  .brief { flex: 1; min-height: 0; overflow: auto; padding: 0 var(--sp-m) var(--sp-xl); }`,
  html: () => '<div class="pane"><div class="brief"></div></div>',
  async wire(doc) {
    const { briefCss, briefNewCss, briefNewHtml, expandedSaid, foldedBriefHtml, followExecutors, FOLLOWING, followHandlers, measureNewFolds, settleEntries, openFolds, openTools, saidKeys, watchFollow } = await import('/lib/brief.js')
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
    /** The folds open as last drawn: a fold's toggle draws again only when they changed. */
    let foldsDrawn = ''
    const draw = () => {
      const read = briefs(n)
      const open = openFolds(el)
      foldsDrawn = [...open].join(' ')
      morphPanel(el, foldedBriefHtml({ briefs: read, agent: 'Claude Code', callsign: SESSION.callsign, said: markdownKept, promptBy: () => undefined, open, expanded: expandedSaid(el), openTools: openTools(el), opens: (target) => target.startsWith('/'), scope: 'scene', now: SESSION.startedAt + 3_600_000 }))
      measureNewFolds(el)
      settleEntries(el)
      follow.dispatch({ type: 'drawn', said: saidKeys(read) })
    }
    el.addEventListener('toggle', (e) => {
      if (e.target instanceof HTMLDetailsElement && e.target.dataset.briefSession !== undefined && [...openFolds(el)].join(' ') !== foldsDrawn) draw()
    }, true)
    draw()
    const fold = () => /** @type {HTMLDetailsElement} */ (el.querySelector('[data-brief-session]'))
    /** The earlier session's fold: whether it is open, the turns drawn in it, and the elements in the whole brief. */
    const folded = () => ({ open: fold().open, turns: fold().querySelectorAll('[data-copy-said$=":prompt"]').length, elements: el.querySelectorAll('*').length })
    /** Waits for the fold's toggle, which fires a task after it is set, and the draw it starts. */
    const toggled = () => new Promise((r) => setTimeout(r, 0)).then(frame)
    pill.addEventListener('click', () => follow.dispatch({ type: 'jump' }))
    /** The target of the showing last tapped, as a renderer would display it. */
    let tapped = /** @type {string | undefined} */ (undefined)
    el.addEventListener('click', (e) => {
      const expand = /** @type {HTMLElement} */ (e.target).closest('[data-expand]')
      if (expand) return expand.setAttribute('aria-expanded', String(expand.getAttribute('aria-expanded') !== 'true'))
      const target = /** @type {HTMLElement} */ (e.target).closest('[data-brief-shown]')
      if (target instanceof HTMLElement) tapped = target.dataset.briefShown
    })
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
      /** Another turn arrives and is drawn: five messages, four tool calls and what it showed. */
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
      /** Checks the earlier session's fold is closed and holds no turns. */
      closed: () => {
        const f = folded()
        if (f.open || f.turns) fail('the earlier session should be folded, drawn as its summary alone', f)
        return f
      },
      /** Opens the earlier session's fold and checks its two turns are drawn. */
      openFold: async () => {
        fold().open = true
        await toggled()
        const f = folded()
        if (!f.open || f.turns !== 2) fail('the opened fold should hold the earlier session\'s two turns', f)
        return f
      },
      /** Closes the earlier session's fold and checks its turns are let go. */
      closeFold: async () => {
        fold().open = false
        await toggled()
        const f = folded()
        if (f.open || f.turns) fail('the closed fold should let its turns go', f)
        return f
      },
      /**
       * The showings drawn, in reading order: each one's name, whether a tap opens it, and what precedes it. Taps the
       * first that opens and says the target the scene was handed.
       */
      shown: async () => {
        const chips = [...el.querySelectorAll('.shown-step')].map((c) => ({ name: c.querySelector('.name')?.textContent, opens: c.tagName === 'BUTTON', after: c.previousElementSibling?.className }))
        const first = /** @type {HTMLElement | null} */ (el.querySelector('button.shown-step'))
        first?.click()
        await frame()
        if (!chips.length || tapped !== first?.dataset.briefShown) fail('the showings should be drawn, the first that opens handing its target', { chips, tapped })
        return { chips, tapped }
      },
      /** Presses the "N new" button. */
      jump: async () => {
        pill.click()
        await frame()
      },
    }
  },
}
