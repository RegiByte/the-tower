import { fail } from '../checks.js'

const HOME = 'reviews.thread:floor:lab/lab/beowulf-07'
const AUTHOR = { w: 'beowulf', name: 'BEOWULF-07' }
const REVIEWER = { w: 'odysseus', name: 'ODYSSEUS-90' }
const HEAD = 'd734bcd6da5236f00c8b6ec8dfeb0a260d47e393'

/** A message of the round as `reviews/round/<project>` gives it. */
const message = (/** @type {Record<string, unknown> & { n: number, author: { w: string, name: string } }} */ m) => ({
  root: 1, at: '2026-12-31T05:28:00.000Z', t: m.n === 1 ? 'post' : 'reply', home: HOME, w: m.author.w, by: m.author.w, ...m,
})

const ROUND = {
  checkout: 'beowulf-07', home: HOME, start: Date.parse('2026-12-31T05:00:00.000Z'), file: false,
  roots: [{ m: 900, at: '2026-12-12T15:30:00.000Z', by: 'BEOWULF-07', replies: 14, ended: 'discarded' }, { m: 1, at: '2026-12-31T05:28:00.000Z', by: 'BEOWULF-07', replies: 5 }],
  current: {
    root: 1, author: AUTHOR.w, side: [{ ...AUTHOR, onDuty: true }],
    messages: [
      message({ n: 1, author: AUTHOR, text: 'Goal: rate-limit the API by token bucket, per client, refilled continuously.', refs: [{ t: 'subject', id: 'card:beowulf' }] }),
      message({ n: 2, re: 1, author: REVIEWER, text: '`refill` trusts `now` to move forward: a clock step back mints negative tokens.', x: { reviews: { finding: 'bug', heads: [] } }, via: ['reviews/note'], refs: [{ t: 'subject', id: 'lines:20261231-052800-e51c/lab/limit.ts#3-5', quote: 'export function refill(b: Bucket, now: number) {\n  const tokens = b.tokens + (now - b.at) * rate\n  return { tokens, at: now }' }] }),
      message({ n: 3, re: 1, author: REVIEWER, text: '`take` refills before checking, so two calls in one millisecond see the same tokens.', x: { reviews: { finding: 'risk', heads: [] } }, via: ['reviews/note'] }),
      message({ n: 4, re: 1, author: REVIEWER, text: '`cap` and `rate` travel together: a `Limits` type would read better.', x: { reviews: { finding: 'nit', heads: [] } }, via: ['reviews/note'], labels: [{ word: 'resolved', by: AUTHOR, at: '2026-12-31T05:29:00.000Z' }] }),
      message({ n: 5, re: 1, author: REVIEWER, text: 'Fix first: m2 must be fixed; m3 and m4 are yours to decide.', x: { reviews: { verdict: 'fix first', heads: [] } }, via: ['reviews/verdict'] }),
      message({ n: 6, re: 2, author: AUTHOR, text: 'Fixed: `refill` clamps `now - b.at` at zero.' }),
    ],
  },
}

const LANDING = { checkout: 'beowulf-07', root: 1, repos: [{ repo: 'lab', head: HEAD, base: 'origin/main', problems: [{ t: 'held', m: 5, by: 'ODYSSEUS-90', verdict: 'fix first' }, { t: 'unanswered', m: 3, by: 'ODYSSEUS-90', severity: 'risk' }] }] }

/** @type {import('../scenes.js').Scene} */
export const scene = {
  id: 'review-round',
  title: 'A review round',
  about: "A checkout's review drawn as Messages draws a thread: its glance (who wrote and who reviews it, Held with what holds it), findings and verdicts as marks beside their writers, the resolved nit folded to one line that opens whole, the author's answer under the bug it answers, the earlier round as one line, and the composer's Finding and Verdict suggestions, each pressed or not, turning Note into what it sends.",
  size: [920, 1100],
  css: '#round { position: relative; height: 1040px; }',
  html: () => '<div id="round" data-view="reviews/thread"></div>',
  async wire(doc, win) {
    const { mount } = await import('/x/reviews/thread.js')
    const card = { id: 'beowulf', callsign: 'BEOWULF-07', project: 'lab', checkout: 'beowulf-07', lineage: [{ id: 'beowulf' }], x: { reviews: { thread: 'beowulf-07', threadState: { is: 'live' } } } }
    const board = {
      extensions: [], collections: [], adds: {}, themes: {}, offeredThemes: {}, pending: {}, cards: [card],
      floors: [{ id: 'lab', worktrees: [{ name: 'beowulf-07', repos: [{ dir: '/lab', branch: 'tower/beowulf-07', head: HEAD }] }], branches: [], cards: [card] }],
    }
    /** @type {{ verb: string, body: unknown }[]} */
    const calls = []
    const tower = {
      messaging: () => () => {},
      async get(/** @type {string} */ path) {
        if (path.startsWith('messaging/facts')) return { facts: [], last: 0 }
        if (path.startsWith('reviews/round/')) return ROUND
        if (path.startsWith('reviews/landing/')) return LANDING
        throw new Error(`no fixture for ${path}`)
      },
      async call(/** @type {string} */ verb, /** @type {unknown} */ body) {
        calls.push({ verb, body })
        return { n: 7, said: '' }
      },
    }
    Object.assign(win, { tower: { archive: async () => [], subscribe: (/** @type {Function} */ fn) => { fn(board); return () => {} } } })
    const host = doc.getElementById('round')
    if (!host) throw new Error('Missing review host')
    const ctx = /** @type {any} */ ({ tower, board, kit: { toast() {}, display() {} }, subject: { kind: 'card', key: 'card:beowulf', project: 'lab', value: card } })
    await mount(host, ctx)
    const until = (/** @type {() => unknown} */ look, /** @type {string} */ what) =>
      new Promise((done, failed) => {
        const at = Date.now()
        const again = () => (look() ? done(look()) : Date.now() - at > 2000 ? failed(new Error(`${what} never came`)) : setTimeout(again, 30))
        again()
      })
    const composer = () => /** @type {HTMLElement} */ (host.querySelector('tower-composer'))
    return {
      /** The glance says Held and what holds it; the nit is folded; the answer sits under the bug; the earlier round is one line. */
      ready: async () => {
        await until(() => host.querySelector('.landing'), 'the landing line')
        const landing = host.querySelector('.landing')?.textContent?.replace(/\s+/g, ' ').trim()
        if (!landing?.startsWith('Held') || !landing.includes('fix first m5') || !landing.includes('risk m3 not answered')) fail('the glance should say Held by m5 and the unanswered risk m3', { landing })
        if (!host.querySelector('.folded [data-unfold="4"]')) fail('the resolved nit should fold to one line', {})
        if (!host.querySelector('.nest .msg[data-row="6"]')) fail("the author's answer should sit under the bug it answers", {})
        if (!host.querySelector('.src-lines [data-line="3"]')) fail('quoted lines should draw as code numbered from their first line', {})
        const earlier = host.querySelector('.earlier [data-open-round]')?.textContent
        if (!earlier?.includes('work discarded')) fail('the earlier round should say how it ended', { earlier })
        return { landing, earlier }
      },
      /** The folded nit's line takes the focus, for a key to open it. */
      focusFold: () => /** @type {HTMLButtonElement} */ (host.querySelector('[data-unfold="4"]')).focus(),
      /** The nit opened whole in place of its line, its mark and words drawn once, the focus on it. */
      opened: () => {
        const opened = host.querySelector('.msg[data-row="4"]')
        if (!opened || host.querySelector('[data-unfold="4"]')) fail('the nit should open whole in place of its line', {})
        if (doc.activeElement !== opened) fail('the opened nit should take the focus', { active: doc.activeElement?.className })
        if (opened.querySelectorAll('.review-mark').length !== 1) fail('the opened nit should draw its mark once', {})
        return { opened: true }
      },
      /** The ship suggestion takes the focus, for a key to press it. */
      focusShip: () => /** @type {HTMLButtonElement} */ (host.querySelector('[data-verdict="ship"]')).focus(),
      /** The ship suggestion is pressed and names the send, the focus still on it. */
      shipPressed: () => {
        const ship = host.querySelector('[data-verdict="ship"]')
        const seen = { pressed: ship?.getAttribute('aria-pressed'), label: composer().getAttribute('label'), focused: doc.activeElement === ship }
        if (seen.pressed !== 'true' || seen.label !== 'Send ship' || !seen.focused) fail('Space on ship should press it, name the send and keep the focus', seen)
        return seen
      },
      /** A verdict suggestion is pressed and turns Note into Send fix first; pressing a finding unpresses it. */
      pick: () => {
        const verdict = /** @type {HTMLButtonElement} */ (host.querySelector('[data-verdict="fix first"]'))
        verdict.click()
        const chosen = { pressed: verdict.getAttribute('aria-pressed'), label: composer().getAttribute('label') }
        if (chosen.pressed !== 'true' || chosen.label !== 'Send fix first') fail('a verdict suggestion should be pressed and name the send', chosen)
        const risk = /** @type {HTMLButtonElement} */ (host.querySelector('[data-finding="risk"]'))
        risk.click()
        const after = { verdict: host.querySelector('[data-verdict="fix first"]')?.getAttribute('aria-pressed'), label: composer().getAttribute('label') }
        if (after.verdict !== 'false' || after.label !== 'Note a risk') fail('a finding should replace the verdict', after)
        return { chosen, after }
      },
      /** Sending with a verdict calls reviews/verdict as the user, on the checkout, answering nothing. */
      send: async () => {
        /** @type {HTMLButtonElement} */ (host.querySelector('[data-verdict="fix first"]')).click()
        composer().dispatchEvent(new CustomEvent('send', { detail: { text: 'Hold until m2 has a test.', items: [] } }))
        await until(() => calls.length, 'the verdict call')
        const [call] = calls
        if (call.verb !== 'reviews/verdict' || JSON.stringify(call.body) !== JSON.stringify({ project: 'lab', on: 'beowulf-07', verdict: 'fix first', body: 'Hold until m2 has a test.' })) fail('Send fix first should call reviews/verdict on the checkout', call)
        return call
      },
    }
  },
}
