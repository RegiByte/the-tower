import { fail } from '../checks.js'

const HOME = 'reviews.thread:floor:lab/lab/beowulf-07'
const AUTHOR = { w: 'beowulf', name: 'BEOWULF-07' }
const REVIEWER = { w: 'odysseus', name: 'ODYSSEUS-90' }
const USER = { w: 'user', name: 'Ada' }
const HEAD = 'd734bcd6da5236f00c8b6ec8dfeb0a260d47e393'

/** @type {Record<string, string>} The place of reviews' manifest each of its verbs writes a block from. */
const PLACES = { 'reviews/note': 'verbs.note', 'reviews/verdict': 'verbs.verdict' }

/** A message of the round as `reviews/round/<project>` gives it: a block its verb wrote, as the tower checked it. */
const message = (/** @type {Record<string, unknown> & { n: number, author: { w: string, name: string }, via?: string[] }} */ m) => ({
  root: 901, at: '2026-12-31T05:28:00.000Z', t: m.n === 901 ? 'post' : 'reply', home: HOME, w: m.author.w, by: m.author.w,
  ...(m.via && { as: { cap: 'reviews', at: PLACES[m.via.at(-1) ?? ''] }, blocks: { reviews: { t: 'checked' } } }),
  ...m,
})

const ROUND = {
  checkout: 'beowulf-07', home: HOME, start: Date.parse('2026-12-31T05:00:00.000Z'), file: false,
  roots: [{ m: 412, at: '2026-12-12T15:30:00.000Z', by: 'BEOWULF-07', replies: 14, ended: 'discarded' }, { m: 901, at: '2026-12-31T05:28:00.000Z', by: 'BEOWULF-07', replies: 10 }],
  current: {
    root: 901, author: AUTHOR.w, side: [{ ...AUTHOR, onDuty: true }],
    messages: [
      message({ n: 901, author: AUTHOR, text: 'Goal: rate-limit the API by token bucket, per client, refilled continuously.', refs: [{ t: 'subject', id: 'card:beowulf' }] }),
      message({ n: 902, re: 901, author: REVIEWER, text: '`refill` trusts `now` to move forward: a clock step back mints negative tokens.', x: { reviews: { finding: 'bug', heads: [] } }, via: ['reviews/note'], refs: [{ t: 'subject', id: 'lines:20261231-052800-e51c/lab/limit.ts#3-5', quote: 'export function refill(b: Bucket, now: number) {\n  const tokens = b.tokens + (now - b.at) * rate\n  return { tokens, at: now }' }] }),
      message({ n: 903, re: 901, author: REVIEWER, text: '`take` refills before checking, so two calls in one millisecond see the same tokens.', x: { reviews: { finding: 'risk', heads: [] } }, via: ['reviews/note'] }),
      message({ n: 904, re: 901, author: REVIEWER, text: '`cap` and `rate` travel together: a `Limits` type would read better.', x: { reviews: { finding: 'nit', heads: [] } }, via: ['reviews/note'], labels: [{ word: 'resolved', by: AUTHOR, at: '2026-12-31T05:29:00.000Z' }] }),
      message({ n: 905, re: 901, author: REVIEWER, text: '**fix first**\nm902 must be fixed; m903 and m904 are yours to decide.', x: { reviews: { verdict: 'fix first', heads: [] } }, via: ['reviews/verdict'] }),
      message({ n: 906, re: 902, author: AUTHOR, text: 'Fixed: `refill` clamps `now - b.at` at zero.' }),
      message({ n: 907, re: 901, author: USER, text: '**ship** lab ' + HEAD + '\nLooks right to me.', x: { reviews: { verdict: 'ship', heads: [{ repo: 'lab', sha: HEAD }] } }, via: ['reviews/verdict'] }),
      message({ n: 909, re: 904, author: AUTHOR, text: 'Renamed in the next commit: please re-check.' }),
      message({ n: 910, re: 909, author: REVIEWER, text: '**ship** lab-api ' + HEAD + '\nRe-checked: the rename reads right.', x: { reviews: { verdict: 'ship', heads: [{ repo: 'lab-api', sha: HEAD }] } }, via: ['reviews/verdict'] }),
      message({ n: 911, re: 901, author: REVIEWER, text: '**ship** lab ' + HEAD, x: { reviews: { verdict: 'yes', heads: [{ repo: 'lab', sha: HEAD }] } }, via: ['reviews/verdict'], blocks: { reviews: { t: 'ignored', why: 'off-shape' } } }),
      message({ n: 908, re: 901, author: USER, text: '**fix first**\nNot before the clock test.', x: { reviews: { verdict: 'fix first', heads: [] } }, via: ['reviews/verdict'], labels: [{ word: 'resolved', by: REVIEWER, at: '2026-12-31T05:31:00.000Z' }] }),
    ],
  },
}

const LANDING = { checkout: 'beowulf-07', root: 901, repos: [{ repo: 'lab', head: HEAD, problems: [{ t: 'held', m: 908, by: 'Ada', verdict: 'fix first', user: true, ignored: 'ODYSSEUS-90' }, { t: 'unanswered', m: 903, by: 'ODYSSEUS-90', severity: 'risk' }] }] }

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
      extensions: [], collections: [], adds: {}, themes: {}, offeredThemes: {}, openWith: {}, pending: {}, cards: [card],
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
        return { n: 911, said: '' }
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
        if (!landing?.startsWith('Held') || !landing.includes('fix first m908') || !landing.includes('risk m903 not answered')) fail('the glance should say Held by the user hold m908 and the unanswered risk m903', { landing })
        if (!host.querySelector('.folded [data-unfold="904"]')) fail('the resolved nit should fold to one line', {})
        if (!host.querySelector('.nest .msg[data-row="910"] .review-mark')) fail("a counted ship answering a send-back under a folded message should still be drawn", {})
        if (!host.querySelector('.nest .msg[data-row="906"]')) fail("the author's answer should sit under the bug it answers", {})
        const superseded = host.querySelector('[data-unfold="905"]')?.textContent
        if (!superseded?.includes('superseded by m908')) fail("the reviewer's fix first should fold under the user's counted hold m908, never under the user's ship m907", { superseded })
        const ship = host.querySelector('.msg[data-row="907"] .review-mark.uncounted')?.textContent
        if (!ship?.includes('doesn’t count')) fail("the user's ship should say it doesn't count", { ship })
        const ignored = host.querySelector('.msg[data-row="911"] button.review-mark.uncounted')
        if (!ignored?.textContent?.includes('ignored · doesn’t count') || !ignored.getAttribute('aria-label')?.includes('off the shape')) fail('a block the tower ignored should say so beside its writer, and why in its name', { html: ignored?.outerHTML })
        const counts = host.querySelector('.counts')?.textContent
        if (!counts?.includes('1 ignored')) fail('the glance should count the blocks the tower ignored', { counts })
        const hold = host.querySelector('.msg[data-row="908"]')
        if (!hold || hold.querySelector('.labels') || ![...hold.querySelectorAll('button.review-mark.uncounted')].some((b) => b.textContent?.includes('resolved · doesn’t count') && b.getAttribute('aria-label')?.includes("only the user takes back the user's hold"))) fail("a reviewer's resolved on the user's hold should say, in its name, that it doesn't count and why, with no plain resolved label", { html: hold?.innerHTML.slice(0, 200) })
        if (!host.querySelector('.landing .lift[data-lift="908"]') || host.querySelector('[data-verdict="ship"]')) fail('beside the landing line the user should be offered lifting their own hold, and the picker no ship', {})
        const said = host.querySelector('.msg[data-row="908"] .text')?.textContent?.trim()
        if (said !== 'Not before the clock test.') fail("the verdict's words should drop the line its mark already says", { said })
        if (!host.querySelector('.src-lines [data-line="3"]')) fail('quoted lines should draw as code numbered from their first line', {})
        const earlier = host.querySelector('.earlier [data-open-round]')?.textContent
        if (!earlier?.includes('work discarded')) fail('the earlier round should say how it ended', { earlier })
        return { landing, earlier }
      },
      /** The folded nit's line takes the focus, for a key to open it. */
      focusFold: () => /** @type {HTMLButtonElement} */ (host.querySelector('[data-unfold="904"]')).focus(),
      /** The nit opened whole in place of its line, its mark and words drawn once, the focus on it. */
      opened: () => {
        const opened = host.querySelector('.msg[data-row="904"]')
        if (!opened || host.querySelector('[data-unfold="904"]')) return fail('the nit should open whole in place of its line', {})
        if (doc.activeElement !== opened) fail('the opened nit should take the focus', { active: doc.activeElement?.className })
        if (opened.querySelectorAll('.review-mark').length !== 1) fail('the opened nit should draw its mark once', {})
        return { opened: true }
      },
      /** The rethink suggestion takes the focus, for a key to press it. */
      focusRethink: () => /** @type {HTMLButtonElement} */ (host.querySelector('[data-verdict="rethink"]')).focus(),
      /** The rethink suggestion is pressed and names the send, the focus still on it. */
      rethinkPressed: () => {
        const rethink = host.querySelector('[data-verdict="rethink"]')
        const seen = { pressed: rethink?.getAttribute('aria-pressed'), label: composer().getAttribute('label'), focused: doc.activeElement === rethink }
        if (seen.pressed !== 'true' || seen.label !== 'Send rethink' || !seen.focused) fail('Space on rethink should press it, name the send and keep the focus', seen)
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
        composer().dispatchEvent(new CustomEvent('send', { detail: { text: 'Hold until m902 has a test.', items: [] } }))
        await until(() => calls.length, 'the verdict call')
        const [call] = calls
        if (call.verb !== 'reviews/verdict' || JSON.stringify(call.body) !== JSON.stringify({ project: 'lab', on: 'beowulf-07', verdict: 'fix first', body: 'Hold until m902 has a test.' })) fail('Send fix first should call reviews/verdict on the checkout', call)
        return call
      },
    }
  },
}
