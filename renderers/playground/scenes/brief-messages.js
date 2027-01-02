/**
 * A coordinator's brief with its messages (`foldedBriefHtml` given `messages`), at a phone's width, under its bar: the
 * Everything / Messages choice (`briefShowHtml`), the participants under Messages (`briefWithHtml`, four and "N more"),
 * and the count of messages it hasn't answered (`briefUnansweredHtml`). Under Everything, a message it only acknowledged
 * folds to one line that opens in place as a whole row, its ✓ or reactions kept; a message it sent says to whom or
 * where, a long channel name wrapping; a received one it hasn't answered says for how long. A long name is cut with
 * "…", whole in its tip.
 */

import { fail } from '../checks.js'

const COORD = { id: 'scene-coord', callsign: 'LESTRADE-98', startedAt: Date.UTC(2026, 10, 2, 9) }
const T = COORD.startedAt
const min = (/** @type {number} */ n) => T + n * 60_000
const ME = { w: COORD.id, name: COORD.callsign }
const USER = { w: 'user', name: 'Ada' }
const peer = (/** @type {string} */ name) => ({ w: `key-${name}`, name })
const [GAUSS, MIKE, ODIN, REEF, TESLA, HOLMES] = ['GAUSS-27', 'MIKE-71', 'ODIN-07', 'REEF-24', 'TESLA-33', 'HIERONYMUS-ARCHIMEDES-12'].map(peer)
const CHANNEL = 'home:releases'

let calls = 0

/** A tool call step. @returns {any} */
const tool = (/** @type {string} */ line, /** @type {number} */ at) => ({ t: 'tool', at, id: `call-${++calls}`, tool: 'Bash', line, outcome: 'ok', ms: 400, endedAt: at + 400 })

/**
 * A message as messaging's activity read gives it. `cleared`, when the side it reached cleared it.
 * @returns {any}
 */
const message = (/** @type {number} */ n, /** @type {{ w: string, name: string }} */ author, /** @type {number} */ at, /** @type {string} */ text, /** @type {any} */ more = {}) => {
  const to = more.to ?? ME
  return {
    n, t: more.re ? 'reply' : 'message', ...(more.re && { re: more.re }), w: author.w, by: author.w === ME.w ? COORD.id : `s-${author.w}`, author,
    at: new Date(at).toISOString(), root: more.root ?? n, home: more.home ?? `inbox:${to.w}`, text,
    ...(more.home ? {} : { addressed: [to] }),
    reached: [{ ...to, reasons: more.reasons ?? [more.re ? 'reply' : more.home ? 'to' : 'inbox'], ...(more.cleared !== undefined && { clearedAt: more.cleared }) }],
    threadSize: more.threadSize ?? 1, reactions: more.reactions ?? [], labels: (more.labels ?? []).map((/** @type {string} */ word) => ({ word })),
  }
}

/** The coordinator's messages: acknowledged, answered, sent, still waiting, and one in a channel with a long name. */
const MESSAGES = [
  message(101, MIKE, min(2), 'Fold cache lane is green and the PR is up for review.\n\nThe bench shows the fold reads once per restart.', { cleared: min(3), reactions: [{ emoji: '👍', by: [ME] }] }),
  message(102, ME, min(4), 'Take the review of the fold cache PR, and check the bench before you start.', { to: GAUSS, cleared: min(5), threadSize: 3, root: 102 }),
  message(103, GAUSS, min(9), 'On it. The bench reproduces here, about 0.3 ms a read.', { re: 102, root: 102, threadSize: 3, cleared: min(10) }),
  message(104, ME, min(11), 'Thanks: land it once the notes are resolved.', { re: 103, root: 102, threadSize: 3, to: GAUSS }),
  message(105, TESLA, min(14), 'Contrast pairs added for muted on selected-fill.', { cleared: min(15), labels: ['done'] }),
  message(106, USER, min(18), 'Land the fold cache PR when it is green, then release.', { cleared: min(19) }),
  message(107, ME, min(22), 'v1.90 is out: the fold cache and the contrast pairs.', { home: CHANNEL, to: REEF, cleared: min(25) }),
  message(108, ODIN, min(40), 'Question on the API minor: does the stream PR take 2.174 or the next free one?'),
  message(109, HOLMES, min(48), 'The phone sheet for the crew tree overflows at 320 px; shots attached in the thread.'),
  message(110, REEF, min(50), 'Release notes read well.', { cleared: min(51), reactions: [{ emoji: '🎉', by: [ME, USER] }] }),
]

/** The coordinator's one conversation: its turns, the calls that sent its messages among them. @returns {any[]} */
const briefs = () => [{
  id: 'scene-coord-conversation', at: 0, resumed: false, saved: true, prompt: '', answer: '', earlier: false, session: COORD,
  turns: [
    { startedAt: min(1), prompt: 'Coordinate the fold cache lane and release it.', session: COORD.id, answer: 'Asked GAUSS-27 to review the fold cache PR.', answeredAt: min(6),
      steps: [tool('tower m react m101 👍', min(3) - 200), tool(`tower m send @GAUSS-27 'Take the review of the fold cache PR, and check the bench before you start.'`, min(4) - 200)] },
    { startedAt: min(9) + 500, prompt: 'GAUSS-27 answered: go on.', session: COORD.id, answer: 'GAUSS-27 is reviewing; it lands once the notes are resolved.', answeredAt: min(12),
      steps: [tool(`tower m reply m103 'Thanks: land it once the notes are resolved.'`, min(11) - 200)] },
    { startedAt: min(18) + 500, prompt: 'Release it.', session: COORD.id, answer: 'Released v1.90 and said so in releases.', answeredAt: min(26),
      steps: [tool('npm run check', min(20)), tool(`tower m post '#releases-and-the-coordination-of-every-floor' 'v1.90 is out: the fold cache and the contrast pairs.'`, min(22) - 200)] },
  ],
}]

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'brief-messages',
  title: 'The Brief: messages',
  about: 'A coordinator\'s brief with its messages at 390 px. Everything: what it only acknowledged folds to one line, which opens in place as a whole row; what it sent says to whom or where; what waits on it says for how long. Messages: only its messages, its participants four and "N more", each drawing only its own. The bar counts what is not answered and goes to the next.',
  size: [390, 600],
  css: `.pane { width: min(100%, 390px); height: 560px; display: flex; flex-direction: column; border-radius: var(--main-radius); background: var(--panel); box-shadow: 0 0 0 1px var(--line); }
  .brief-bar { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2xs) var(--sp-m); padding: var(--sp-2xs) var(--sp-m); border-bottom: 1px solid var(--line); }
  .brief-talk { display: contents; }
  .brief-waits { margin-left: auto; }
  .brief-with { order: 1; flex: 1 0 100%; }
  .brief { flex: 1; min-height: 0; overflow: auto; padding: 0 var(--sp-m) var(--sp-xl); }`,
  html: () => '<div class="pane"><div class="brief-bar"><div class="brief-talk"></div><span class="brief-waits"></span></div><div class="brief"></div></div>',
  async wire(doc) {
    const { briefCss, briefShowHtml, briefTalk, briefUnansweredHtml, briefWithHtml, expandedSaid, foldedBriefHtml, measureNewFolds, settleEntries, openTools } = await import('/lib/brief.js')
    const { markdownCss, markdownKept } = await import('/lib/markdown.js')
    const { morphPanel } = await import('/lib/view.js')
    await import('/lib-ui/choice.js')
    await customElements.whenDefined('tower-choice')
    doc.head.append(Object.assign(doc.createElement('style'), { textContent: `@layer tower.components {\n${briefCss}\n${markdownCss}\n}` }))
    const el = /** @type {HTMLElement} */ (doc.querySelector('.brief'))
    const talk = /** @type {HTMLElement} */ (doc.querySelector('.brief-talk'))
    const waits = /** @type {HTMLElement} */ (doc.querySelector('.brief-waits'))
    const bar = /** @type {HTMLElement} */ (doc.querySelector('.brief-bar'))
    const messages = { worker: ME.w, messages: MESSAGES, names: { [CHANNEL]: '#releases-and-the-coordination-of-every-floor', [`inbox:${ME.w}`]: `@${ME.name}` } }
    /** @type {'everything' | 'messages'} */
    let show = 'everything'
    /** @type {string | undefined} */
    let withParty
    let withAll = false
    const d = { agent: 'Claude Code', callsign: COORD.callsign }
    const draw = () => {
      /** @type {any} */
      const view = { briefs: briefs(), ...d, said: markdownKept, promptBy: () => undefined, open: new Set(), expanded: expandedSaid(el), openTools: openTools(el), scope: 'scene', now: min(60), messages, show, with: withParty, messagesHref: (/** @type {string[]} */ args) => `#${args.join('/')}` }
      morphPanel(el, foldedBriefHtml(view))
      measureNewFolds(el)
      settleEntries(el)
      const said = briefTalk(view)
      morphPanel(talk, `${briefShowHtml(show)}${show === 'messages' ? briefWithHtml(said.participants, withParty, withAll, () => '', d) : ''}`)
      morphPanel(waits, briefUnansweredHtml(said.unanswered))
    }
    doc.addEventListener('click', (e) => {
      const target = /** @type {HTMLElement} */ (e.target)
      if (target.closest('a[href^="#"]')) e.preventDefault()
      const party = target.closest('[data-brief-with]')
      if (party instanceof HTMLElement) return void ((withParty = withParty === party.dataset.briefWith ? undefined : party.dataset.briefWith), draw())
      if (target.closest('[data-brief-with-more]')) return void ((withAll = !withAll), draw())
      const expand = target.closest('[data-expand]')
      if (expand) expand.setAttribute('aria-expanded', String(expand.getAttribute('aria-expanded') !== 'true'))
    })
    doc.addEventListener('valuechange', (e) => {
      const value = /** @type {CustomEvent<{ value: string | null }>} */ (e).detail.value
      if (value && /** @type {Element} */ (e.target).matches('tower-choice[data-brief-show]')) (show = /** @type {any} */ (value)), (withParty = undefined), draw()
    })
    draw()
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(undefined))))
    const acked = () => /** @type {HTMLDetailsElement[]} */ ([...el.querySelectorAll('details.acked')])
    /** What the scene draws: its rows, the lines folded, the rows waiting, the bar's words, and whether anything is wider than the pane. */
    const state = () => ({
      show,
      rows: el.querySelectorAll('article.run').length,
      acked: acked().length,
      waiting: el.querySelectorAll('[data-waiting]').length,
      bar: talk.textContent?.replace(/\s+/g, ' ').trim(),
      unanswered: waits.textContent?.trim(),
      overflow: el.scrollWidth > el.clientWidth || bar.scrollWidth > bar.clientWidth + 1,
    })
    return {
      state,
      /** Checks Everything: four messages it only acknowledged on a line each, two waiting, and the bar counting them. */
      everything: () => {
        const s = state()
        if (s.show !== 'everything' || s.acked !== 4 || s.waiting !== 2 || s.unanswered !== '2 not answered' || s.overflow) fail('Everything should fold four acknowledged messages and count two not answered, nothing overflowing', s)
        return s
      },
      /** Opens the first folded line and checks it draws as a whole row: its head with the name, where and ✓, its words under it, the avatar beside the head. */
      openAcked: async () => {
        const first = acked()[0]
        first.open = true
        await frame()
        const head = /** @type {HTMLElement} */ (first.querySelector('summary > .meta'))
        const words = /** @type {HTMLElement} */ (first.querySelector('.a-body .words'))
        const av = /** @type {HTMLElement} */ (first.querySelector('summary .av'))
        const got = { head: head?.offsetParent !== null, marks: !!head?.querySelector('.cleared, .label') || !!first.querySelector('.a-body .fate .react'), gap: Math.round(words.getBoundingClientRect().top - head.getBoundingClientRect().bottom), avTop: Math.round(av.getBoundingClientRect().top - head.getBoundingClientRect().top), dx: Math.round(words.getBoundingClientRect().left - /** @type {HTMLElement} */ (el.querySelector("article.run .run-body")).getBoundingClientRect().left) }
        if (!got.head || !got.marks || got.gap > 8 || Math.abs(got.avTop) > 6 || got.dx !== 0) fail('an opened acknowledged message should draw as a whole row, its words right under its head, in line with other rows', got)
        return got
      },
      /** Chooses Messages, or Everything. */
      choose: async (/** @type {'everything' | 'messages'} */ value) => {
        show = value
        withParty = undefined
        draw()
        await frame()
        return state()
      },
      /** Checks Messages: the participants four and "N more", the long name cut inside the bar. */
      messages: () => {
        const s = state()
        const names = [...talk.querySelectorAll('.with .who')].map((w) => /** @type {HTMLElement} */ (w))
        const cut = names.some((w) => w.scrollWidth > w.clientWidth && w.dataset.tip)
        if (s.show !== 'messages' || !/\d more/.test(s.bar ?? '') || !cut || s.overflow) fail('Messages should name four participants and "N more", the long name cut with its tip', { ...s, cut })
        return s
      },
      /** Presses "N more", or "Fewer". */
      more: async () => {
        /** @type {HTMLElement} */ (talk.querySelector('[data-brief-with-more]')).click()
        await frame()
        return state()
      },
    }
  },
}
