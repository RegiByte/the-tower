/**
 * A coordinator's long brief, 300 turns, following its end as turns arrive. The browser lays out and styles only the
 * entries in view (`content-visibility` in `briefCss`): a turn arriving costs what the latest entries cost, and each draw
 * counts the lines of only the words it brought (`measureNewFolds`). Every entry stays in the document, so text in a
 * turn far above is found by a search and copied with a selection, and a prompt folded at the top keeps its "Show all
 * · N lines" through every redraw.
 */

import { fail } from '../checks.js'

const SESSION = { id: 'scene-long-session', callsign: 'RIGEL-68', startedAt: Date.UTC(2026, 11, 1, 8) }

/** How many turns the brief opens with. */
const TURNS = 300

/** Words others said that fold past ten lines: every tenth prompt. */
const LONG_PROMPT = (/** @type {number} */ n) => [`Turn ${n}: take the next lane and report back.`, '', ...Array.from({ length: 14 }, (_, i) => `- Point ${i + 1} of the brief for turn ${n}.`)].join('\n')

/** A turn: a prompt, a Read and a forty-line answer, as a working session writes them. @returns {any} */
const turn = (/** @type {number} */ n) => {
  const at = SESSION.startedAt + n * 120_000
  return {
    startedAt: at,
    prompt: n % 10 ? `Turn ${n}: look at the next part and say what you found.` : LONG_PROMPT(n),
    session: SESSION.id,
    steps: [
      { t: 'text', at: at + 1000, text: `Reading part ${n}.` },
      { t: 'tool', at: at + 2000, id: `long-call-${n}`, tool: 'Read', line: `src/part-${n}.ts`, outcome: 'ok', ms: 30 },
    ],
    answer: [`Part ${n} reads cleanly${n === 3 ? ' (marker-three-far-above)' : ''}.`, '', ...Array.from({ length: 40 }, (_, i) => `- line ${i + 1} of the answer to turn ${n}`)].join('\n'),
    answeredAt: at + 60_000,
  }
}

/** The conversation as read after `n` turns. @returns {any[]} */
const briefs = (/** @type {number} */ n) => [{
  id: 'scene-long-conversation', at: 0, resumed: false, saved: true, prompt: '', answer: '', earlier: false, session: SESSION,
  turns: Array.from({ length: n }, (_, i) => turn(i)),
}]

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'brief-long',
  title: 'A long Brief',
  about: 'A coordinator\'s brief of 300 turns, following its end. Add turns: only the entries in view are laid out, and each draw measures only the words it brought. Search for "marker-three-far-above" or select all to copy: every turn stays in the document.',
  size: [600, 560],
  css: `.pane { position: relative; width: min(100%, 600px); height: 520px; display: flex; flex-direction: column; border-radius: var(--main-radius); background: var(--panel); box-shadow: 0 0 0 1px var(--line); }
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
    pill.addEventListener('click', () => follow.dispatch({ type: 'jump' }))
    let n = TURNS
    /** How many words the last draw counted the lines of. */
    let counted = 0
    const draw = () => {
      const read = briefs(n)
      morphPanel(el, foldedBriefHtml({ briefs: read, agent: 'Claude Code', callsign: SESSION.callsign, said: markdownKept, promptBy: () => undefined, open: openFolds(el), expanded: expandedSaid(el), openTools: openTools(el), scope: 'scene-long', now: SESSION.startedAt + (n + 1) * 120_000 }))
      const before = new Map([...el.querySelectorAll('.said[data-fold]')].map((s) => [s, /** @type {HTMLElement} */ (s).dataset.measured]))
      measureNewFolds(el)
      settleEntries(el)
      counted = [...before].filter(([s, was]) => /** @type {HTMLElement} */ (s).dataset.measured !== was).length
      follow.dispatch({ type: 'drawn', said: saidKeys(read) })
    }
    draw()
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(undefined))))
    const entries = () => [...el.querySelectorAll('.brief-conv > *')]
    /** The entries whose contents the browser renders: those in view and the latest, the rest skipped until they come into view. */
    const rendered = () => entries().filter((e) => !e.firstElementChild || e.firstElementChild.checkVisibility({ contentVisibilityAuto: true })).length
    const state = () => ({ follow: follow.state().t, top: Math.round(el.scrollTop), max: el.scrollHeight - el.clientHeight, entries: entries().length, rendered: rendered(), counted })
    return {
      state,
      /** Checks the brief follows its end, only a few of its entries rendered once those drawn have settled (`settleEntries`). */
      following: async () => {
        await frame()
        await frame()
        const s = state()
        if (s.follow !== 'following' || s.max - s.top > 1) fail('the long brief should follow its end', s)
        if (s.rendered > 40 || s.rendered < 2) fail('only the entries in view and the latest should be rendered', s)
        return s
      },
      /** Another turn arrives and is drawn: checks it counted the lines of no words but its own prompt's, at most. */
      add: async () => {
        n++
        draw()
        await frame()
        const s = state()
        if (s.counted > 1) fail('a draw should count the lines of only the words it brought', s)
        return s
      },
      /** Checks text in a turn far above is found by a search and copied with the whole brief selected. */
      findAndCopy: () => {
        const found = /** @type {any} */ (doc.defaultView).find('marker-three-far-above', false, false, true)
        const selection = /** @type {Selection} */ (doc.getSelection())
        selection.selectAllChildren(el)
        const copied = selection.toString()
        selection.removeAllRanges()
        const result = { found, copiesFarAbove: copied.includes('marker-three-far-above'), copiesLatest: copied.includes(`answer to turn ${n - 1}`) }
        if (!result.found || !result.copiesFarAbove || !result.copiesLatest) fail('every turn should be found and copied, the ones out of view too', result)
        return result
      },
      /** Scrolls to the top and checks the first prompt is folded, its "Show all" saying its lines after the draws since. */
      topFolded: async () => {
        el.scrollTop = 0
        await frame()
        const first = /** @type {HTMLElement} */ (el.querySelector('.said[data-fold]'))
        const lines = first.querySelector('[data-lines]')?.textContent
        const result = { long: first.hasAttribute('data-long'), lines }
        if (!result.long || !Number(lines)) fail('the first long prompt should stay folded with its count of lines', result)
        return result
      },
      /** Scrolls up from the end in steps and checks the entry in the middle of the view moves only as far as the scroll. */
      steadyUp: async () => {
        el.scrollTop = el.scrollHeight
        await frame()
        const jumps = []
        for (let i = 0; i < 10; i++) {
          const box = el.getBoundingClientRect()
          const mid = box.top + box.height / 2
          const entry = /** @type {HTMLElement} */ (entries().find((e) => e.getBoundingClientRect().top <= mid && e.getBoundingClientRect().bottom > mid))
          const was = entry.getBoundingClientRect().top
          const top = el.scrollTop
          el.scrollTop = top - 250
          await frame()
          jumps.push(Math.round(entry.getBoundingClientRect().top - was - (top - el.scrollTop)))
        }
        if (jumps.some((j) => Math.abs(j) > 1)) fail('scrolling up should not move what is read by more than the scroll', { jumps })
        return { jumps }
      },
      /** Draws the brief anew while it is hidden, shows it, and checks no entry was settled at a size it never had. */
      hiddenDraw: async () => {
        el.style.display = 'none'
        el.replaceChildren()
        n++
        draw()
        await frame()
        await frame()
        const settledHidden = el.querySelectorAll('[data-settled]').length
        el.style.display = ''
        await frame()
        const result = { settledHidden, height: el.scrollHeight }
        if (settledHidden || result.height < 100_000) fail('entries drawn while hidden should stay unsettled, the brief its full height once shown', result)
        draw()
        await frame()
        await frame()
        return result
      },
      /** Presses the "N new" button. */
      jump: async () => {
        pill.click()
        await frame()
      },
    }
  },
}
