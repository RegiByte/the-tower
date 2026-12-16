import { fail } from '../checks.js'

/**
 * The form that answers a waiting worker (`answerIn`), on a permission that writes a file, then on several questions:
 * Allow is held until what it writes is read, an answer is sent once, and the next ask starts a form of its own that a
 * press landing as it comes doesn't answer. The questions are a tab each: a single pick turns to the next one left, and
 * only the button sends, once each is answered. The tower here only records what the form sends.
 */

/** @type {any} */
const CARD = { id: 'scene-worker', callsign: 'ODIN-07', status: 'needs_input', cwd: '/work/garden' }

/** @param {string} call @param {any} asked @returns {any} */
const waitOf = (call, asked) => ({ id: CARD.id, key: `${CARD.id}@1`, reason: 'asks', since: 1, ask: asked.t, call, asked })

const WRITE = waitOf('call-1', { t: 'permission', tool: 'Write', touches: { t: 'path', value: 'notes/spring.md' }, writes: { path: 'notes/spring.md', lines: 3 } })
const QUESTIONS = waitOf('call-2', {
  t: 'question',
  questions: [
    { header: 'Beds', text: 'Which beds should be planted?', many: true, typed: true, options: [{ label: 'South', description: 'Full sun.' }, { label: 'North', description: 'Shade after noon.' }] },
    { header: 'Start', text: 'When?', many: false, typed: true, options: [{ label: 'Now' }, { label: 'After the thaw' }] },
  ],
})

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'answer',
  title: 'Answering a waiting worker',
  about: "answerIn(root, { tower, terminal }): what a worker asks, answered in place. Allow waits until what it writes is read; the next ask gets a form of its own.",
  size: [640, 560],
  css: '.form { padding: 16px; }',
  html: () => '<div class="form"></div>',
  async wire(doc) {
    const [{ answerCss, answerIn }, { markdownCss }] = await Promise.all([import('/lib/answer.js'), import('/lib/markdown.js')])
    doc.head.append(Object.assign(doc.createElement('style'), { textContent: `@layer tower.design {\n${markdownCss}${answerCss}\n}` }))
    const root = /** @type {HTMLElement} */ (doc.querySelector('.form'))
    /** @type {any[]} */
    const sent = []
    /** @type {(read: any) => void} */
    let arrive = () => {}
    const tower = /** @type {any} */ ({
      toolCall: () => new Promise((resolve) => (arrive = resolve)),
      call: (/** @type {string} */ verb, /** @type {any} */ body) => (sent.push({ verb, ...body }), Promise.resolve({ t: 'ok' })),
    })
    const form = answerIn(root, { tower, terminal: 'its terminal' })
    form.follow(CARD, WRITE)
    const press = (/** @type {string} */ selector) => /** @type {HTMLElement} */ (root.querySelector(selector)).click()
    return {
      /** Presses the first control a selector finds in the form. */
      press,
      /** The read of what the permission writes arrives. */
      read: () => arrive({ ask: { t: 'permission', writes: { path: 'notes/spring.md', text: '# Spring\n\nSow the beans.\n' } } }),
      /** The worker asks its questions. */
      next: () => form.follow(CARD, QUESTIONS),
      /** Allow pressed before the read, then twice after it, the questions answered as the next ask comes, then once it has stood: each ask is answered once. */
      check: async () => {
        press('[data-answer=allow]')
        if (sent.length) fail('a write was allowed before it was read', { sent })
        arrive({ ask: { t: 'permission', writes: { path: 'notes/spring.md', text: '# Spring\n\nSow the beans.\n' } } })
        await new Promise((resolve) => setTimeout(resolve))
        press('[data-answer=allow]')
        press('[data-answer=allow]')
        if (sent.length !== 1) fail('an answer should be sent once', { sent })
        form.follow({ ...CARD, status: 'working' }, undefined)
        form.follow(CARD, QUESTIONS)
        press('[data-label=South]')
        if (root.querySelector('[aria-pressed=true]')) fail('a pick as the next ask came picked in it', form.state())
        const tabs = /** @type {HTMLElement & { value: string }} */ (root.querySelector('tower-tabs'))
        const second = /** @type {HTMLElement} */ (tabs.querySelectorAll('ui-tabs-tab button')[1])
        second.click()
        if (tabs.value !== '0' || !root.querySelector('.said')) fail('a tab pressed as the next ask came should stay shut, and say why', { value: tabs.value })
        await new Promise((resolve) => setTimeout(resolve, 750))
        second.click()
        if (tabs.value !== '1' || root.querySelector('.said')) fail('a tab pressed later should open, and what was said of the press before go', { value: tabs.value })
        press('[data-own="1"]')
        const words = () => /** @type {HTMLInputElement} */ (root.querySelector('[name=other-1]'))
        words().value = 'In March'
        words().dispatchEvent(new Event('input', { bubbles: true }))
        press('[data-own="1"]')
        press('[data-own="1"]')
        if (words().value !== 'In March') fail('a field opened again should hold its words', { value: words().value })
        press('[data-label=Now]')
        if (form.state().t !== 'asking' || /** @type {any} */ (form.state()).at !== 0) fail('a pick should turn to the question left', form.state())
        await new Promise((resolve) => setTimeout(resolve, 450))
        press('[data-label=South]')
        await new Promise((resolve) => setTimeout(resolve, 400))
        if (sent.length !== 1) fail('a pick sent the answers', { sent })
        press('[data-answer=answer]')
        press('[data-answer=answer]')
        if (sent.length !== 2) fail('the answers should be sent once', { sent })
        return sent
      },
      state: () => ({ on: form.state(), sent }),
    }
  },
}
