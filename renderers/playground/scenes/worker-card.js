import { fail } from '../checks.js'

/**
 * `<tower-worker-card>` over a message as Messages draws one: its author's name and a mention in its text, each a
 * `<tower-worker-card-trigger>` naming a worker on a fixture board read from an in-memory tower. ODIN-07 waits on a
 * permission to run a command, so its card holds the form that answers it, its title its first prompt's and its colour a named one; HUGIN-02 works, hired by ODIN-07 to review
 * its work, its role and whose work it reviews badges extensions gave it, and the title ODIN-07 set it and a free colour; TYR-12 went home, and the board holds it no
 * more, but its floor's archive does, which the card reads; LOKI-03 is in neither, its logs deleted. Focus resting on a
 * name opens the card after its delay, Escape closes it with focus left on the name; Allow sends `ask/answer` for the
 * call the board names; an action fires `act` and closes the card. The name buttons sit where `POINTS` says.
 */

/** Where the names sit, for a driver's pointer. @type {Record<'author' | 'mention', [number, number]>} */
export const POINTS = { author: [101, 37], mention: [213, 57] }

/** @param {string} id @param {string} callsign @param {any} rest @returns {any} */
const cardOf = (id, callsign, rest) => ({
  id,
  callsign,
  onDuty: true,
  runtime: 'claude',
  project: 'the-tower',
  cwd: `/work/the-tower/.worktrees/${callsign.toLowerCase()}`,
  lineage: [{ id: `key-${callsign.toLowerCase()}` }],
  worktree: { name: callsign.toLowerCase(), branch: `tower/${callsign.toLowerCase()}` },
  resources: [],
  shown: [],
  enteredAt: 0,
  startedAt: 0,
  ...rest,
})

const ODIN = cardOf('s-odin', 'ODIN-07', {
  status: 'needs_input',
  attention: 'needs',
  tool: 'Bash',
  model: 'claude-opus-4-7',
  effort: 'high',
  context: 34,
  hiredBy: { callsign: 'MARSHAL-89', project: 'the-tower' },
  conversations: [{ prompt: 'Run the checks before pushing.' }],
  opening: 'Run the checks before pushing.',
})
const HUGIN = cardOf('s-hugin', 'HUGIN-02', {
  status: 'working',
  attention: 'working',
  tool: 'Edit src/lib-ui/look.css',
  runtime: 'codex',
  model: 'gpt-5.5',
  effort: 'medium',
  context: 61,
  hiredBy: { callsign: 'ODIN-07', project: 'the-tower' },
  conversations: [{ prompt: 'Give the card its look.' }],
})

/** A worker that went home: off duty, its floor's archive holding it, resumed once, so its key is its first session. */
const TYR = cardOf('s-tyr-2', 'TYR-12', {
  onDuty: false,
  status: 'done',
  attention: 'quiet',
  lineage: [{ id: 'key-tyr-12' }, { id: 's-tyr-2' }],
  hiredBy: { callsign: 'ODIN-07', project: 'the-tower' },
  enteredAt: Date.UTC(2026, 11, 20, 17, 42),
  conversations: [{ prompt: 'Draw the went-home card.' }],
})
/** Its first life, which the resume carried on. */
const TYR_FIRST = { ...TYR, id: 'key-tyr-12', lineage: [{ id: 'key-tyr-12' }], continuedBy: { id: TYR.id }, startedAt: -1 }

const WAIT = {
  id: ODIN.id,
  key: `${ODIN.id}@1`,
  reason: 'asks',
  since: 1,
  ask: 'permission',
  call: 'call-1',
  asked: { t: 'permission', tool: 'Bash', touches: { t: 'command', value: 'npm run check' }, description: 'Run every check CI runs' },
}

/** What extensions give each worker, as folds add them: a role, whose work a reviewer reviews, a title and a colour. */
const ADDS = {
  [`card:${ODIN.id}`]: { badges: [{ label: 'worker', tone: 'quiet', hint: 'Its role', cap: 'roles' }], hue: { hue: 'violet', look: 'title', cap: 'colors' } },
  [`card:${HUGIN.id}`]: {
    title: { text: 'Worker card look', by: ODIN.id, cap: 'titles' },
    hue: { hue: '#ffd700', look: 'title', cap: 'colors' },
    badges: [
      { label: 'reviewer', tone: 'quiet', hint: 'Its role', cap: 'roles' },
      { label: 'reviews ODIN-07', tone: 'quiet', hint: 'reviews the work of ODIN-07, on its review thread', cap: 'reviews' },
    ],
  },
}

const BOARD = { floors: [{ id: 'the-tower', name: 'the-tower', hub: '/work/the-tower', context: { budget: 40 }, cards: [ODIN, HUGIN], archived: 2 }], archiveAt: 1, runtimes: { claude: { label: 'Claude Code' }, codex: { label: 'Codex' } }, waiting: [WAIT], finished: [], dismissed: [], asks: [], limits: [], keys: {}, adds: ADDS, themes: {}, offeredThemes: {}, openWith: {}, extensions: [] }

/** A tower kept in memory, as far as the card reads it: the board, and the calls it makes, recorded. */
const memoryTower = () => {
  /** @type {{ verb: string, body: any }[]} */
  const sent = []
  /** @type {Set<(board: any) => void>} */
  const subscribers = new Set()
  let board = /** @type {any} */ (BOARD)
  return {
    framed: false,
    sent,
    subscribe: (/** @type {(board: any) => void} */ fn) => (subscribers.add(fn), fn(board), () => subscribers.delete(fn)),
    /** A new board, as the tower sends one. */
    push: (/** @type {any} */ next) => ((board = next), subscribers.forEach((fn) => fn(board))),
    call: async (/** @type {string} */ verb, /** @type {any} */ body) => (sent.push({ verb, body }), { t: 'ok' }),
    /** The floor's archive, as `GET /archive/<project>` answers: its past workers, the newest first. */
    archive: async (/** @type {string} */ project) => (sent.push({ verb: 'archive', body: project }), project === 'the-tower' ? [TYR, TYR_FIRST] : fail(`the card read the archive of ${project}`, null)),
    toolCall: async () => fail('the card read a tool call, though the permission writes nothing', null),
  }
}

const name = (/** @type {any} */ card, /** @type {string} */ cls, /** @type {string} */ text) =>
  `<tower-worker-card-trigger for="who" payload="${card.lineage[0].id}"><button type="button" class="${cls}" data-owned="attributes">${text}</button></tower-worker-card-trigger>`

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'worker-card',
  title: '<tower-worker-card>',
  about: 'Rest the pointer or the focus on a name: the card says who the worker is and what it is on, answers the permission it waits on, and offers Open and Message. Press its callsign to copy it.',
  size: [460, 460],
  css: `#view { padding: 16px; }
  #view .msg { display: grid; grid-template-columns: 36px minmax(0, 1fr); column-gap: var(--sp-m); }
  #view .rings { display: flex; justify-content: space-between; margin-top: var(--sp-xl); }
  #view .rings div { display: grid; justify-items: center; gap: var(--sp-s); }
  #view .who { padding: 0; border: 0; background: none; color: var(--ink); font: 700 var(--fs-l)/1.3 var(--ui); cursor: pointer; }
  #view .mention { padding: 0; border: 0; background: none; color: var(--accent); font: inherit; font-weight: 600; cursor: pointer; }
  #view :is(.gone, .lost) { padding: 0; border: 0; background: none; color: var(--ink); font: 700 var(--fs-l)/1.3 var(--ui); cursor: pointer; }
  #view .msg + .msg { margin-top: var(--sp-l); }
  #view :is(.who, .mention, .gone, .lost)[data-open] { text-decoration: underline; }
  #view p { margin: 2px 0 0; }`,
  html: () => `<div id="view"><div class="msg"><span class="worker-face ring" style="--ctx:34"></span><div>${name(ODIN, 'who', 'ODIN-07')}<p>Ready to push once ${name(HUGIN, 'mention', '@HUGIN-02')} lands the look.</p></div></div>
<div class="msg"><span class="worker-face"></span><div>${name(TYR_FIRST, 'gone', 'TYR-12')}<p>Done here.</p></div></div>
<div class="msg"><span class="worker-face"></span><div>${name({ lineage: [{ id: 'key-loki-03' }] }, 'lost', 'LOKI-03')}<p>Long ago.</p></div></div>
<div class="rings">
  <div><span class="worker-face"></span>Off duty</div>
  <div><span class="worker-face ring" style="--ctx:24"></span>Under</div>
  <div><span class="worker-face ring" style="--ctx:40"></span>At 40%</div>
  <div><span class="worker-face ring over" style="--ctx:61;--budget:40"></span>Over</div>
  <div><span class="worker-face ring" style="--ctx:61"></span>No budget</div>
</div></div>
<tower-worker-card id="who" acts="open message" data-owned="children"></tower-worker-card>`,
  async wire(doc, win) {
    const tower = memoryTower()
    Object.assign(win, { tower })
    await import('/lib-ui/worker-card.js')
    await customElements.whenDefined('tower-worker-card')
    const card = /** @type {HTMLElement & { worker?: string }} */ (doc.getElementById('who'))
    /** @type {{ value: boolean, reason: string }[]} */
    const changes = []
    /** @type {{ act: string, worker: string, card: any }[]} */
    const acts = []
    /** How many acts the last check saw. */
    let acted = 0
    const errors = /** @type {string[]} */ ([])
    win.addEventListener('error', (e) => errors.push(String(e.message)))
    card.addEventListener('openchange', (e) => changes.push(/** @type {CustomEvent} */ (e).detail))
    card.addEventListener('act', (e) => acts.push(/** @type {CustomEvent} */ (e).detail))
    const content = () => /** @type {HTMLElement} */ (card.querySelector('[data-slot="hover-card-content"]'))
    const shown = () => content().getClientRects().length > 0
    const button = (/** @type {'author' | 'mention' | 'gone' | 'lost'} */ which) => /** @type {HTMLButtonElement} */ (doc.querySelector(which === 'author' ? '.who' : `.${which}`))
    return {
      /** Puts the focus on a name, as Tab would: the card takes it for the keyboard's once a key was pressed. */
      focusName: (/** @type {'author' | 'mention' | 'gone' | 'lost'} */ which) => (button(which).focus({ focusVisible: true }), doc.activeElement === button(which)),
      /** The card is open on `callsign`, opened for `reason`, and says it waits on a permission when `asks` says so. */
      opened: (/** @type {string} */ callsign, /** @type {string} */ reason, /** @type {boolean} */ asks) => {
        const said = card.querySelector('.wc-call')?.textContent
        const form = !!card.querySelector('.answer-form [data-answer="allow"]')
        if (!shown() || said !== callsign || changes.at(-1)?.reason !== reason || form !== asks) fail(`the card should be open on ${callsign}`, { shown: shown(), said, changes, form })
        return said
      },
      /** The open card leads with its worker's title, `title`, over its callsign, or with its callsign when `title` is null. */
      titled: (/** @type {string | null} */ title) => {
        const said = card.querySelector('.wc-title')?.textContent ?? null
        const stepped = card.querySelector('.wc-head')?.classList.contains('titled') ?? false
        if (said !== title || stepped !== (title !== null)) fail(`the card should lead with ${title ?? 'its callsign'}`, { said, stepped })
        return said
      },
      /** The open card says the badges extensions gave its worker, `badges`, and who hired it, `pair`. */
      relations: (/** @type {string[]} */ badges, /** @type {string} */ pair) => {
        const said = [...card.querySelectorAll('.wc-about .badge')].map((b) => b.textContent)
        const hired = card.querySelector('.wc-pair')?.textContent
        if (said.join('|') !== badges.join('|') || hired !== pair) fail('the card should say its worker\'s badges and who hired it', { said, hired })
        return { said, hired }
      },
      /** The open card says what its worker runs, `runs` (`Codex · gpt-5.5 · medium`), after its runtime's mark. */
      runs: (/** @type {string} */ runs) => {
        const line = card.querySelector('.wc-runtime')
        const said = line?.textContent
        if (said !== runs || !line?.querySelector('svg.icon')) fail('the card should say what its worker runs', { said, mark: !!line?.querySelector('svg.icon') })
        return said
      },
      /**
       * The card is open on a worker that went home, read from its floor's archive once: it says so and when, holds no
       * form, nor the last worker's, and offers Open alone.
       */
      wentHome: (/** @type {string} */ callsign) => {
        const said = card.querySelector('.wc-call')?.textContent
        const state = card.querySelector('.wc-state')?.textContent
        const ended = card.querySelector('.wc-ended')?.textContent
        const offered = [...card.querySelectorAll('[data-wc-act]')].map((b) => b.textContent)
        const reads = tower.sent.filter((s) => s.verb === 'archive').length
        if (!shown() || said !== callsign || state !== 'went home' || !ended?.startsWith('Left ') || offered.join('|') !== 'Open' || reads !== 1 || card.querySelector('.answer-form, [data-answer]')) {
          fail(`the card should say ${callsign} went home and offer Open alone`, { shown: shown(), said, state, ended, offered, reads })
        }
        return { said, state, ended, offered }
      },
      /** The card is open on a worker neither the board nor its archive holds: it says its conversation is gone, and offers nothing. */
      stray: () => {
        const none = card.querySelector('.wc-none')?.textContent
        if (!shown() || none !== 'This worker’s conversation is no longer kept.' || card.querySelector('.answer-form, [data-answer], [data-wc-act]')) fail('the card on a worker kept nowhere should say so and offer nothing', { shown: shown(), none, html: card.querySelector('.wc-about')?.innerHTML })
        return none
      },
      /** The card is closed, focus left on the name. */
      closed: (/** @type {'author' | 'mention'} */ which, /** @type {string} */ reason) => {
        if (shown() || changes.at(-1)?.reason !== reason) fail(`the card should have closed by ${reason}`, { shown: shown(), changes })
        if (doc.activeElement !== button(which)) fail('focus should be back on the name', { active: doc.activeElement?.outerHTML })
        return reason
      },
      /** Whether the focus is inside the card. */
      inside: () => (card.contains(doc.activeElement) ? doc.activeElement?.textContent : fail('Tab should move into the open card', { active: doc.activeElement?.outerHTML })),
      /** Presses a button in the card. */
      press: (/** @type {string} */ selector) => /** @type {HTMLElement} */ (card.querySelector(selector)).click(),
      /** Allow pressed: `ask/answer` sent once, for the call the board names. */
      answered: () => {
        const answers = tower.sent.filter((s) => s.verb === 'ask/answer')
        const [one] = answers
        if (answers.length !== 1 || one.body.id !== ODIN.id || one.body.call !== WAIT.call || one.body.answer.t !== 'allow') fail('Allow should send one ask/answer for the call waited on', tower.sent)
        return one.body
      },
      /** An action pressed: `act` fired once more, with the worker shown and its card as drawn (`session`), and the card closed. */
      acted: (/** @type {string} */ act, /** @type {string} */ worker, /** @type {string} */ session) => {
        const last = acts.at(-1)
        if (!last || acts.length !== acted + 1 || last.act !== act || last.worker !== worker || last.card?.id !== session) return fail(`${act} should fire once for ${worker}, on ${session}`, acts)
        if (shown()) fail('the card should close as an action fires', changes)
        acted = acts.length
        return { act: last.act, worker: last.worker, session: last.card.id }
      },
      /** ODIN-07's permission answered elsewhere, its card open: the board says it works again, and the card holds no form. */
      moved: () => {
        tower.push({ ...BOARD, floors: [{ ...BOARD.floors[0], cards: [{ ...ODIN, status: 'working', attention: 'working', tool: 'Bash npm run check' }, HUGIN] }], waiting: [] })
        if (card.querySelector('.answer-form')) fail('the form should go once nothing waits', card.innerHTML.length)
        return true
      },
      errors: () => (errors.length ? fail('the page reported errors', errors) : 0),
    }
  },
}
