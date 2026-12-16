/**
 * The example renderer boots: `examples/extensions/atrium` opened in headless Chrome over a tower alone, as a config
 * that adds it serves it. It draws the floor and its one worker; a click on the worker opens it, with its tabs and its
 * terminal drawn and its time written. No page error, unhandled rejection, console error or failed load on the way.
 *
 *   npm run test:atrium-boot
 *
 * The tower runs alone (`scripts/tower-alone.ts`), with no host: the worker is a recorded log of one the host stopped,
 * whose terminal is its last screen, read from the log.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { withPage } from './drive.ts'
import { withTower } from './tower-alone.ts'

const REPO = path.join(import.meta.dirname, '..')
const WORKER = '20261009-224645-4080'
const DRAWN_MS = 15_000

function seed(root: string) {
  const hub = path.join(root, 'lab')
  mkdirSync(hub)
  const [header, ...events] = readFileSync(path.join(REPO, 'test', 'fixtures', 'host-stopped-mid-turn.jsonl'), 'utf8').trim().split('\n')
  const opened = { ...JSON.parse(header!), id: WORKER, cwd: hub, startedAt: Date.now() - 1000 }
  writeFileSync(path.join(root, 'sessions', `${WORKER}.jsonl`), [JSON.stringify(opened), ...events].join('\n') + '\n')
  return {
    runtimes: { claude: { argv: ['claude'] } },
    projects: { lab: { name: 'lab', hub, repos: [] } },
    extensions: { quota: { off: true }, atrium: { path: path.join(REPO, 'examples', 'extensions', 'atrium') } },
  }
}

/** In the page: waits up to DRAWN_MS for `css` to match, and answers whether it does. */
const drawn = (css: string) => `(async () => {
  const find = () => document.querySelector(${JSON.stringify(css)})
  for (const end = Date.now() + ${DRAWN_MS}; !find() && Date.now() < end;) await new Promise((r) => setTimeout(r, 50))
  return Boolean(find())
})()`

const LINK = `#floors a[href="#${WORKER}"]`

/** What a booted page draws, in the order it is looked for, each by the selector that finds it. */
const PARTS = {
  'the worker on its floor': LINK,
  'the worker view': '#worker [data-view="tower/card"]',
  'the Brief tab': '[data-holds="tabs"] [data-tab="tower/brief"]',
  "an extension's tab, Reviews": '[data-holds="tabs"] [data-tab="reviews/thread"]',
  'the terminal': '[data-view="tower/terminal"] .xterm-screen',
  "the worker's time": `${LINK} [data-since]:not(:empty)`,
}

await withTower('atrium-boot', seed, async (url) => {
  const { missing, errors } = await withPage(`${url}/r/atrium/`, {}, async (page) => {
    const missing: string[] = []
    for (const [what, css] of Object.entries(PARTS)) {
      if (!(await page.eval(drawn(css)))) missing.push(`it never drew ${what}`)
      else if (css === LINK) await page.eval(`document.querySelector(${JSON.stringify(LINK)}).click()`)
    }
    return { missing, errors: page.errors }
  })
  const failed = [...missing, ...errors]
  if (failed.length) throw new Error(`the example renderer did not boot clean:\n  ${failed.join('\n  ')}`)
  console.log(`drawn: ${Object.keys(PARTS).join(', ')}`)
}).catch((err: Error) => {
  console.error(err.message)
  process.exitCode = 1
})
